const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { fixtureRooms, calendarFixture, makeCustomers, makeQuotes, sagaMeasurements } = require('./fixtures.cjs');
const testcase = require('./testcase.json');

const args = process.argv.slice(2);
const smoke = args[0] === '--smoke';
const config = smoke ? { ...testcase, warmupSeconds:1, calendarRate:3, calendarSeconds:12,
  bookingCustomers:2, bookingStartDelaySeconds:2 } : testcase;
const { compose, checkLocalStack, origin, project } = require('../../support/local-stack.cjs');
const runId = new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID().slice(0,8);
const output = resolve('test-results','qas3',runId);

function json(file,data) {
  fs.writeFileSync(join(output,file),JSON.stringify(data,null,2)+'\n');
}

function jsonLines(file,rows) {
  fs.writeFileSync(join(output,file),rows.map(row=>JSON.stringify(row)+'\n').join(''));
}

function runK6(input) {
  const directory = fs.mkdtempSync(join(tmpdir(),'booking-qas3-'));
  const fixture = join(directory,'input.json');
  try {
    fs.writeFileSync(fixture,JSON.stringify(input),{mode:0o600});
    const run = spawnSync('k6',['run','--quiet','--no-color','--no-usage-report',
      '--log-output=stdout','--log-format=raw',join(__dirname,'mixed-load.js')],{
      env:{...process.env,QAS3_INPUT:fixture.replaceAll('\\','/')},
      encoding:'utf8',windowsHide:true,timeout:(config.warmupSeconds+config.calendarSeconds+90)*1000,
      maxBuffer:8*1024*1024,
    });
    if (run.error) throw run.error;
    const lines = run.stdout.split(/\r?\n/);
    const records = prefix => lines.filter(line=>line.startsWith(prefix)).map(line=>JSON.parse(line.slice(prefix.length)));
    const k6Summary = lines.filter(line=>!line.startsWith('QAS3_')).join('\n').trim();
    fs.writeFileSync(join(output,'k6-summary.txt'),k6Summary+'\n'+run.stderr);
    return {calendar:records('QAS3_CALENDAR '),bookings:records('QAS3_BOOKING '),exitCode:run.status};
  } finally {
    fs.rmSync(fixture,{force:true});
    fs.rmdirSync(directory);
  }
}

function describe(values) {
  const times = values.filter(Number.isFinite).sort((a,b)=>a-b);
  const percentile = p => times.length ? Number(times[Math.ceil(times.length*p)-1].toFixed(3)) : null;
  return {samples:times.length,p50:percentile(0.50),p95:percentile(0.95),p99:percentile(0.99)};
}

const within = (measurement,limit) => measurement.p95 !== null && measurement.p95 <= limit;

function summarize(run,timings) {
  const expectedCalendar = config.calendarRate*config.calendarSeconds;
  const goodCalendar = run.calendar.filter(sample=>sample.status===200);
  const accepted = run.bookings.filter(sample=>sample.createStatus===202 && sample.payStatus===202 &&
    sample.webhookAccepted && sample.state==='CONFIRMED');
  const calendar = { ...describe(goodCalendar.map(row=>row.ms)),requests:run.calendar.length,expectedRequests:expectedCalendar,
    errors:run.calendar.length-goodCalendar.length,incorrect:goodCalendar.filter(sample=>!sample.correct).length,
    errorRate:run.calendar.length ? (run.calendar.length-goodCalendar.length)/run.calendar.length : null };
  const create = describe(run.bookings.filter(row=>row.createStatus===202).map(row=>row.createMs));
  const pay = describe(run.bookings.filter(row=>row.payStatus===202).map(row=>row.payMs));
  const saga = describe(timings.map(row=>row.sagaMs));
  const firstCalendar = Math.min(...run.calendar.map(row=>row.startedAt));
  const lastCalendar = Math.max(...run.calendar.map(row=>row.startedAt));
  const overlapping = accepted.filter(row=>row.startedAt>=firstCalendar && row.finishedAt<=lastCalendar).length;
  const checks = {
    k6Completed:run.exitCode===0,
    allReadsSent:calendar.requests===expectedCalendar,
    calendarResultsCorrect:calendar.incorrect===0 && goodCalendar.length>0,
    calendarErrorRate:calendar.errorRate!==null && calendar.errorRate<config.calendarErrorRate,
    calendarP95:within(calendar,config.calendarP95Ms),
    bookingFlows:run.bookings.length===config.bookingCustomers && accepted.length===config.bookingCustomers &&
      new Set(accepted.map(row=>row.bookingId)).size===config.bookingCustomers,
    concurrentWithCalendar:overlapping===config.bookingCustomers,
    createP95:create.samples===config.bookingCustomers && within(create,config.mutationP95Ms),
    payP95:pay.samples===config.bookingCustomers && within(pay,config.mutationP95Ms),
    sagaP95:saga.samples===config.bookingCustomers && within(saga,config.sagaP95Ms),
  };
  return {calendar,create,pay,saga,confirmed:accepted.length,overlapping,checks,
    passed:Object.values(checks).every(Boolean)};
}

async function main() {
  assert.ok(!args.length || (smoke && args.length===1),'Usage: run.cjs [--smoke]');
  const k6 = spawnSync('k6',['version'],{encoding:'utf8',windowsHide:true});
  assert.equal(k6.status,0,'k6 executable was not found or could not run');
  const gatewayRate = checkLocalStack();
  assert.ok((await fetch(origin+'/health/ready',{signal:AbortSignal.timeout(8000)})).ok,'Gateway readiness failed');
  fs.mkdirSync(output,{recursive:true});
  const summary = { runId,mode:smoke?'smoke':'acceptance',origin,project,gatewayRate,config,k6:k6.stdout.trim(),
    revision:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
    docker:JSON.parse(execFileSync('docker',['info','--format','{"cpus":{{.NCPU}},"memoryBytes":{{.MemTotal}}}'],{encoding:'utf8'})),
    startedAt:new Date().toISOString(),passed:false };
  try {
    summary.dataset = fixtureRooms(compose,config);
    const calendar = calendarFixture(compose,config,summary.dataset);
    const customers = await makeQuotes(compose,origin,makeCustomers(compose,config.bookingCustomers));
    const webhookKey = compose(['exec','-T','payment','node','-p','process.env.TEST_WEBHOOK_KEY || ""']);
    assert.ok(webhookKey,'The test webhook key is missing');
    json('resources.json',{runId,dataset:summary.dataset,
      calendar:{fromDate:calendar.fromDate,toDate:calendar.toDate,pages:calendar.pages.length},
      customers:customers.map(({customerId,email,roomId,roomCode,checkIn,checkOut,quoteId})=>({
        customerId,email,roomId,roomCode,checkIn,checkOut,quoteId,
      }))});
    console.log('QAS-3 '+summary.mode+': '+ config.calendarRate+' calendar requests/s for '+config.calendarSeconds+
      's and '+ config.bookingCustomers+' concurrent booking/payment flows.');
    const run = runK6({origin,config,calendar,customers,webhookKey});
    jsonLines('calendar.jsonl',run.calendar);
    jsonLines('bookings.jsonl',run.bookings);
    const timings = sagaMeasurements(compose,run.bookings);
    const byId = new Map(timings.map(item=>[item.bookingId,item]));
    jsonLines('bookings.jsonl',run.bookings.map(row=>({...row,...byId.get(row.bookingId)})));
    Object.assign(summary,summarize(run,timings));
    console.log(JSON.stringify({passed:summary.passed,calendar:summary.calendar,
      bookingP95:summary.create.p95,payP95:summary.pay.p95,sagaP95:summary.saga.p95,confirmed:summary.confirmed}));
    if (!summary.passed) {
      throw Error('Failed checks: '+Object.entries(summary.checks).filter(([,ok])=>!ok).map(([key])=>key).join(', '));
    }
  } catch (error) {
    summary.failure = error.message;
    throw error;
  } finally {
    summary.finishedAt = new Date().toISOString();
    json('summary.json',summary);
    console.log('Evidence: '+output);
  }
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});

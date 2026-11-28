const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { cpus, totalmem, platform, release } = require('node:os');
const { performance } = require('node:perf_hooks');
const { setTimeout: wait } = require('node:timers/promises');

const { origin, compose, checkLocalStack } = require('../support/local-stack.cjs');
const concurrent = new Set();
const samples = [];
const rate = 20;
const seconds = 300;

function seed() {
  const sql = `
WITH rooms_inserted AS (
  INSERT INTO rooms(id,code,description,capacity,base_price)
  SELECT gen_random_uuid(), 'LOAD-'||lpad(i::text,4,'0'), 'Benchmark room', 2, 500000
  FROM generate_series(1,500) i ON CONFLICT(code) DO NOTHING RETURNING id,code
), holds AS (
  INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,correlation_id)
  SELECT gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),id,'CONFIRMED',gen_random_uuid()
  FROM rooms_inserted CROSS JOIN generate_series(1,10) RETURNING id,room_id
), sorted AS (
  SELECT h.*, row_number() OVER(PARTITION BY h.room_id ORDER BY h.id) AS n,
  substring(r.code from 6)::int % 2 AS stagger FROM holds h JOIN rooms_inserted r ON r.id=h.room_id
)
INSERT INTO reservations(id,room_id,check_in,check_out,state,held_at,expires_at,confirmed_at,updated_at)
SELECT id,room_id,d,d+1,'CONFIRMED',clock_timestamp(),clock_timestamp(),clock_timestamp(),clock_timestamp()
FROM (
  SELECT *, (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 198 + (n*2)::int + stagger AS d
  FROM sorted
) rows
`;
  const code = `
(async()=>{
 const pool = new (require('pg').Pool)({connectionString:process.env.INVENTORY_DATABASE_URL});
 try {
   await pool.query(process.argv[1]);
   const { rows:[stats] }=await pool.query(
     "SELECT (SELECT count(*)::int FROM rooms WHERE code LIKE 'LOAD-%') AS rooms,(SELECT count(*)::int FROM reservations WHERE room_id IN (SELECT id FROM rooms WHERE code LIKE 'LOAD-%')) AS reservations");
   console.log(JSON.stringify(stats));
 } finally { await pool.end(); }
})().catch(error=>{ console.error(error.code); process.exitCode=1; });
`;
  return JSON.parse(compose(['exec','-T','inventory','node','-e',code,sql]));
}

function scenario() {
  const snapshot = [
    "const pool = new (require('pg').Pool)({connectionString:process.env.INVENTORY_DATABASE_URL});",
    "const sql = `WITH dates AS (SELECT min(r.check_in)::date AS day FROM reservations r JOIN rooms t ON t.id=r.room_id WHERE t.code LIKE 'LOAD-%'),",
    "available AS (SELECT t.code FROM rooms t, dates d WHERE t.active AND t.capacity>=2 AND (SELECT accepting_bookings FROM property_profile WHERE singleton)",
    "AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.room_id=t.id AND (r.state='CONFIRMED' OR (r.state='HELD' AND r.expires_at>clock_timestamp()))",
    "AND r.stay && daterange(d.day,d.day+1,'[)')) ORDER BY t.code,t.id)",
    "SELECT day::text AS start,(day+1)::text AS end,(SELECT count(*)::int FROM available) AS total,",
    "ARRAY(SELECT code FROM available ORDER BY code LIMIT 20) AS codes FROM dates`;",
    "pool.query(sql).then(r=>console.log(JSON.stringify(r.rows[0]))).catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>pool.end());",
  ].join('\n');
  const expected = JSON.parse(compose(['exec','-T','inventory','node','-e',snapshot]));
  assert.ok(expected.codes.length === 20, 'Expected a full page of available rooms');
  const url = origin + '/api/v1/rooms?checkIn=' + expected.start + '&checkOut=' + expected.end + '&guestCount=2&pageSize=20';
  return {url, expected};
}

async function request({url, expected}, save) {
  const started = performance.now();
  let status = 0;
  let correct = false;
  try {
    const response = await fetch(url,{ signal:AbortSignal.timeout(4000) });
    status = response.status;
    if (status === 200) {
      const body = await response.json();
      correct = body.meta.total === expected.total && body.data.rooms.length === expected.codes.length &&
        body.data.rooms.every((room,index) => room.code === expected.codes[index]);
    } else {
      await response.body.cancel();
    }
  } catch {}
  if (save) samples.push({ latencyMs:Number((performance.now() - started).toFixed(3)), status, correct });
}

async function run() {
  const gatewayRate = checkLocalStack();
  const dataset = seed();
  assert.deepEqual(dataset,{ rooms:500,reservations:5000 });
  const testCase = scenario();
  const warmUp = performance.now();
  for (let i=0;i<160;i++) {
    await wait(Math.max(0,warmUp+i*50-performance.now()));
    const task = request(testCase,false).finally(()=>concurrent.delete(task));
    concurrent.add(task);
  }
  await Promise.allSettled(concurrent);
  const started = performance.now();
  for (let i=0;i<seconds*rate;i++) {
    await wait(Math.max(0,started+i*1000/rate-performance.now()));
    const active = request(testCase,true).finally(()=>concurrent.delete(active));
    concurrent.add(active);
    if (i !== 0 && i % 1200 === 0) console.log('Availability samples scheduled: ' + i);
  }
  await Promise.allSettled(concurrent);
  const elapsed = (performance.now()-started)/1000;
  const valid = samples.filter(sample=>sample.status===200).map(sample=>sample.latencyMs).sort((a,b)=>a-b);
  const percentile = q => valid[Math.ceil(valid.length*q)-1];
  const stats = {
    origin, gatewayRate, dataset, requests:samples.length, seconds:Number(elapsed.toFixed(3)), targetRps:rate,
    throughput:Number((samples.length/elapsed).toFixed(3)),
    p50:percentile(.50),p95:percentile(.95),p99:percentile(.99),
    technicalErrors:samples.filter(sample=>sample.status!==200).length,
    incorrect:samples.filter(sample=>sample.status===200&&!sample.correct).length,
    host:{ os:platform(),release:release(),cpu:cpus()[0]?.model,cpuCount:cpus().length, memoryGiB:Number((totalmem()/2**30).toFixed(2)) },
  };
  mkdirSync('test-results',{ recursive:true });
  writeFileSync('test-results/availability.json',JSON.stringify({ stats,samples },null,2)+'\n');
  console.log(JSON.stringify(stats));
  assert.ok(stats.p95<=500);
  assert.ok(stats.technicalErrors/samples.length<.01);
  assert.equal(stats.incorrect,0);
}

run().catch(error=>{ console.error(error.message);process.exitCode=1; });

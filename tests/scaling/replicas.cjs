const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const base = process.env.TEST_GATEWAY_URL || 'http://localhost:18080';
const compose = (...args) => execFileSync('docker', ['compose', '--env-file', 'config/test/.env', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function ready() {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(base + '/health/ready', { headers: { Connection: 'close' }, signal: AbortSignal.timeout(3000) });
      if (response.ok) return;
    } catch { }
    await delay(500);
  }
  throw Error('System did not become ready');
}

async function waitForInventoryRouting() {
  const started = Date.now();
  const deadline = started + 20000;
  let consecutive = 0;
  let transientFailures = 0;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(base + '/api/v1/property', {
        headers: { Connection: 'close' }, signal: AbortSignal.timeout(6500),
      });
      const available = response.status === 200;
      await response.body?.cancel();
      if (available) consecutive++;
      else { consecutive = 0; transientFailures++; }
      if (consecutive >= 12 && Date.now() - started >= 4000) {
        console.log('Inventory routing converged in ' + (Date.now() - started) + 'ms; transient failures: ' + transientFailures);
        return;
      }
    } catch {
      consecutive = 0;
      transientFailures++;
    }
    await delay(200);
  }
  throw Error('Inventory routing did not converge within 20 seconds');
}

async function exerciseReplicas() {
  compose('up', '-d', '--wait', '--scale', 'identity=2', '--scale', 'inventory=2', '--scale', 'booking=2', '--scale', 'payment=2', '--scale', 'gateway=2');
  await ready();
  const deadline = Date.now() + 30000;
  let distribution;
  while (Date.now() < deadline) {
    distribution = JSON.parse(compose('exec', '-T', '--index', '1', 'gateway', 'node', '-e', `
      (async()=>{
        const result={};
        for(const [name,port] of [['identity',8081],['inventory',8082],['booking',8083],['payment',8084],['gateway',8080]]){
          const instances=new Set();
          for(let i=0;i<24;i++){
            const response=await fetch('http://edge:'+port+'/health/live',{headers:{Connection:'close'},signal:AbortSignal.timeout(3000)});
            if(!response.ok)throw Error('Replica was not live');
            const instance=response.headers.get('x-service-instance');
            if(!instance)throw Error('Replica identifier missing');
            instances.add(instance);await response.body?.cancel();
          }
          result[name]=instances.size;
        }
        console.log(JSON.stringify(result));
      })().catch(error=>{console.error(error.message);process.exitCode=1;});
    `));
    if (Object.values(distribution).every(count => count === 2)) break;
    await delay(1000);
  }
  assert.deepEqual(distribution, { identity: 2, inventory: 2, booking: 2, payment: 2, gateway: 2 });
  console.log('HTTP traffic reached both replicas of all five applications.');

  const inventory = compose('ps', '-q', 'inventory').trim().split(/\r?\n/);
  assert.equal(inventory.length, 2);
  // Stop only a container created by the test Compose project, identified by its exact ID.
  const replica = inventory[1];
  try {
    execFileSync('docker', ['stop', '--time', '2', replica], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    await ready();
    await waitForInventoryRouting();
    for (let i = 0; i < 12; i++) {
      const response = await fetch(base + '/api/v1/property', { headers: { Connection: 'close' } });
      assert.equal(response.status, 200);
      await response.body?.cancel();
    }
    console.log('Inventory served 12 consecutive requests after DNS convergence with one replica stopped.');
  } finally {
    compose('up', '-d', '--no-deps', '--wait', '--scale', 'inventory=2', 'inventory');
  }
  await ready();
  console.log('Restored two Inventory replicas; all applications are ready.');
}

async function main() {
  assert.equal(process.env.APP_PROFILE, 'test', 'Scaling test requires isolated test infrastructure');
  assert.equal(process.env.COMPOSE_PROJECT_NAME, 'booking-test');
  const services = ['identity', 'inventory', 'booking', 'payment', 'gateway'];
  const baseline = services.map(service => {
    const ids = compose('ps', '-q', service).trim().split(/\s+/).filter(Boolean);
    assert.ok(ids.length, 'Start the shared backend before scaling ' + service);
    return service + '=' + ids.length;
  });
  try { await exerciseReplicas(); } finally {
    compose('up', '-d', '--no-build', '--no-deps', '--wait', ...baseline.flatMap(scale => ['--scale', scale]), ...services);
    await ready();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });

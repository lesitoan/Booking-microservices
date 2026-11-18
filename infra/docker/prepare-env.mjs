import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { definitions } from '../rabbitmq/definitions.mjs';

const mode = process.argv[2] ?? 'dev';
if (!['dev', 'test', 'benchmark', 'remote'].includes(mode)) throw Error('Use dev, test, benchmark, or remote.');
const remote = mode === 'remote';
const profile = mode === 'test' || mode === 'benchmark' ? 'test' : 'dev';
const config = new Map();
const secret = () => randomBytes(32).toString('hex');
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
config.set('APP_PROFILE', profile);
config.set('COMPOSE_PROJECT_NAME', 'booking-' + mode);
if (mode === 'benchmark') config.set('GATEWAY_STANDARD_RATE', 'true');
config.set('GATEWAY_PORT', mode === 'benchmark' ? '18081' : mode === 'test' ? '18080' : '8080');
config.set('CORS_ORIGINS', 'http://localhost:5173,http://localhost:' + config.get('GATEWAY_PORT'));
config.set('IDENTITY_SIGNING_KEY_B64', Buffer.from(privateKey.export({ type: 'pkcs8', format: 'pem' })).toString('base64'));
config.set('JWT_ISSUER', 'booking-identity');
config.set('DEMO_ADMIN_EMAIL', 'admin@example.test');
config.set('DEMO_ADMIN_PASSWORD', secret());
config.set('DEMO_CUSTOMER_EMAIL', 'customer@example.test');
config.set('DEMO_CUSTOMER_PASSWORD', secret());
config.set('BOOKING_SERVICE_SECRET', secret());
config.set('PAYMENT_ADAPTER', profile === 'test' ? 'test' : 'disabled');
if (profile === 'test') config.set('TEST_WEBHOOK_KEY', secret());

if (!remote) {
  config.set('POSTGRES_PASSWORD', secret());
  config.set('RABBITMQ_ADMIN_PASSWORD', secret());
}

for (const service of ['identity', 'inventory', 'booking', 'payment']) {
  const name = service.toUpperCase();
  if (remote) {
    config.set(name + '_DATABASE_URL', '');
    config.set(name + '_MIGRATION_URL', '');
    if (service !== 'identity') config.set(name + '_BROKER_URL', '');
    continue;
  }
  const dbPassword = secret();
  const migrationPassword = secret();
  config.set(name + '_DB_PASSWORD', dbPassword);
  config.set(name + '_MIGRATION_PASSWORD', migrationPassword);
  config.set(name + '_DATABASE_URL', 'postgres://' + service + '_app:' + dbPassword + '@postgres:5432/' + service + '_db');
  config.set(name + '_MIGRATION_URL', 'postgres://' + service + '_migration:' + migrationPassword + '@postgres:5432/' + service + '_db');
  if (service !== 'identity') {
    const brokerPassword = secret();
    config.set(name + '_BROKER_PASSWORD', brokerPassword);
    config.set(name + '_BROKER_URL', 'amqp://' + service + ':' + brokerPassword + '@rabbitmq:5672/booking');
  }
}
const path = mode === 'dev' ? '.env.booking' : '.env.booking-' + mode;
const definitionsPath = path + '-rabbitmq.json';
if (!remote) config.set('RABBITMQ_DEFINITIONS_FILE', './' + definitionsPath);
writeFileSync(path, Array.from(config, ([k, v]) => k + '=' + v).join('\n') + '\n', {
  mode: 0o600, flag: 'wx',
});
if (!remote) writeFileSync(definitionsPath, JSON.stringify(definitions(config)) + '\n', { mode: 0o644, flag: 'wx' });
console.log('Created ' + path + ' with local credentials.');

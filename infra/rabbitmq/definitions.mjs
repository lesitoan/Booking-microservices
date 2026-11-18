import { createHash, randomBytes } from 'node:crypto';

const vhost = 'booking';
const workers = ['inventory', 'booking', 'payment'];
const queue = worker => worker + (worker === 'booking' ? '.results.v1' : '.commands.v1');
const main = worker => worker === 'booking' ? 'booking.results.v1' : 'booking.commands.v1';

export function definitions(config) {
  const user = (name, tags, password) => {
    const salt = randomBytes(4);
    const hash = createHash('sha256').update(salt).update(password).digest();
    return { name, tags, password_hash: Buffer.concat([salt, hash]).toString('base64'), hashing_algorithm: 'rabbit_password_hashing_sha256' };
  };
  const exchange = name => ({ name, vhost, type: 'topic', durable: true, auto_delete: false, internal: false, arguments: {} });
  const durableQueue = (name, args = {}) => ({ name, vhost, durable: true, auto_delete: false, arguments: args });
  const binding = (source, destination, routing_key) => ({ source, vhost, destination, destination_type: 'queue', routing_key, arguments: {} });
  const escape = name => name.replaceAll('.', '\\.');
  const transports = ['booking.commands.v1', 'booking.results.v1'];
  const queues = [];
  const bindings = [];
  for (const worker of workers) {
    const base = queue(worker);
    const retry = worker + '.retry.v1';
    const redelivery = worker + '.redelivery.v1';
    const dlq = worker + '.dlq.v1';
    const dead = worker + '.dead.v1';
    transports.push(retry, redelivery, dead);
    queues.push(durableQueue(base), durableQueue(dlq));
    bindings.push(binding(redelivery, base, 'retry'), binding(dead, dlq, 'failed'));
    if (worker === 'booking') {
      for (const sender of ['inventory', 'payment']) bindings.push(binding(main(worker), base, sender + '.#'));
    } else {
      bindings.push(binding(main(worker), base, worker + '.#'));
    }
    for (const delay of [1000, 3000, 10000]) {
      const name = worker + '.retry.' + delay + '.v1';
      queues.push(durableQueue(name, {
        'x-queue-type': 'quorum', 'x-dead-letter-strategy': 'at-least-once', 'x-overflow': 'reject-publish',
        'x-message-ttl': delay, 'x-dead-letter-exchange': redelivery, 'x-dead-letter-routing-key': 'retry',
      }));
      bindings.push(binding(retry, name, String(delay)));
    }
  }
  const namePattern = (...names) => '^(' + names.map(escape).join('|') + ')$';
  return {
    users: [
      user('booking_admin', ['administrator'], config.get('RABBITMQ_ADMIN_PASSWORD')),
      ...workers.map(w => user(w, [], config.get(w.toUpperCase() + '_BROKER_PASSWORD'))),
    ],
    vhosts: [{ name: vhost }],
    permissions: [
      { user: 'booking_admin', vhost, configure: '.*', write: '.*', read: '.*' },
      ...workers.map(w => ({
        user: w, vhost, configure: '^$', read: namePattern(queue(w)),
        write: namePattern(w === 'booking' ? 'booking.commands.v1' : 'booking.results.v1', w + '.retry.v1', w + '.dead.v1'),
      })),
    ],
    topic_permissions: workers.map(w => ({
      user: w, vhost, exchange: w === 'booking' ? 'booking.commands.v1' : 'booking.results.v1',
      write: w === 'booking' ? '^(inventory|payment)\\.' : '^' + w + '\\.',
      read: '^$',
    })),
    exchanges: transports.map(exchange),
    queues,
    bindings,
  };
}

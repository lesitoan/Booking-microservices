import type { Service } from '../../platform/config';

const id = '[0-9a-fA-F-]{36}';
const v1 = '/api/v1';
const routes: [string, string, Service][] = [
  ['POST', '/auth/(register|login|refresh|logout|password)', 'identity'],
  ['GET', '/auth/(me|\\.well-known/jwks\\.json)', 'identity'],
  ['GET|POST', '/admin/users', 'identity'],
  ['GET|PATCH', '/admin/users/' + id, 'identity'],
  ['POST', '/admin/users/' + id + '/(lock|unlock)', 'identity'],
  ['GET', '/(property|rooms|rooms/' + id + ')', 'inventory'],
  ['GET', '/availability-calendar', 'inventory'],
  ['GET', '/admin/availability-calendar', 'inventory'],
  ['POST', '/quotes', 'inventory'],
  ['GET|PATCH', '/admin/property', 'inventory'],
  ['GET|POST', '/admin/rooms', 'inventory'],
  ['GET|PATCH', '/admin/rooms/' + id, 'inventory'],
  ['POST', '/admin/rooms/' + id + '/(archive|restore)', 'inventory'],
  ['GET|PUT|DELETE', '/admin/rooms/' + id + '/prices', 'inventory'],
  ['GET', '/admin/rooms/' + id + '/calendar', 'inventory'],
  ['POST|GET', '/bookings', 'booking'],
  ['GET', '/bookings/' + id, 'booking'],
  ['POST', '/bookings/' + id + '/(pay|cancel|cancellations)', 'booking'],
  ['GET', '/admin/bookings(/calendar-status)?', 'booking'],
  ['GET', '/admin/statistics/revenue', 'booking'],
  ['POST', '/admin/bookings/' + id + '/(check-in|check-out|cancel)', 'booking'],
  ['POST', '/admin/bookings/' + id + '/cancellations/' + id + '/decision', 'booking'],
  ['GET', '/admin/sagas(/' + id + ')?', 'booking'],
  ['POST', '/admin/sagas/' + id + '/recover', 'booking'],
  ['GET', '/payments/' + id, 'payment'],
  ['POST', '/payments/' + id + '/check', 'payment'],
  ['GET', '/admin/payments/(reviews|receipts/' + id + '|refunds(/' + id + ')?)', 'payment'],
  [
    'POST',
    '/admin/payments/(reconcile|receipts/' + id + '/refund|refunds/' + id + '/retry)',
    'payment',
  ],
];

const routeMatchers = routes.map(([methods, path, service]) => ({
  methods: methods.split('|'),
  path: new RegExp('^' + v1 + path + '$'),
  service,
}));

export function upstreamFor(method: string, path: string): Service | undefined {
  if (method === 'POST' && path === '/webhooks/sepay') return 'payment';
  return routeMatchers.find((route) => route.methods.includes(method) && route.path.test(path))
    ?.service;
}

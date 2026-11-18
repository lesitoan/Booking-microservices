import { writeFileSync } from 'node:fs';
import { z } from 'zod';
import { uuid } from '../http';
import { registration, credentials, emptyBody, serviceTokenRequest } from '../identity';
import { adminRoomSearch, createRoom, dateRange, roomQuote, roomSearch, updatePrices, updateProperty, updateRoom } from '../inventory';
import { adminRecover, adminSagaSearch, bookingSearch, bookingStates, cancellation, createBooking } from '../booking';

type Schema = Record<string, unknown>;
type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';
type Who = 'public' | 'user' | 'CUSTOMER' | 'ADMIN' | 'provider' | 'refresh' | 'service' | 'serviceClient';
type Route = {
  summary: string; method: Method; path: string; who?: Who;
  body?: z.ZodType | Schema; query?: z.ZodType; result?: Schema;
  code?: 200 | 201 | 202; raw?: boolean; key?: boolean; version?: boolean; paged?: boolean;
  description?: string;
};

const nil = { type: 'null' };
const text = { type: 'string' };
const bool = { type: 'boolean' };
const integer = { type: 'integer' };
const dateTime = { type: 'string', format: 'date-time' };
const date = { type: 'string', format: 'date' };
const id = { type: 'string', format: 'uuid' };
const nullable = (shape: Schema) => ({ anyOf: [shape, nil] });
const moneyString = { type: 'string', pattern: '^[1-9][0-9]{0,13}$', example: '550000' };
const ref = (name: string) => ({ $ref: '#/components/schemas/' + name });
const array = (items: Schema) => ({ type: 'array', items });
const object = (properties: Record<string, Schema>, required = Object.keys(properties)) => ({
  type: 'object', properties, required,
});
const states = { type: 'string', enum: bookingStates };
const nightly = object({ date, amount: moneyString });
const financial = object({
  allocationId: nullable(id),
  issues: array(object({ reviewId: id, reason: text })),
  reviews: array(object({ reviewId: id, reason: text })),
  refunds: array(object({ receiptId: id, refundId: nullable(id), state: text, amount: moneyString, updatedAt: dateTime })),
  updatedAt: dateTime,
}, ['allocationId']);
const schemas = {
  Error: object({
    error: object({ code: text, message: text, details: array({}) }), correlationId: id,
  }),
  User: object({ id, email: { type: 'string', format: 'email' }, displayName: text, role: { enum: ['CUSTOMER','ADMIN'] } }),
  Login: object({ accessToken: text, expiresIn: integer, user: ref('User') }),
  Property: object({
    name: text, city: text, address: text, description: text, imageUrls: array({ type: 'string', format: 'uri' }),
    timezone: { const: 'Asia/Ho_Chi_Minh' }, acceptingBookings: bool, version: integer,
  }, ['name','city','address','description','imageUrls','timezone','acceptingBookings']),
  Room: object({
    id, code: text, description: text, capacity: integer, basePrice: moneyString, amenities: array(text),
    imageUrls: array({ type: 'string', format: 'uri' }), active: bool, version: integer,
  }, ['id','code','description','capacity','basePrice','amenities','imageUrls']),
  Quote: object({
    quoteId: id, roomId: id, ownerId: id, checkIn: date, checkOut: date, guestCount: integer, nights: integer,
    nightlyPrices: array(nightly), totalAmount: moneyString, currency: { const: 'VND' },
    expiresAt: dateTime, availabilityGuaranteed: { const: false },
  }, ['quoteId','roomId','checkIn','checkOut','guestCount','nights','nightlyPrices','totalAmount','currency','expiresAt','availabilityGuaranteed']),
  Prices: object({
    roomId: id, fromDate: date, toDate: date, basePrice: moneyString, overrides: array(nightly), version: integer, affectedDays: integer,
  }, ['roomId','fromDate','toDate','basePrice','overrides','version']),
  Booking: object({
    bookingId: id, reservationId: id, state: states, reasonCode: nullable(text), holdExpiresAt: nullable(dateTime),
    attemptId: nullable(id), confirmedAt: nullable(dateTime), snapshot: object({
      quoteId: id, roomId: id, checkIn: date, checkOut: date, guestCount: integer, nights: integer,
      nightlyPrices: array(nightly), totalAmount: moneyString, currency: { const: 'VND' },
    }), financialSummary: financial, allowedActions: array(text), version: integer, createdAt: dateTime, updatedAt: dateTime,
  }),
  BookingAccepted: object({ bookingId: id, statusUrl: text, state: states, attemptId: id }, ['bookingId','statusUrl','state']),
  Payment: object({
    attemptId: id, bookingId: id, state: text, amount: moneyString, currency: { const: 'VND' }, deadline: dateTime,
    instructionsClosed: bool, updatedAt: dateTime, financialSummary: financial, instruction: nullable(object({
      paymentCode: { type: 'string', pattern: '^BK[0-9]{8}$' }, amount: moneyString, currency: { const: 'VND' },
      bankName: text, accountNumber: text, deadline: dateTime, qrUrl: nullable({ type: 'string', format: 'uri' }),
    })),
  }),
  Review: object({ reviewId: id, receiptId: id, reason: text, state: text, mappingState: text, amount: moneyString, direction: text, accountLast4: text, createdAt: dateTime }),
  Refund: object({ refundId: id, receiptId: id, bookingId: nullable(id), amount: moneyString, state: text, lastError: nullable(text), createdAt: dateTime, updatedAt: dateTime }),
  Receipt: object({ receiptId: id, disposition: text, mappingState: text, amount: moneyString, direction: text, bank: text,
    accountLast4: text, observedAt: dateTime, aliases: array(object({ namespace: text, providerId: text })), refund: nullable(ref('Refund')),
  }),
  Saga: object({ sagaId: id, bookingId: id, state: text, deadline: nullable(dateTime), version: integer,
    reasonCode: nullable(text), updatedAt: dateTime, createdAt: dateTime,
    timeline: array(object({ kind: text, messageId: nullable(id), detail: {}, recordedAt: dateTime })),
    recovery: array(object({ id, receiptId: id, refundId: nullable(id), state: text, updatedAt: dateTime })),
  }, ['sagaId','bookingId','state','deadline','version','reasonCode','updatedAt','createdAt']),
  ReconcileAccepted: object({ jobId: id, state: text }),
  WebhookVerdict: object({ success: bool }),
  WebhookRequest: object({
    id: integer, gateway: text, transactionDate: { ...text, example: '2026-11-19 20:12:20' },
    accountNumber: text, transferType: { enum: ['in','out'] }, transferAmount: { ...integer, minimum: 1 },
    code: nullable(text), referenceCode: nullable(text), content: text,
  }, ['id','gateway','transactionDate','accountNumber','transferType','transferAmount']),
  Health: object({ status: { enum: ['UP','DOWN'] } }),
};

const reason = z.string().trim().min(1).max(255);
const listing = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(20).default(20),
  state: z.string().optional(),
});
const routes: Route[] = [
  { method:'get', path:'/health/live', summary:'Process liveness', raw:true, result:ref('Health') },
  { method:'get', path:'/health/ready', summary:'Dependency readiness', raw:true, result:ref('Health') },
  { method:'post', path:'/api/v1/auth/register', summary:'Register a Customer', body:registration, code:201, result:ref('User') },
  { method:'post', path:'/api/v1/auth/login', summary:'Start a session', body:credentials, result:ref('Login') },
  { method:'post', path:'/api/v1/auth/refresh', summary:'Rotate refresh cookie', who:'refresh', body:emptyBody, result:ref('Login') },
  { method:'post', path:'/api/v1/auth/logout', summary:'Revoke the current refresh family', who:'refresh', body:emptyBody, result:object({ loggedOut:bool }) },
  { method:'get', path:'/api/v1/auth/me', summary:'Read current user', who:'user', result:ref('User') },
  { method:'get', path:'/api/v1/auth/.well-known/jwks.json', summary:'Public verification keys', raw:true, result:object({ keys:array(object({ kty:text, kid:text, alg:text, use:text, n:text, e:text })) }) },
  { method:'get', path:'/api/v1/property', summary:'Read the property', result:ref('Property') },
  { method:'get', path:'/api/v1/rooms', summary:'Search available rooms', query:roomSearch, paged:true,
    result:object({ rooms:array(ref('Room')), availabilityCheckedAt:dateTime }, ['rooms']) },
  { method:'get', path:'/api/v1/rooms/{id}', summary:'Read a room', result:ref('Room') },
  { method:'post', path:'/api/v1/quotes', summary:'Price a stay for two minutes', who:'CUSTOMER', body:roomQuote, code:201, result:ref('Quote') },
  { method:'get', path:'/api/v1/admin/property', summary:'Read property settings', who:'ADMIN', result:ref('Property') },
  { method:'patch', path:'/api/v1/admin/property', summary:'Update property settings', who:'ADMIN', version:true, body:updateProperty, result:ref('Property') },
  { method:'get', path:'/api/v1/admin/rooms', summary:'List rooms for management', who:'ADMIN', query:adminRoomSearch, paged:true, result:array(ref('Room')) },
  { method:'post', path:'/api/v1/admin/rooms', summary:'Create a room', who:'ADMIN', key:true, body:createRoom, code:201, result:ref('Room') },
  { method:'get', path:'/api/v1/admin/rooms/{id}', summary:'Read room settings', who:'ADMIN', result:ref('Room') },
  { method:'patch', path:'/api/v1/admin/rooms/{id}', summary:'Update room settings', who:'ADMIN', version:true, body:updateRoom, result:ref('Room') },
  { method:'post', path:'/api/v1/admin/rooms/{id}/archive', summary:'Archive a room', who:'ADMIN', key:true, version:true, body:emptyBody, result:ref('Room') },
  { method:'get', path:'/api/v1/admin/rooms/{id}/prices', summary:'Read a nightly price range', who:'ADMIN', query:dateRange, result:ref('Prices') },
  { method:'put', path:'/api/v1/admin/rooms/{id}/prices', summary:'Replace nightly price overrides', who:'ADMIN', version:true, body:updatePrices, result:ref('Prices') },
  { method:'delete', path:'/api/v1/admin/rooms/{id}/prices', summary:'Remove nightly price overrides', who:'ADMIN', version:true, query:dateRange, result:ref('Prices') },
  { method:'get', path:'/api/v1/admin/rooms/{id}/calendar', summary:'Read a room reservation calendar', who:'ADMIN', query:dateRange,
    result:object({ roomId:id, fromDate:date, toDate:date, reservations:array(object({
      reservationId:id, bookingId:id, checkIn:date, checkOut:date, state:text, expiresAt:dateTime,
    })) }) },
  { method:'post', path:'/api/v1/bookings', summary:'Request a hold from a quote', who:'CUSTOMER', key:true, body:createBooking, code:202, result:ref('BookingAccepted') },
  { method:'get', path:'/api/v1/bookings', summary:'List my bookings', who:'CUSTOMER', query:bookingSearch, paged:true, result:array(ref('Booking')) },
  { method:'get', path:'/api/v1/bookings/{id}', summary:'Read booking summary', who:'user', result:ref('Booking'), description:'Customer sees their own booking. Admin may read bookings.' },
  { method:'post', path:'/api/v1/bookings/{id}/pay', summary:'Prepare the transfer instruction', who:'CUSTOMER', key:true, body:emptyBody, code:202, result:ref('BookingAccepted') },
  { method:'post', path:'/api/v1/bookings/{id}/cancel', summary:'Cancel a booking before payment', who:'CUSTOMER', key:true, body:cancellation, code:202, result:ref('BookingAccepted') },
  { method:'get', path:'/api/v1/payments/{id}', summary:'Read payment and transfer instruction', who:'user', result:ref('Payment'), description:'Customer sees their own payments. Admin may read payments.' },
  { method:'post', path:'/api/v1/payments/{id}/check', summary:'Request payment reconciliation', who:'CUSTOMER', key:true, body:emptyBody, code:202, result:ref('ReconcileAccepted'), description:'One job per attempt within a 30 second cooldown.' },
  { method:'post', path:'/webhooks/sepay', summary:'Receive SePay transfer notification', who:'provider', raw:true, body:ref('WebhookRequest'), code:201, result:ref('WebhookVerdict'), description:'A true verdict means the receipt was allocated. The booking still requires Inventory confirmation.' },
  { method:'get', path:'/api/v1/admin/sagas', summary:'List Saga instances', who:'ADMIN', query:adminSagaSearch, paged:true, result:array(ref('Saga')) },
  { method:'get', path:'/api/v1/admin/sagas/{id}', summary:'Read Saga timeline and recovery', who:'ADMIN', result:ref('Saga') },
  { method:'post', path:'/api/v1/admin/sagas/{id}/recover', summary:'Recover the current Saga step', who:'ADMIN', key:true, body:adminRecover, code:202, result:object({ sagaId:id, state:text, commandIds:array(id) }) },
  { method:'get', path:'/api/v1/admin/payments/reviews', summary:'List receipts under review', who:'ADMIN', query:listing, paged:true, result:array(ref('Review')) },
  { method:'get', path:'/api/v1/admin/payments/receipts/{id}', summary:'Inspect a receipt and source aliases', who:'ADMIN', result:ref('Receipt') },
  { method:'get', path:'/api/v1/admin/payments/refunds', summary:'List refund operations', who:'ADMIN', query:listing, paged:true, result:array(ref('Refund')) },
  { method:'get', path:'/api/v1/admin/payments/refunds/{id}', summary:'Inspect a refund', who:'ADMIN', result:ref('Refund') },
  { method:'post', path:'/api/v1/admin/payments/reconcile', summary:'Request scoped reconciliation', who:'ADMIN', key:true, code:202, result:ref('ReconcileAccepted'),
    body:z.strictObject({ reason, attemptId:uuid.optional(), receiptId:uuid.optional() }), description:'Supply at most one of attemptId and receiptId.' },
  { method:'post', path:'/api/v1/admin/payments/receipts/{id}/refund', summary:'Request full refund of an eligible review receipt', who:'ADMIN', key:true, code:202,
    result:object({ refundId:id, state:text }), body:z.strictObject({ reason }) },
  { method:'post', path:'/api/v1/admin/payments/refunds/{id}/retry', summary:'Resume a pending or unknown refund', who:'ADMIN', key:true, code:202,
    result:object({ refundId:id, state:text }), body:z.strictObject({ reason }) },
  { method:'post', path:'/internal/v1/identity/service-tokens', summary:'Issue an allowlisted service token', who:'serviceClient', body:serviceTokenRequest,
    result:object({ accessToken:text, expiresIn:integer }) },
  { method:'get', path:'/internal/v1/inventory/quotes/{id}', summary:'Read owner-bound quote snapshot', who:'service', result:ref('Quote'), description:'Requires quote:read scope and verified X-Booking-Actor.' },
  { method:'get', path:'/internal/v1/inventory/reservations/{id}', summary:'Read authoritative reservation and intent', who:'service',
    result:object({ reservationId:id, bookingId:id, roomId:id, intentStatus:text, version:integer, observedAt:dateTime,
      reservation:nullable(object({ state:text, checkIn:date, checkOut:date, heldAt:dateTime, expiresAt:dateTime, confirmedAt:nullable(dateTime) })),
    }), description:'Requires reservation:read scope.' },
  { method:'get', path:'/internal/v1/payment/attempts/{id}', summary:'Read allocation projection', who:'service', result:ref('Payment'), description:'Requires payment:read scope.' },
  { method:'get', path:'/internal/v1/payment/receipts/{id}', summary:'Read receipt refund eligibility', who:'service',
    result:object({ receiptId:id, amount:moneyString, bookingId:nullable(id), disposition:text, mappingState:text, allocated:bool, refundableMappingReady:bool }), description:'Requires receipt:read scope.' },
];


const errors: Record<number, string> = {
  400:'Malformed JSON', 401:'Unauthenticated or rejected credential', 403:'Role, scope or Origin rejected',
  404:'Resource unavailable to the caller', 409:'State, version or idempotency conflict',
  413:'Request body exceeds the limit', 415:'Unsupported content encoding', 422:'Validation or required key error', 428:'If-Match is required',
  429:'Rate limit exceeded', 500:'Internal error', 502:'Upstream unavailable', 503:'Dependency unavailable',
  504:'Upstream timeout',
};
const media = (schema: Schema) => ({ 'application/json': { schema } });

function versionedBody(schema: Route['body']): Schema {
  if (!schema) return {};
  if (schema instanceof z.ZodType) {
    const { $schema: _dialect, ...contents } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
    return contents;
  }
  return schema;
}

function envelope(data: Schema, paginated: boolean): Schema {
  const page = paginated ? { page:integer, pageSize:integer, total:integer } : {};
  const meta = { type:'object', properties:{ correlationId:id, ...page }, required:['correlationId', ...Object.keys(page)] };
  return object({ data, meta });
}

function security(who: Who) {
  switch (who) {
    case 'public': return [];
    case 'provider': return [{ providerKey:[] }];
    case 'refresh': return [{ refreshCookie:[] }];
    case 'service': return [{ serviceToken:[] }];
    case 'serviceClient': return [{ serviceClient:[] }];
    default: return [{ accessToken:[] }];
  }
}

function buildRoute(route: Route) {
  const who = route.who ?? 'public';
  const params: Schema[] = [];
  if (route.path.includes('{id}')) params.push({ name:'id', in:'path', required:true, schema:id });
  if (route.query) {
    const query = versionedBody(route.query);
    const required = query.required as string[] | undefined;
    for (const [name, schema] of Object.entries((query.properties ?? {}) as Record<string, Schema>)) {
      params.push({ name, in:'query', required:required?.includes(name) ?? false, schema });
    }
  }
  if (route.key) params.push({
    name:'Idempotency-Key', in:'header', required:true, schema:id,
    description:'Repeat the same UUID only for a retry of the same request.',
  });
  if (route.version) params.push({ name:'If-Match', in:'header', required:true, schema:{ ...text, example:'"3"' } });
  if (who === 'refresh') params.push({ name:'Origin', in:'header', required:true, schema:{ ...text, example:'http://localhost:5173' } });
  if (route.path.includes('/internal/v1/inventory/quotes/')) params.push({ name:'X-Booking-Actor', in:'header', required:true, schema:id });
  params.push({ name:'X-Correlation-Id', in:'header', required:false, schema:id });
  const code = route.code ?? 200;
  const result = route.result ?? {};
  const goodHeaders: Record<string, unknown> = { 'X-Correlation-Id':{ schema:id } };
  if (/\/auth\/(login|refresh|logout)$/.test(route.path)) goodHeaders['Set-Cookie'] = {
    description:'Refresh cookie with HttpOnly and SameSite=Strict.', schema:text,
  };
  const responses: Record<string, unknown> = {
    [String(code)]: {
      description:code === 202 ? 'Accepted for asynchronous processing' : code === 201 ? 'Created or recorded' : 'Success',
      headers:goodHeaders, content:media(route.raw ? result : envelope(result, Boolean(route.paged))),
    },
  };
  const relevant = route.path.startsWith('/health/') ? (route.path.endsWith('ready') ? [503] : [])
    : [404, 422, 500, ...(route.method !== 'get' ? [400, 409, 413, 415] : []), ...(who === 'public' ? [] : [401,403]),
      ...(route.path.startsWith('/internal/') ? [503] : [429,502,503,504]), ...(route.version ? [428] : [])];
  for (const status of relevant) {
    const schema = route.path.startsWith('/health/') ? ref('Health')
      : who === 'provider' && [400,401,422,503].includes(status) ? ref('WebhookVerdict') : ref('Error');
    responses[String(status)] = { description:errors[status], content:media(schema) };
  }
  const tag = who === 'provider' ? 'Webhooks' : route.path.startsWith('/internal') ? 'Internal' :
    route.path.includes('/admin/') ? 'Admin' : route.path.includes('/auth/') ? 'Identity' :
      route.path.startsWith('/health') ? 'Health' : route.path.includes('/bookings') ? 'Booking' :
        route.path.includes('/payments') ? 'Payment' : 'Inventory';
  return {
    operationId: route.method + route.path.replace(/[^a-zA-Z0-9]+/g, ' ').trim().split(' ')
      .map(word => word[0].toUpperCase() + word.slice(1)).join(''),
    summary:route.summary, tags:[tag], security:security(who),
    ...(route.description || who === 'ADMIN' || who === 'CUSTOMER'
      ? { description:[who === 'ADMIN' || who === 'CUSTOMER' ? 'Role ' + who + '.' : '', route.description ?? ''].filter(Boolean).join(' ') } : {}),
    parameters:params,
    ...(route.body ? { requestBody:{ required:route.body !== emptyBody && route.body !== cancellation, content:media(versionedBody(route.body)) } } : {}),
    responses,
  };
}

const paths: Record<string, Record<string, ReturnType<typeof buildRoute>>> = {};
for (const route of routes) (paths[route.path] ??= {})[route.method] = buildRoute(route);

writeFileSync('packages/contracts/openapi/openapi.json', JSON.stringify({
  openapi:'3.1.0',
  info:{
    title:'Booking Microservices API', version:'1.0.0',
    description:'Public routes use the Gateway. Internal routes require service credentials and are accessible only inside the backend network. Monetary values are decimal strings in VND.',
  },
  servers:[{ url:'http://localhost:8080', description:'Local Gateway. Internal paths target the corresponding service.' }],
  paths,
  components:{
    schemas,
    securitySchemes:{
      accessToken:{ type:'http', scheme:'bearer', bearerFormat:'JWT' },
      serviceToken:{ type:'http', scheme:'bearer', bearerFormat:'JWT' },
      serviceClient:{ type:'http', scheme:'basic' },
      refreshCookie:{ type:'apiKey', in:'cookie', name:'booking_refresh' },
      providerKey:{ type:'apiKey', in:'header', name:'Authorization', description:'Apikey followed by the configured webhook key.' },
    },
  },
}, null, 2) + '\n');

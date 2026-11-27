// Owned by this service; validators are imported only from its own build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { emptyBody } from '../dist/contracts/identity.js';
import { accountGateChange, adminCalendarStatusSearch, adminCancelConfirmed, adminCheckIn, adminDecideCancellation, adminRecover, adminSagaSearch, bookingSearch, bookingStates, cancellation, checkInCode, createBooking, requestConfirmedCancellation, revenueSearch, stayAdminSearch } from '../dist/contracts/booking.js';
const nil = { type: 'null' };
const text = { type: 'string' };
const integer = { type: 'integer' };
const dateTime = { type: 'string', format: 'date-time' };
const date = { type: 'string', format: 'date' };
const id = { type: 'string', format: 'uuid' };
const nullable = (shape) => ({ anyOf: [shape, nil] });
const moneyString = { type: 'string', pattern: '^[1-9][0-9]{0,13}$', example: '550000' };
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const array = (items) => ({ type: 'array', items });
const object = (properties, required = Object.keys(properties)) => ({
    type: 'object', properties, required,
});
const states = { type: 'string', enum: bookingStates };
const nightly = object({ date, amount: moneyString });
const revenueAmount = { type: 'string', pattern: '^[0-9]+$' };
const revenueFields = { bookingCount: integer, cancelledCount: integer, grossAmount: revenueAmount, refundDueAmount: revenueAmount, refundedAmount: revenueAmount, netAmount: revenueAmount };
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
    StayOperations: object({
        cancellation: nullable(object({
            cancellationId: id,
            source: { enum: ['CUSTOMER', 'ADMIN'] },
            status: { enum: ['PENDING', 'APPROVED', 'REJECTED'] },
            reason: nullable(text),
            requestedAt: dateTime,
            refundPercent: { enum: [0, 80, 100] },
            refundAmount: { type: 'string', pattern: '^[0-9]+$' },
            refundState: nullable({ enum: ['PENDING', 'SUCCEEDED', 'REQUIRES_ATTENTION'] }),
            refundId: nullable(id),
            decidedAt: nullable(dateTime),
            decisionReason: nullable(text),
        })),
        customerRefund: nullable(object({ percent: { enum: [80, 100] }, amount: moneyString })),
        checkInCode: nullable(versionedBody(checkInCode)),
        adminActions: array({ enum: ['DECIDE_CANCELLATION', 'CANCEL', 'CHECK_IN', 'CHECK_OUT'] }),
    }),
    Booking: object({
        bookingId: id, reservationId: id, state: states, reasonCode: nullable(text), holdExpiresAt: nullable(dateTime),
        attemptId: nullable(id), confirmedAt: nullable(dateTime),
        scheduledCheckInAt: dateTime, scheduledCheckOutAt: dateTime,
        checkedInAt: nullable(dateTime), checkedOutAt: nullable(dateTime), snapshot: object({
            quoteId: id, roomId: id, roomCode: text, checkIn: date, checkOut: date, guestCount: integer, nights: integer,
            nightlyPrices: array(nightly), totalAmount: moneyString, currency: { const: 'VND' },
        }, ['quoteId', 'roomId', 'checkIn', 'checkOut', 'guestCount', 'nights', 'nightlyPrices', 'totalAmount', 'currency']),
        financialSummary: financial, allowedActions: array(text), version: integer, createdAt: dateTime, updatedAt: dateTime,
    }),
    BookingDetail: { allOf: [ref('Booking'), object({ stay: ref('StayOperations') })] },
    Revenue: object({ fromDate: date, toDate: date, groupBy: { enum: ['day', 'week', 'month'] },
        timezone: { const: 'Asia/Ho_Chi_Minh' }, currency: { const: 'VND' },
        totals: object(revenueFields), periods: array(object({ periodStart: date, ...revenueFields })),
    }),
    BookingAccepted: object({ bookingId: id, statusUrl: text, state: states, attemptId: id }, ['bookingId', 'statusUrl', 'state']),
    Saga: object({ sagaId: id, bookingId: id, state: text, deadline: nullable(dateTime), version: integer,
        reasonCode: nullable(text), updatedAt: dateTime, createdAt: dateTime,
        timeline: array(object({ kind: text, messageId: nullable(id), detail: {}, recordedAt: dateTime })),
        recovery: array(object({ id, receiptId: id, refundId: nullable(id), state: text, updatedAt: dateTime })),
    }, ['sagaId', 'bookingId', 'state', 'deadline', 'version', 'reasonCode', 'updatedAt', 'createdAt']),
    Health: object({ status: { enum: ['UP', 'DOWN'] } })
};
const reason = z.string().trim().min(1).max(255);
const routes = [
    { method: 'get', path: '/health/live', summary: 'Process liveness', raw: true, result: ref('Health') },
    { method: 'get', path: '/health/ready', summary: 'Dependency readiness', raw: true, result: ref('Health') },
    { method: 'put', path: '/internal/v1/booking/account-gates/{id}', summary: 'Set account eligibility to create bookings', who: 'service', body: accountGateChange,
        description: 'Identity only. Same owner and version replay the previous result, including the booking that prevented locking.',
        result: object({ version: integer, blocked: { type: 'boolean' }, blockingBookingId: nullable(id), blockingState: nullable(states) }) },
    { method: 'post', path: '/api/v1/bookings', summary: 'Request a hold from a quote', who: 'CUSTOMER', key: true, body: createBooking, code: 202, result: ref('BookingAccepted') },
    { method: 'get', path: '/api/v1/bookings', summary: 'List my bookings', who: 'CUSTOMER', query: bookingSearch, paged: true, result: array(ref('Booking')) },
    { method: 'get', path: '/api/v1/bookings/{id}', summary: 'Read booking detail and stay operations', who: 'user', result: ref('BookingDetail'), description: 'Customer sees their own booking. Admin may read bookings.' },
    { method: 'post', path: '/api/v1/bookings/{id}/pay', summary: 'Prepare the transfer instruction', who: 'CUSTOMER', key: true, body: emptyBody, code: 202, result: ref('BookingAccepted'), optionalBody: true },
    { method: 'post', path: '/api/v1/bookings/{id}/cancel', summary: 'Cancel a booking before payment', who: 'CUSTOMER', key: true, body: cancellation, code: 202, result: ref('BookingAccepted'), optionalBody: true },
    { method: 'post', path: '/api/v1/bookings/{id}/cancellations', summary: 'Request cancellation of a confirmed booking', who: 'CUSTOMER', key: true, body: requestConfirmedCancellation, result: object({ bookingId: id, cancellationId: id }) },
    { method: 'get', path: '/api/v1/admin/bookings', summary: 'List arrivals, departures, current stays or cancellation requests', who: 'ADMIN', query: stayAdminSearch, paged: true, result: array(ref('Booking')) },
    { method: 'get', path: '/api/v1/admin/statistics/revenue', summary: 'Summarize revenue by original booking date', who: 'ADMIN', query: revenueSearch, result: ref('Revenue'),
        description: 'Inclusive Vietnam date range of at most 366 days. Confirmed bookings contribute gross revenue. Completed cancellations deduct the refund due in the original booking period; actual successful refunds are reported separately.' },
    { method: 'get', path: '/api/v1/admin/bookings/calendar-status', summary: 'Read front desk status for confirmed calendar bookings', who: 'ADMIN', query: adminCalendarStatusSearch, result: array(object({ bookingId: id, status: { type: 'string', enum: ['UPCOMING', 'DUE', 'IN_HOUSE', 'CHECKED_OUT'] } })) },
    { method: 'post', path: '/api/v1/admin/bookings/{id}/check-in', summary: 'Verify the guest check-in code and record arrival', who: 'ADMIN', key: true, body: adminCheckIn, result: object({ bookingId: id }) },
    { method: 'post', path: '/api/v1/admin/bookings/{id}/check-out', summary: 'Record actual guest departure', who: 'ADMIN', key: true, body: emptyBody, optionalBody: true, result: object({ bookingId: id }) },
    { method: 'post', path: '/api/v1/admin/bookings/{id}/cancel', summary: 'Cancel a confirmed reservation as an administrator', who: 'ADMIN', key: true, body: adminCancelConfirmed, result: object({ bookingId: id, cancellationId: id }) },
    { method: 'post', path: '/api/v1/admin/bookings/{id}/cancellations/{cancellationId}/decision', summary: 'Approve or reject a guest cancellation request', who: 'ADMIN', key: true, body: adminDecideCancellation, result: object({ bookingId: id, cancellationId: id }) },
    { method: 'get', path: '/api/v1/admin/sagas', summary: 'List Saga instances', who: 'ADMIN', query: adminSagaSearch, paged: true, result: array(ref('Saga')) },
    { method: 'get', path: '/api/v1/admin/sagas/{id}', summary: 'Read Saga timeline and recovery', who: 'ADMIN', result: ref('Saga') },
    { method: 'post', path: '/api/v1/admin/sagas/{id}/recover', summary: 'Recover the current Saga step', who: 'ADMIN', key: true, body: adminRecover, code: 202, result: object({ sagaId: id, state: text, commandIds: array(id) }) }
];
const errors = {
    400: 'Malformed JSON', 401: 'Unauthenticated or rejected credential', 403: 'Role, scope or Origin rejected',
    404: 'Resource unavailable to the caller', 409: 'State, version or idempotency conflict',
    413: 'Request body exceeds the limit', 415: 'Unsupported content encoding', 422: 'Validation or required key error', 428: 'If-Match is required',
    429: 'Rate limit exceeded', 500: 'Internal error', 502: 'Upstream unavailable', 503: 'Dependency unavailable',
    504: 'Upstream timeout',
};
const media = (schema) => ({ 'application/json': { schema } });
function versionedBody(schema) {
    if (!schema)
        return {};
    if (schema instanceof z.ZodType) {
        const { $schema: _dialect, ...contents } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
        return contents;
    }
    return schema;
}
function envelope(data, paginated) {
    const page = paginated ? { page: integer, pageSize: integer, total: integer } : {};
    const meta = { type: 'object', properties: { correlationId: id, ...page }, required: ['correlationId', ...Object.keys(page)] };
    return object({ data, meta });
}
function security(who) {
    switch (who) {
        case 'public': return [];
        case 'provider': return [{ providerKey: [] }];
        case 'refresh': return [{ refreshCookie: [] }];
        case 'service': return [{ serviceToken: [] }];
        case 'serviceClient': return [{ serviceClient: [] }];
        default: return [{ accessToken: [] }];
    }
}
function buildRoute(route) {
    const who = route.who ?? 'public';
    const params = [];
    for (const [, name] of route.path.matchAll(/\{([^}]+)\}/g))
        params.push({ name, in: 'path', required: true, schema: id });
    if (route.query) {
        const query = versionedBody(route.query);
        const required = query.required;
        for (const [name, schema] of Object.entries((query.properties ?? {}))) {
            params.push({ name, in: 'query', required: required?.includes(name) ?? false, schema });
        }
    }
    if (route.key)
        params.push({
            name: 'Idempotency-Key', in: 'header', required: true, schema: id,
            description: 'Repeat the same UUID only for a retry of the same request.',
        });
    if (route.version)
        params.push({ name: 'If-Match', in: 'header', required: true, schema: { ...text, example: '"3"' } });
    if (who === 'refresh')
        params.push({ name: 'Origin', in: 'header', required: true, schema: { ...text, example: 'http://localhost:5173' } });
    if (route.path.includes('/internal/v1/inventory/quotes/'))
        params.push({ name: 'X-Booking-Actor', in: 'header', required: true, schema: id });
    params.push({ name: 'X-Correlation-Id', in: 'header', required: false, schema: id });
    const code = route.code ?? 200;
    const result = route.result ?? {};
    const goodHeaders = { 'X-Correlation-Id': { schema: id } };
    if (/\/auth\/(login|refresh|logout)$/.test(route.path))
        goodHeaders['Set-Cookie'] = {
            description: 'Refresh cookie with HttpOnly and SameSite=Strict.', schema: text,
        };
    const responses = {
        [String(code)]: {
            description: code === 202 ? 'Accepted for asynchronous processing' : code === 201 ? 'Created or recorded' : 'Success',
            headers: goodHeaders, content: media(route.raw ? result : envelope(result, Boolean(route.paged))),
        },
    };
    const relevant = route.path.startsWith('/health/') ? (route.path.endsWith('ready') ? [503] : [])
        : [404, 422, 500, ...(route.method !== 'get' ? [400, 409, 413, 415] : []), ...(who === 'public' ? [] : [401, 403]),
            ...(route.path.startsWith('/internal/') ? [503] : [429, 502, 503, 504]), ...(route.version ? [428] : [])];
    for (const status of relevant) {
        const schema = route.path.startsWith('/health/') ? ref('Health')
            : who === 'provider' && [400, 401, 422, 503].includes(status) ? ref('WebhookVerdict') : ref('Error');
        responses[String(status)] = { description: errors[status], content: media(schema) };
    }
    const tag = who === 'provider' ? 'Webhooks' : route.path.startsWith('/internal') ? 'Internal' :
        route.path.includes('/admin/') ? 'Admin' : route.path.includes('/auth/') ? 'Identity' :
            route.path.startsWith('/health') ? 'Health' : route.path.includes('/bookings') ? 'Booking' :
                route.path.includes('/payments') ? 'Payment' : 'Inventory';
    return {
        operationId: route.method + route.path.replace(/[^a-zA-Z0-9]+/g, ' ').trim().split(' ')
            .map(word => word[0].toUpperCase() + word.slice(1)).join(''),
        summary: route.summary, tags: [tag], security: security(who),
        ...(route.description || who === 'ADMIN' || who === 'CUSTOMER'
            ? { description: [who === 'ADMIN' || who === 'CUSTOMER' ? 'Role ' + who + '.' : '', route.description ?? ''].filter(Boolean).join(' ') } : {}),
        parameters: params,
        ...(route.body ? { requestBody: { required: !route.optionalBody, content: media(versionedBody(route.body)) } } : {}),
        responses,
    };
}
const paths = {};
for (const route of routes)
    (paths[route.path] ??= {})[route.method] = buildRoute(route);
mkdirSync(new URL('../docs/', import.meta.url), { recursive: true });
writeFileSync(new URL('../docs/openapi.json', import.meta.url), JSON.stringify({
    openapi: '3.1.0',
    info: {
        title: 'Booking Service API', version: '1.0.0',
        description: 'Public routes use the Gateway. Internal routes require service credentials and are accessible only inside the backend network. Monetary values are decimal strings in VND.',
    },
    servers: [{ url: 'http://localhost:8083', description: 'Local booking service.' }],
    paths,
    components: {
        schemas,
        securitySchemes: {
            accessToken: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            serviceToken: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            serviceClient: { type: 'http', scheme: 'basic' },
            refreshCookie: { type: 'apiKey', in: 'cookie', name: 'booking_refresh' },
            providerKey: { type: 'apiKey', in: 'header', name: 'Authorization', description: 'Apikey followed by the configured webhook key.' },
        },
    },
}, null, 2) + '\n');

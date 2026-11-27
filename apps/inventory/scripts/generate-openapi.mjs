// Owned by this service; validators are imported only from its own build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { emptyBody } from '../dist/contracts/identity.js';
import { adminRoomSearch, createRoom, dateRange, roomQuote, roomSearch, updatePrices, updateProperty, updateRoom } from '../dist/contracts/inventory.js';
import { adminCalendarSearch, calendarSearch } from '../dist/modules/availability/availability.dto.js';
const nil = { type: 'null' };
const text = { type: 'string' };
const bool = { type: 'boolean' };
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
const nightly = object({ date, amount: moneyString });
const calendarFields = { fromDate: date, toDate: date, timezone: { const: 'Asia/Ho_Chi_Minh' }, today: date, observedAt: dateTime, acceptingBookings: bool };
const calendarRoom = { roomId: id, code: text, capacity: integer };
const calendarDay = { date, status: { type: 'string', enum: ['AVAILABLE', 'HELD', 'BOOKED'] } };
const schemas = {
    Error: object({
        error: object({ code: text, message: text, details: array({}) }), correlationId: id,
    }),
    Property: object({
        name: text, city: text, address: text, description: text, imageUrls: array({ type: 'string', format: 'uri' }),
        timezone: { const: 'Asia/Ho_Chi_Minh' }, acceptingBookings: bool, version: integer,
    }, ['name', 'city', 'address', 'description', 'imageUrls', 'timezone', 'acceptingBookings']),
    Room: object({
        id, code: text, description: text, capacity: integer, basePrice: moneyString, amenities: array(text),
        imageUrls: array({ type: 'string', format: 'uri' }), active: bool, version: integer,
    }, ['id', 'code', 'description', 'capacity', 'basePrice', 'amenities', 'imageUrls']),
    Quote: object({
        quoteId: id, roomId: id, roomCode: text, ownerId: id, checkIn: date, checkOut: date, guestCount: integer, nights: integer,
        nightlyPrices: array(nightly), totalAmount: moneyString, currency: { const: 'VND' },
        expiresAt: dateTime, availabilityGuaranteed: { const: false },
    }, ['quoteId', 'roomId', 'checkIn', 'checkOut', 'guestCount', 'nights', 'nightlyPrices', 'totalAmount', 'currency', 'expiresAt', 'availabilityGuaranteed']),
    Prices: object({
        roomId: id, fromDate: date, toDate: date, basePrice: moneyString, overrides: array(nightly), version: integer, affectedDays: integer,
    }, ['roomId', 'fromDate', 'toDate', 'basePrice', 'overrides', 'version']),
    AvailabilityCalendar: object({
        ...calendarFields, rooms: array(object({ ...calendarRoom, days: array(object(calendarDay)) })),
    }),
    AdminAvailabilityCalendar: object({
        ...calendarFields, rooms: array(object({ ...calendarRoom, days: array(object({ ...calendarDay, bookingId: nullable(id) })) })),
    }),
    Health: object({ status: { enum: ['UP', 'DOWN'] } })
};
const routes = [
    { method: 'get', path: '/health/live', summary: 'Process liveness', raw: true, result: ref('Health') },
    { method: 'get', path: '/health/ready', summary: 'Dependency readiness', raw: true, result: ref('Health') },
    { method: 'get', path: '/api/v1/property', summary: 'Read the property', result: ref('Property') },
    { method: 'get', path: '/api/v1/rooms', summary: 'Search available rooms', query: roomSearch, paged: true,
        result: object({ rooms: array(ref('Room')), availabilityCheckedAt: dateTime }, ['rooms']) },
    { method: 'get', path: '/api/v1/rooms/{id}', summary: 'Read a room', result: ref('Room') },
    { method: 'get', path: '/api/v1/availability-calendar', summary: 'Read anonymous daily room availability', query: calendarSearch, paged: true, result: ref('AvailabilityCalendar'), description: 'Public projection of Inventory reservations: active rooms, unexpired holds and confirmed nights; excludes checkout. Optional roomId filters to a single active room before pagination. Does not expose booking/reservation IDs or customer information. Maximum 42 days and 20 rooms per page. Availability can change before a hold is accepted.' },
    { method: 'get', path: '/api/v1/admin/availability-calendar', summary: 'Read a weekly room calendar with linked bookings', who: 'ADMIN', query: adminCalendarSearch, paged: true, result: ref('AdminAvailabilityCalendar'), description: 'Maximum 7 nights and 20 rooms per page.' },
    { method: 'post', path: '/api/v1/quotes', summary: 'Price a stay for two minutes', who: 'CUSTOMER', body: roomQuote, code: 201, result: ref('Quote') },
    { method: 'get', path: '/api/v1/admin/property', summary: 'Read property settings', who: 'ADMIN', result: ref('Property') },
    { method: 'patch', path: '/api/v1/admin/property', summary: 'Update property settings', who: 'ADMIN', version: true, body: updateProperty, result: ref('Property') },
    { method: 'get', path: '/api/v1/admin/rooms', summary: 'List rooms for management', who: 'ADMIN', query: adminRoomSearch, paged: true, result: array(ref('Room')) },
    { method: 'post', path: '/api/v1/admin/rooms', summary: 'Create a room', who: 'ADMIN', key: true, body: createRoom, code: 201, result: ref('Room') },
    { method: 'get', path: '/api/v1/admin/rooms/{id}', summary: 'Read room settings', who: 'ADMIN', result: ref('Room') },
    { method: 'patch', path: '/api/v1/admin/rooms/{id}', summary: 'Update room settings', who: 'ADMIN', version: true, body: updateRoom, result: ref('Room') },
    { method: 'post', path: '/api/v1/admin/rooms/{id}/archive', summary: 'Archive a room', who: 'ADMIN', key: true, version: true, body: emptyBody, result: ref('Room'), optionalBody: true },
    { method: 'post', path: '/api/v1/admin/rooms/{id}/restore', summary: 'Restore an archived room', who: 'ADMIN', key: true, version: true, body: emptyBody, result: ref('Room'), optionalBody: true },
    { method: 'get', path: '/api/v1/admin/rooms/{id}/prices', summary: 'Read a nightly price range', who: 'ADMIN', query: dateRange, result: ref('Prices') },
    { method: 'put', path: '/api/v1/admin/rooms/{id}/prices', summary: 'Replace nightly price overrides', who: 'ADMIN', version: true, body: updatePrices, result: ref('Prices') },
    { method: 'delete', path: '/api/v1/admin/rooms/{id}/prices', summary: 'Remove nightly price overrides', who: 'ADMIN', version: true, query: dateRange, result: ref('Prices') },
    { method: 'get', path: '/api/v1/admin/rooms/{id}/calendar', summary: 'Read a room reservation calendar', who: 'ADMIN', query: dateRange,
        result: object({ roomId: id, fromDate: date, toDate: date, reservations: array(object({
                reservationId: id, bookingId: id, checkIn: date, checkOut: date, state: text, expiresAt: dateTime,
            })) }) },
    { method: 'get', path: '/internal/v1/inventory/quotes/{id}', summary: 'Read owner-bound quote snapshot', who: 'service', result: ref('Quote'), description: 'Requires quote:read scope and verified X-Booking-Actor.' },
    { method: 'get', path: '/internal/v1/inventory/reservations/{id}', summary: 'Read authoritative reservation and intent', who: 'service',
        result: object({ reservationId: id, bookingId: id, roomId: id, intentStatus: text, version: integer, observedAt: dateTime,
            reservation: nullable(object({ state: text, checkIn: date, checkOut: date, heldAt: dateTime, expiresAt: dateTime, confirmedAt: nullable(dateTime) })),
        }), description: 'Requires reservation:read scope.' }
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
    if (route.path.includes('{id}'))
        params.push({ name: 'id', in: 'path', required: true, schema: id });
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
        title: 'Inventory Service API', version: '1.0.0',
        description: 'Public routes use the Gateway. Internal routes require service credentials and are accessible only inside the backend network. Monetary values are decimal strings in VND.',
    },
    servers: [{ url: 'http://localhost:8082', description: 'Local inventory service.' }],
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

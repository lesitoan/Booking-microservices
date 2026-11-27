// Owned by this service; validators are imported only from its own build.
import { mkdirSync, writeFileSync } from 'node:fs';
import { paymentSearch, reconcileBody, reasonBody } from '../dist/modules/operations/payment.dto.js';
import { z } from 'zod';
import { emptyBody } from '../dist/contracts/identity.js';
const nil = { type: 'null' };
const text = { type: 'string' };
const bool = { type: 'boolean' };
const integer = { type: 'integer' };
const dateTime = { type: 'string', format: 'date-time' };
const id = { type: 'string', format: 'uuid' };
const nullable = (shape) => ({ anyOf: [shape, nil] });
const moneyString = { type: 'string', pattern: '^[1-9][0-9]{0,13}$', example: '550000' };
const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const array = (items) => ({ type: 'array', items });
const object = (properties, required = Object.keys(properties)) => ({
    type: 'object', properties, required,
});
const paymentRefundSummary = object({ receiptId: id, refundId: nullable(id), state: text, amount: moneyString, updatedAt: dateTime });
const financial = object({
    allocationId: nullable(id),
    issues: array(object({ reviewId: id, reason: text })),
    reviews: array(object({ reviewId: id, reason: text })),
    refunds: array(paymentRefundSummary),
    transactions: array(ref('ReconciliationTransaction')),
    updatedAt: dateTime,
}, ['allocationId']);
const schemas = {
    Error: object({
        error: object({ code: text, message: text, details: array({}) }), correlationId: id,
    }),
    Payment: object({
        environment: { type: 'string', enum: ['disabled', 'test', 'sandbox'], description: 'Provider environment; sandbox and test never represent Live payments.' },
        attemptId: id, bookingId: id, state: text, amount: moneyString, currency: { const: 'VND' }, deadline: dateTime,
        instructionsClosed: bool, updatedAt: dateTime, financialSummary: financial, instruction: nullable(object({
            paymentCode: { type: 'string', pattern: '^BK[0-9]{8}$' }, amount: moneyString, currency: { const: 'VND' },
            bankName: text, accountNumber: text, deadline: dateTime, qrUrl: nullable({ type: 'string', format: 'uri' }),
        })),
    }),
    ReconciliationTransaction: object({
        receiptId: id, amount: moneyString, bankTransactionAt: dateTime, disposition: text,
        reviews: array(object({ reviewId: id, reason: text, state: text })),
        refund: nullable(paymentRefundSummary),
    }),
    Review: object({ reviewId: id, receiptId: id, reason: text, state: text, mappingState: text, amount: moneyString, direction: text, accountLast4: text, createdAt: dateTime }),
    Refund: object({ refundId: id, receiptId: id, bookingId: nullable(id), amount: moneyString, state: text, lastError: nullable(text), createdAt: dateTime, updatedAt: dateTime }),
    RefundDetail: { allOf: [ref('Refund'), object({
        compensationKey: text,
        providerRefundId: nullable(text),
        bankAccountId: nullable(id),
    })] },
    Receipt: object({ receiptId: id, disposition: text, mappingState: text, amount: moneyString, direction: text, bank: text,
        accountLast4: text, observedAt: dateTime, aliases: array(object({ namespace: text, providerId: text })), refund: nullable(ref('Refund')),
    }),
    ReconcileAccepted: object({ jobId: id, state: text }),
    WebhookVerdict: object({ success: bool }),
    WebhookRequest: object({
        id: integer, gateway: text, transactionDate: { ...text, example: '2026-11-19 20:12:20' },
        accountNumber: text, transferType: { enum: ['in', 'out'] }, transferAmount: { ...integer, minimum: 1 },
        code: nullable(text), referenceCode: nullable(text), content: text,
    }, ['id', 'gateway', 'transactionDate', 'accountNumber', 'transferType', 'transferAmount']),
    Health: object({ status: { enum: ['UP', 'DOWN'] } })
};
const reason = z.string().trim().min(1).max(255);
const routes = [
    { method: 'get', path: '/health/live', summary: 'Process liveness', raw: true, result: ref('Health') },
    { method: 'get', path: '/health/ready', summary: 'Dependency readiness', raw: true, result: ref('Health') },
    { method: 'get', path: '/api/v1/payments/{id}', summary: 'Read payment and transfer instruction', who: 'user', result: ref('Payment'), description: 'Customer sees their own payments. Admin may read payments. Includes reconciliation history and refunds grouped by linked receipt.' },
    { method: 'post', path: '/api/v1/payments/{id}/check', summary: 'Request payment reconciliation', who: 'CUSTOMER', key: true, body: emptyBody, code: 202, result: ref('ReconcileAccepted'), description: 'One job per attempt within a 30 second cooldown.', optionalBody: true },
    { method: 'post', path: '/webhooks/sepay', summary: 'Receive SePay transfer notification', who: 'provider', raw: true, body: ref('WebhookRequest'), code: 201, result: ref('WebhookVerdict'), description: 'A true verdict means the receipt was allocated. The booking still requires Inventory confirmation.' },
    { method: 'get', path: '/api/v1/admin/payments/reviews', summary: 'List receipts under review', who: 'ADMIN', query: paymentSearch, paged: true, result: array(ref('Review')) },
    { method: 'get', path: '/api/v1/admin/payments/receipts/{id}', summary: 'Inspect a receipt and source aliases', who: 'ADMIN', result: ref('Receipt') },
    { method: 'get', path: '/api/v1/admin/payments/refunds', summary: 'List refund operations', who: 'ADMIN', query: paymentSearch, paged: true, result: array(ref('Refund')) },
    { method: 'get', path: '/api/v1/admin/payments/refunds/{id}', summary: 'Inspect a refund', who: 'ADMIN',
        result: ref('RefundDetail'), description: 'Returns the SePay lookup values when available: bankAccountId (ba_xid) and providerRefundId (refund_id).',
    },
    { method: 'post', path: '/api/v1/admin/payments/reconcile', summary: 'Request scoped reconciliation', who: 'ADMIN', key: true, code: 202, result: ref('ReconcileAccepted'),
        body: reconcileBody, description: 'Supply at most one of attemptId and receiptId.' },
    { method: 'post', path: '/api/v1/admin/payments/receipts/{id}/refund', summary: 'Request full refund of an eligible review receipt', who: 'ADMIN', key: true, code: 202,
        result: object({ refundId: id, state: text }), body: reasonBody },
    { method: 'post', path: '/api/v1/admin/payments/refunds/{id}/retry', summary: 'Resume a pending or unknown refund', who: 'ADMIN', key: true, code: 202,
        result: object({ refundId: id, state: text }), body: reasonBody },
    { method: 'get', path: '/internal/v1/payment/attempts/{id}', summary: 'Read allocation projection', who: 'service', result: ref('Payment'), description: 'Requires payment:read scope.' },
    { method: 'get', path: '/internal/v1/payment/receipts/{id}', summary: 'Read receipt refund eligibility', who: 'service',
        result: object({ receiptId: id, amount: moneyString, bookingId: nullable(id), disposition: text, mappingState: text, allocated: bool, refundableMappingReady: bool }), description: 'Requires receipt:read scope.' }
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
        title: 'Payment Service API', version: '1.0.0',
        description: 'Public routes use the Gateway. Internal routes require service credentials and are accessible only inside the backend network. Monetary values are decimal strings in VND.',
    },
    servers: [{ url: 'http://localhost:8084', description: 'Local payment service.' }],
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

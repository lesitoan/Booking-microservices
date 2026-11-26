"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const node_test_1 = require("node:test");
const routes_1 = require("../../apps/api-gateway/dist/modules/routing/routes");
const messages_1 = require("../../apps/inventory/dist/contracts/events/messages");
(0, node_test_1.test)('A v1 HoldRoom validates optional extensions while rejecting version and required deadline mismatches', () => {
    const valid = {
        messageId: (0, node_crypto_1.randomUUID)(), producer: 'booking', type: 'HoldRoom.v1', schemaVersion: 1,
        correlationId: (0, node_crypto_1.randomUUID)(), occurredAt: '2026-11-19T10:00:00Z', deadline: '2026-11-19T10:00:15Z',
        operationKey: 'hold:' + (0, node_crypto_1.randomUUID)(),
        payload: { bookingId: (0, node_crypto_1.randomUUID)(), reservationId: (0, node_crypto_1.randomUUID)(), ownerId: (0, node_crypto_1.randomUUID)(), roomId: (0, node_crypto_1.randomUUID)(), quoteId: (0, node_crypto_1.randomUUID)() },
    };
    strict_1.default.deepEqual((0, messages_1.decode)({ ...valid, clientOptional: 'trace', payload: { ...valid.payload, futureField: true } }, 'inventory').payload, valid.payload);
    strict_1.default.throws(() => (0, messages_1.decode)({ ...valid, schemaVersion: 2 }, 'inventory'));
    strict_1.default.throws(() => (0, messages_1.decode)({ ...valid, deadline: undefined }, 'inventory'));
    strict_1.default.throws(() => (0, messages_1.decode)({ ...valid, producer: 'payment' }, 'inventory'));
    strict_1.default.throws(() => (0, messages_1.decode)(valid, 'payment'));
    strict_1.default.equal((0, messages_1.routeFor)(valid.type).key, 'inventory.HoldRoom.v1');
});
(0, node_test_1.test)('OpenAPI and Gateway agree about public operations and keep internal paths private', () => {
    const doc = { paths: {} };
    for (const service of ['identity', 'inventory', 'booking', 'payment']) {
        const owned = JSON.parse((0, node_fs_1.readFileSync)('apps/' + service + '/docs/openapi.json', 'utf8'));
        for (const [path, operations] of Object.entries(owned.paths)) Object.assign(doc.paths[path] ??= {}, operations);
    }
    const methods = new Set();
    const example = (0, node_crypto_1.randomUUID)();
    for (const [route, operations] of Object.entries(doc.paths)) {
        for (const [method, operation] of Object.entries(operations)) {
            const name = operation.operationId;
            strict_1.default.ok(!methods.has(name), name);
            methods.add(name);
            const path = route.replace(/\{[^}]+\}/g, example);
            strict_1.default.ok(Object.keys(operation.responses).some(code => code.startsWith('2')), name);
            if (path.startsWith('/internal') || path.startsWith('/health')) {
                strict_1.default.equal((0, routes_1.upstreamFor)(method.toUpperCase(), path), undefined, name);
            }
            else {
                strict_1.default.ok((0, routes_1.upstreamFor)(method.toUpperCase(), path), name);
            }
        }
    }
    strict_1.default.equal(methods.size, 56);
    strict_1.default.equal((0, routes_1.upstreamFor)('POST', '/test/v1/payment/attempts/' + example + '/decline'), undefined);
    strict_1.default.equal((0, routes_1.upstreamFor)('GET', '/webhooks/sepay'), undefined);
});
(0, node_test_1.test)('SePay sandbox API follows the continuation page and keeps separate provider identities', async (context) => {
    const previousKey = process.env.SEPAY_SANDBOX_API_TOKEN;
    const previousAccount = process.env.SEPAY_BANK_ACCOUNT_ID;
    process.env.SEPAY_SANDBOX_API_TOKEN = (0, node_crypto_1.randomUUID)();
    delete process.env.SEPAY_BANK_ACCOUNT_ID;
    context.after(() => {
        if (previousKey === undefined)
            delete process.env.SEPAY_SANDBOX_API_TOKEN;
        else
            process.env.SEPAY_SANDBOX_API_TOKEN = previousKey;
        if (previousAccount === undefined)
            delete process.env.SEPAY_BANK_ACCOUNT_ID;
        else
            process.env.SEPAY_BANK_ACCOUNT_ID = previousAccount;
    });
    const { SePayApi } = await Promise.resolve().then(() => __importStar(require('../../apps/payment/dist/modules/providers/sepay-api.js')));
    const txs = [(0, node_crypto_1.randomUUID)(), (0, node_crypto_1.randomUUID)()];
    const bank = (0, node_crypto_1.randomUUID)();
    const observed = context.mock.method(globalThis, 'fetch', async (value) => {
        strict_1.default.equal(value.origin, 'https://userapi-sandbox.sepay.vn');
        strict_1.default.equal(value.searchParams.get('transaction_date_sort'), 'asc');
        strict_1.default.equal(value.searchParams.get('q'), 'BK00000100');
        const page = Number(value.searchParams.get('page'));
        return Response.json({
            status: 'success',
            data: [{
                    id: txs[page - 1], bank_account_id: bank, account_number: '9999999999', bank_brand_name: 'Test Bank',
                    transaction_date: '2026-11-19 09:00:00', transfer_type: 'in', code: 'BK00000100',
                    reference_number: 'same-reference', amount_in: 10000, amount_out: 0,
                }],
            meta: { pagination: { has_more: page === 1 } },
        });
    });
    const provider = new SePayApi({
        mode: 'sandbox', account: '9999999999', bankName: 'Test Bank', bankCode: 'TEST',
        authenticates: () => false, instruction: () => undefined,
    });
    const entries = await provider.transactions({ q: 'BK00000100' });
    strict_1.default.deepEqual(entries.rows.map(row => row.providerId), txs);
    strict_1.default.equal(entries.cursor, txs[1]);
    strict_1.default.equal(observed.mock.callCount(), 2);
});

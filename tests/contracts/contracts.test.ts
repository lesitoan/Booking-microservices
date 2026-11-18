import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { upstreamFor } from '../../apps/api-gateway/src/routing/routes';
import { decode, routeFor } from '../../packages/contracts/events/messages';

test('A v1 HoldRoom validates optional extensions while rejecting version and required deadline mismatches', () => {
  const valid = {
    messageId: randomUUID(), producer:'booking', type:'HoldRoom.v1', schemaVersion:1,
    correlationId: randomUUID(), occurredAt:'2026-11-19T10:00:00Z', deadline:'2026-11-19T10:00:15Z',
    operationKey:'hold:' + randomUUID(),
    payload:{ bookingId:randomUUID(), reservationId:randomUUID(), ownerId:randomUUID(), roomId:randomUUID(), quoteId:randomUUID() },
  };
  assert.deepEqual(decode({ ...valid, clientOptional:'trace', payload:{ ...valid.payload, futureField:true } }, 'inventory').payload, valid.payload);
  assert.throws(() => decode({ ...valid, schemaVersion:2 }, 'inventory'));
  assert.throws(() => decode({ ...valid, deadline:undefined }, 'inventory'));
  assert.throws(() => decode({ ...valid, producer:'payment' }, 'inventory'));
  assert.throws(() => decode(valid, 'payment'));
  assert.equal(routeFor(valid.type).key, 'inventory.HoldRoom.v1');
});

test('OpenAPI and Gateway agree about public operations and keep internal paths private', () => {
  const doc = JSON.parse(readFileSync('packages/contracts/openapi/openapi.json', 'utf8')) as {
    paths: Record<string, Record<string, { operationId: string; responses: Record<string, unknown> }>>;
  };
  const methods = new Set<string>();
  const example = randomUUID();
  for (const [route, operations] of Object.entries(doc.paths)) {
    for (const [method, operation] of Object.entries(operations)) {
      const name = operation.operationId;
      assert.ok(!methods.has(name), name);
      methods.add(name);
      const path = route.replace('{id}', example);
      assert.ok(Object.keys(operation.responses).some(code => code.startsWith('2')), name);
      if (path.startsWith('/internal') || path.startsWith('/health')) {
        assert.equal(upstreamFor(method.toUpperCase(), path), undefined, name);
      } else {
        assert.ok(upstreamFor(method.toUpperCase(), path), name);
      }
    }
  }
  assert.equal(methods.size, 46);
  assert.equal(upstreamFor('POST','/test/v1/payment/attempts/' + example + '/decline'), undefined);
  assert.equal(upstreamFor('GET','/webhooks/sepay'), undefined);
});


test('SePay sandbox API follows the continuation page and keeps separate provider identities', async context => {
  const previousKey = process.env.SEPAY_SANDBOX_API_TOKEN;
  const previousAccount = process.env.SEPAY_BANK_ACCOUNT_ID;
  process.env.SEPAY_SANDBOX_API_TOKEN = randomUUID();
  delete process.env.SEPAY_BANK_ACCOUNT_ID;
  context.after(() => {
    if (previousKey === undefined) delete process.env.SEPAY_SANDBOX_API_TOKEN;
    else process.env.SEPAY_SANDBOX_API_TOKEN = previousKey;
    if (previousAccount === undefined) delete process.env.SEPAY_BANK_ACCOUNT_ID;
    else process.env.SEPAY_BANK_ACCOUNT_ID = previousAccount;
  });
  const { SePayApi } = await import('../../apps/payment/src/data/sepay-api.js');
  const txs = [randomUUID(), randomUUID()];
  const bank = randomUUID();
  const observed = context.mock.method(globalThis, 'fetch', async (value: URL) => {
    assert.equal(value.origin, 'https://userapi-sandbox.sepay.vn');
    assert.equal(value.searchParams.get('transaction_date_sort'), 'asc');
    assert.equal(value.searchParams.get('q'), 'BK00000100');
    const page = Number(value.searchParams.get('page'));
    return Response.json({
      status:'success',
      data:[{
        id:txs[page-1], bank_account_id:bank, account_number:'9999999999', bank_brand_name:'Test Bank',
        transaction_date:'2026-11-19 09:00:00', transfer_type:'in', code:'BK00000100',
        reference_number:'same-reference', amount_in:10000, amount_out:0,
      }],
      meta:{ pagination:{ has_more:page===1 } },
    });
  });
  const provider = new SePayApi({
    mode:'sandbox', account:'9999999999', bankName:'Test Bank', bankCode:'TEST',
    authenticates:() => false, instruction:() => undefined,
  });
  const entries = await provider.transactions({ q:'BK00000100' });
  assert.deepEqual(entries.rows.map(row=>row.providerId),txs);
  assert.equal(entries.cursor,txs[1]);
  assert.equal(observed.mock.callCount(),2);
});

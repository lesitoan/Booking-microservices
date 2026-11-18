import type { Express } from 'express';
import { bookingSearch, cancellation, createBooking } from '../../../../packages/contracts/booking';
import { uuid } from '../../../../packages/contracts/http';
import { emptyBody } from '../../../../packages/contracts/identity';
import { actor } from '../../../../packages/technical/auth';
import { transaction } from '../../../../packages/technical/db';
import { parse, reply } from '../../../../packages/technical/http';
import { idempotent, idempotencyKey, sendIdempotent } from '../../../../packages/technical/idempotency';
import { delayBookingResponse } from '../../../../packages/technical/faults';
import { bookingPath, Bookings } from '../data/bookings';

export function mountBookings(server: Express, bookings: Bookings) {
  server.post(bookingPath, async (request, response) => {
    const user = await actor(request, 'CUSTOMER');
    const input = parse(createBooking, request.body);
    const key = idempotencyKey(request);
    const correlationId: string = response.locals.correlationId;
    const result = await transaction(bookings.pool, db => idempotent(db, {
      actorId: user.id, operation: 'createBooking', key, correlationId,
    }, input, async () => ({ status: 202, data: await bookings.create(db, user.id, input.quoteId, correlationId) })));
    await delayBookingResponse(bookings.pool, input.quoteId);
    sendIdempotent(response, result);
  });
  server.post(bookingPath + '/:id/pay', async (request, response) => {
    const user = await actor(request, 'CUSTOMER');
    const resource = parse(uuid, request.params.id);
    const input = parse(emptyBody, request.body);
    const key = idempotencyKey(request);
    const correlationId: string = response.locals.correlationId;
    const result = await transaction(bookings.pool, db => idempotent(db, {
      actorId: user.id, operation: 'payBooking', resource, key, correlationId,
    }, input, async () => ({ status: 202, data: await bookings.pay(db, resource, user.id, correlationId) })));
    sendIdempotent(response, result);
  });
  server.post(bookingPath + '/:id/cancel', async (request, response) => {
    const user = await actor(request, 'CUSTOMER');
    const resource = parse(uuid, request.params.id);
    const input = parse(cancellation, request.body);
    const key = idempotencyKey(request);
    const correlationId: string = response.locals.correlationId;
    const result = await transaction(bookings.pool, db => idempotent(db, {
      actorId: user.id, operation: 'cancelBooking', resource, key, correlationId,
    }, input, async () => ({ status: 202, data: await bookings.cancel(db, resource, user.id, input.reason, correlationId) })));
    sendIdempotent(response, result);
  });
  server.get(bookingPath, async (request, response) => {
    const user = await actor(request, 'CUSTOMER');
    const { items, ...list } = await bookings.list(user.id, parse(bookingSearch, request.query));
    reply(response, 200, items, list);
  });
  server.get(bookingPath + '/:id', async (request, response) => {
    const user = await actor(request);
    reply(response, 200, await bookings.detail(parse(uuid, request.params.id), user.role === 'ADMIN' ? undefined : user.id));
  });
}

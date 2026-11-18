import type { Express, Request, Response } from 'express';
import { actor, requireBooking } from '../../../../packages/technical/auth';
import { transaction } from '../../../../packages/technical/db';
import { ApiError, parse, reply } from '../../../../packages/technical/http';
import { idempotent, idempotencyKey, ifMatch, sendIdempotent } from '../../../../packages/technical/idempotency';
import { uuid } from '../../../../packages/contracts/http';
import { emptyBody } from '../../../../packages/contracts/identity';
import {
  adminRoomSearch, createRoom, dateRange, roomQuote, roomSearch, updatePrices, updateProperty, updateRoom,
} from '../../../../packages/contracts/inventory';
import { adminRangeMaxNights, daysBetween } from '../core/catalog';
import { Catalog, property, room } from '../data/catalog';

import type { Reservations } from '../data/reservations';

const api = '/api/v1';
const rooms = api + '/admin/rooms';

function validateRange(range: { fromDate: string; toDate: string }) {
  const length = daysBetween(range.fromDate, range.toDate);
  if (length < 1 || length > adminRangeMaxNights) throw new ApiError(422, 'INVALID_STAY', 'Expected a range of 1 to 90 days.');
  return range;
}

function versioned(response: Response, data: { version: number }, status = 200): void {
  response.set('ETag', '"' + data.version + '"');
  reply(response, status, data);
}

export function mountCatalog(server: Express, catalog: Catalog, reservations: Reservations) {
  const itemId = (request: Request) => parse(uuid, request.params.id);
  const admin = (request: Request) => actor(request, 'ADMIN');

  server.get(api + '/property', async (_request, response) => {
    const { version: _version, ...data } = await property(catalog.pool);
    reply(response, 200, data);
  });
  server.get(api + '/rooms', async (request, response) => {
    const { items, total, page, pageSize, availabilityCheckedAt } = await catalog.listRooms(parse(roomSearch, request.query));
    const publicRooms = items.map(({ version: _version, active: _active, ...entry }) => entry);
    reply(response, 200, { rooms: publicRooms, ...(availabilityCheckedAt ? { availabilityCheckedAt } : {}) }, { total, page, pageSize });
  });
  server.get(api + '/rooms/:id', async (request, response) => {
    const { version: _version, active: _active, ...data } = await room(catalog.pool, itemId(request));
    reply(response, 200, data);
  });
  server.post(api + '/quotes', async (request, response) => {
    const customer = await actor(request, 'CUSTOMER');
    reply(response, 201, await catalog.quote(customer.id, parse(roomQuote, request.body)));
  });

  server.get(api + '/admin/property', async (request, response) => {
    await admin(request);
    versioned(response, await property(catalog.pool));
  });
  server.patch(api + '/admin/property', async (request, response) => {
    await admin(request);
    versioned(response, await catalog.editProperty(parse(updateProperty, request.body), ifMatch(request)));
  });
  server.get(rooms, async (request, response) => {
    await admin(request);
    const { items, total, page, pageSize } = await catalog.listRooms(parse(adminRoomSearch, request.query));
    reply(response, 200, items, { total, page, pageSize });
  });
  server.get(rooms + '/:id', async (request, response) => {
    await admin(request);
    versioned(response, await room(catalog.pool, itemId(request), true));
  });
  server.post(rooms, async (request, response) => {
    const user = await admin(request);
    const input = parse(createRoom, request.body);
    const key = idempotencyKey(request);
    const result = await transaction(catalog.pool, db => idempotent(db, {
      actorId: user.id, key, operation: 'admin.createRoom', correlationId: response.locals.correlationId,
    }, input, async () => ({ status: 201, data: await catalog.addRoom(db, input) })));
    sendIdempotent(response, result);
  });
  server.patch(rooms + '/:id', async (request, response) => {
    await admin(request);
    versioned(response, await catalog.editRoom(itemId(request), parse(updateRoom, request.body), ifMatch(request)));
  });
  server.post(rooms + '/:id/archive', async (request, response) => {
    const user = await admin(request);
    parse(emptyBody, request.body);
    const resource = itemId(request);
    const version = ifMatch(request);
    const key = idempotencyKey(request);
    const result = await transaction(catalog.pool, db => idempotent(db, {
      actorId: user.id, key, operation: 'admin.archiveRoom', resource, correlationId: response.locals.correlationId,
    }, { version }, async () => ({ status: 200, data: await catalog.archiveRoom(db, resource, version) })));
    sendIdempotent(response, result);
  });
  server.get(rooms + '/:id/prices', async (request, response) => {
    await admin(request);
    const range = validateRange(parse(dateRange, request.query));
    const result = await transaction(catalog.pool, async db => {
      await room(db, itemId(request), true, 'FOR SHARE');
      return catalog.prices(db, itemId(request), range.fromDate, range.toDate);
    });
    versioned(response, result);
  });
  server.put(rooms + '/:id/prices', async (request, response) => {
    await admin(request);
    const input = parse(updatePrices, request.body);
    validateRange(input);
    versioned(response, await catalog.changePrices(itemId(request), input.fromDate, input.toDate, ifMatch(request), input.amount));
  });
  server.delete(rooms + '/:id/prices', async (request, response) => {
    await admin(request);
    const range = validateRange(parse(dateRange, request.query));
    versioned(response, await catalog.changePrices(itemId(request), range.fromDate, range.toDate, ifMatch(request)));
  });
  server.get(rooms + '/:id/calendar', async (request, response) => {
    await admin(request);
    const range = validateRange(parse(dateRange, request.query));
    reply(response, 200, await catalog.calendar(itemId(request), range.fromDate, range.toDate));
  });

  server.get('/internal/v1/inventory/reservations/:id', async (request, response) => {
    await requireBooking(request, 'inventory', 'reservation:read');
    reply(response, 200, await reservations.read(itemId(request)));
  });
  server.get('/internal/v1/inventory/quotes/:id', async (request, response) => {
    await requireBooking(request, 'inventory', 'quote:read');
    const owner = parse(uuid, request.get('X-Booking-Actor'));
    reply(response, 200, await catalog.getQuote(itemId(request), owner));
  });
}

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const fixtureMarker = '00000000-0000-4000-8000-000000000003';
const fixturePrefix = 'QAS3-';
const api = '/api/v1';
const clockDay = milliseconds => new Date(milliseconds).toISOString().slice(0,10);

function query(compose, service, sql, ...args) {
  const worker = [
    "const pool = new (require('pg').Pool)({connectionString:process.env[process.argv[1].toUpperCase()+'_DATABASE_URL']});",
    "pool.query(process.argv[2],JSON.parse(process.argv[3])).then(x=>console.log(JSON.stringify(x.rows)))",
    "  .catch(error=>{console.error(error.code ?? error.message);process.exitCode=1;}).finally(()=>pool.end());",
  ].join('\n');
  return JSON.parse(compose(['exec','-T',service,'node','-e',worker,service,sql,JSON.stringify(args)]));
}

function fixtureRooms(compose, config) {
  query(compose,'inventory',[
    "WITH rooms_inserted AS (",
    "  INSERT INTO rooms(id,code,description,capacity,base_price)",
    "  SELECT gen_random_uuid(),$1||lpad(n::text,4,'0'),'QAS-3 fixture',2,500000",
    "  FROM generate_series(1,$2::int) n ON CONFLICT(code) DO NOTHING RETURNING id,code",
    "), slot AS (",
    "  SELECT gen_random_uuid() AS id,r.id AS room_id, (clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date",
    "    + 150 + (n - 1) * 2 + (right(r.code,4)::int % 2) AS check_in",
    "  FROM rooms_inserted r CROSS JOIN generate_series(1,$3::int) n",
    "), intents AS (",
    "  INSERT INTO reservation_intents(id,booking_id,quote_id,room_id,state,correlation_id)",
    "  SELECT id,gen_random_uuid(),gen_random_uuid(),room_id,'CONFIRMED',$4::uuid FROM slot RETURNING id",
    ") INSERT INTO reservations(id,room_id,check_in,check_out,state,held_at,expires_at,confirmed_at,updated_at)",
    "SELECT s.id,s.room_id,s.check_in,s.check_in+1,'CONFIRMED',clock_timestamp(),clock_timestamp(),",
    "  clock_timestamp(),clock_timestamp() FROM slot s JOIN intents i ON i.id=s.id",
  ].join('\n'),fixturePrefix,config.rooms,config.reservationsPerRoom,fixtureMarker);
  const [dataset] = query(compose,'inventory',[
    "SELECT (SELECT count(*)::int FROM rooms WHERE active AND code LIKE $1) AS rooms,",
    "  (SELECT count(*)::int FROM rooms WHERE active) AS \"totalActiveRooms\",",
    "  (SELECT count(*)::int FROM reservations) AS \"totalReservations\",",
    "  count(*)::int AS reservations,min(r.check_in)::text AS \"fromDate\"",
    "FROM reservations r JOIN reservation_intents i ON i.id=r.id",
    "JOIN rooms room ON room.id=r.room_id AND room.active",
    "WHERE i.correlation_id=$2 AND r.state='CONFIRMED' AND room.code LIKE $1",
  ].join('\n'),fixturePrefix+'%',fixtureMarker);
  assert.equal(dataset.rooms,config.rooms,'Fixture room count');
  assert.equal(dataset.reservations,config.rooms*config.reservationsPerRoom,'Fixture reservation count');
  assert.ok(dataset.fromDate,'Fixture window');
  return dataset;
}

function calendarFixture(compose, config, dataset) {
  const first = Date.parse(dataset.fromDate);
  const days = Array.from({length:config.calendarNights},(_,i)=>clockDay(first+i*86400000));
  const fromDate = days[0], toDate = clockDay(first+config.calendarNights*86400000);
  const rooms = query(compose,'inventory',[
    "SELECT id AS \"roomId\",code,capacity FROM rooms WHERE active ORDER BY code,id",
  ].join('\n'));
  assert.equal(rooms.length,dataset.totalActiveRooms);
  const reservations = query(compose,'inventory',[
    "SELECT r.room_id AS \"roomId\",r.check_in::text AS \"checkIn\",r.check_out::text AS \"checkOut\",r.state",
    "FROM reservations r JOIN rooms room ON room.id=r.room_id AND room.active",
    "WHERE r.stay && daterange($1::date,$2::date,'[)')",
    "  AND (r.state='CONFIRMED' OR (r.state='HELD' AND r.expires_at>clock_timestamp()))",
  ].join('\n'),fromDate,toDate);
  assert.ok(reservations.every(r=>r.state==='CONFIRMED'),'Calendar fixture should contain stable reservations');
  const schedules = new Map();
  for (const r of reservations) {
    const dates = schedules.get(r.roomId) ?? new Set();
    days.filter(day=>r.checkIn<=day && day<r.checkOut).forEach(day=>dates.add(day));
    schedules.set(r.roomId,dates);
  }
  const pages = [];
  for (let start=0;start<rooms.length;start+=config.calendarPageSize) {
    const params = new URLSearchParams({fromDate,toDate,page:String(pages.length+1),pageSize:String(config.calendarPageSize)});
    pages.push({
      path:api+'/availability-calendar?'+params,
      rooms:rooms.slice(start,start+config.calendarPageSize).map(room=>({
        ...room,statuses:days.map(day=>schedules.get(room.roomId)?.has(day)?'BOOKED':'AVAILABLE'),
      })),
    });
  }
  return {total:rooms.length,fromDate,toDate,days,pages};
}

function makeCustomers(compose, count) {
  // Prepare sessions inside the isolated stack before measuring Gateway.
  const worker = [
    "const {randomUUID}=require('node:crypto');",
    "const call=async(path,body)=>{",
    "  const res=await fetch('http://127.0.0.1:3000/api/v1/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});",
    "  if(res.status!==(path==='register'?201:200)) throw Error(path+' failed with HTTP '+res.status);",
    "  return (await res.json()).data;",
    "};",
    "async function prepare(){const customers=[]; for(let n=0;n<Number(process.argv[1]);n++){",
    "  const email='qas3-'+randomUUID()+'@example.test',password=randomUUID();",
    "  const user=await call('register',{email,password,displayName:'QAS-3 Customer'});",
    "  const session=await call('login',{email,password});",
    "  customers.push({customerId:user.id,email,token:session.accessToken});",
    "}console.log(JSON.stringify(customers));}",
    "prepare().catch(error=>{console.error(error.message);process.exitCode=1;});",
  ].join('\n');
  const customers = JSON.parse(compose(['exec','-T','identity','node','-e',worker,String(count)]));
  assert.equal(new Set(customers.map(user=>user.customerId)).size,count);
  return customers;
}

async function makeQuotes(compose, origin, customers) {
  const stays = query(compose,'inventory',[
    "WITH days AS (SELECT ((clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date+n)::date AS day",
    "  FROM generate_series(30,90) n), free AS (",
    "  SELECT DISTINCT ON (room.id) room.id AS \"roomId\",room.code,day",
    "  FROM rooms room CROSS JOIN days WHERE room.active AND room.code LIKE $1",
    "    AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.room_id=room.id",
    "      AND r.stay && daterange(day,day+1,'[)') AND r.state IN ('HELD','CONFIRMED'))",
    "  ORDER BY room.id,day",
    ") SELECT \"roomId\",code,day::text AS \"checkIn\",(day+1)::text AS \"checkOut\"",
    "  FROM free ORDER BY code LIMIT $2",
  ].join('\n'),fixturePrefix+'%',customers.length);
  assert.equal(stays.length,customers.length,'Distinct rooms for the booking flows');
  const baseTransferId = Date.now() * 1000;
  return Promise.all(customers.map(async (customer,index) => {
    const {roomId,code,checkIn,checkOut} = stays[index];
    const reply = await fetch(origin+api+'/quotes',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+customer.token},
      body:JSON.stringify({roomId,checkIn,checkOut,guestCount:1}),signal:AbortSignal.timeout(8000),
    });
    const body = await reply.json().catch(()=>({}));
    assert.equal(reply.status,201,'Quote setup ' + (body.error?.code ?? ''));
    return {...customer,roomId,roomCode:code,checkIn,checkOut,quoteId:body.data.quoteId,
      bookingKey:randomUUID(),paymentKey:randomUUID(),transferReference:randomUUID(),transferId:baseTransferId+index};
  }));
}

function sagaMeasurements(compose, bookings) {
  const ids = bookings.filter(row=>row.bookingId).map(row=>row.bookingId);
  if (!ids.length) return [];
  const payment = query(compose,'payment',[
    "SELECT i.booking_id AS \"bookingId\",a.receipt_id AS \"receiptId\",",
    "  (extract(epoch FROM pg_xact_commit_timestamp(a.xmin))*1000)::float8 AS \"receiptCommitMs\"",
    "FROM receipt_allocations a JOIN payment_attempt_intents i ON i.id=a.attempt_id",
    "WHERE i.booking_id=ANY($1::uuid[])",
  ].join('\n'),ids);
  const confirmed = query(compose,'booking',[
    "SELECT b.id AS \"bookingId\",b.receipt_id AS \"receiptId\",b.state,",
    "  (extract(epoch FROM pg_xact_commit_timestamp(b.xmin))*1000)::float8 AS \"bookingCommitMs\"",
    "FROM bookings b JOIN booking_sagas s ON s.booking_id=b.id",
    "WHERE b.id=ANY($1::uuid[]) AND b.state='CONFIRMED' AND EXISTS (",
    "  SELECT 1 FROM saga_steps step WHERE step.saga_id=s.id AND step.xmin=b.xmin",
    "    AND step.kind IN ('ReservationConfirmed.v1','INVENTORY_CONFIRM_RECONCILED'))",
  ].join('\n'),ids);
  const byBooking = new Map(payment.map(row=>[row.bookingId,row]));
  return confirmed.flatMap(row=>{
    const receipt = byBooking.get(row.bookingId);
    if (!receipt || receipt.receiptId !== row.receiptId || !Number.isFinite(receipt.receiptCommitMs) ||
      !Number.isFinite(row.bookingCommitMs) || row.bookingCommitMs < receipt.receiptCommitMs) return [];
    return [{
      bookingId:row.bookingId,receiptId:row.receiptId,
      receiptCommitMs:receipt.receiptCommitMs,bookingCommitMs:row.bookingCommitMs,
      sagaMs:Number((row.bookingCommitMs-receipt.receiptCommitMs).toFixed(3)),
    }];
  });
}

module.exports = { fixtureRooms, calendarFixture, makeCustomers, makeQuotes, sagaMeasurements };

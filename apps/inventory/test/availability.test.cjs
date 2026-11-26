const {test} = require('node:test');
const assert = require('node:assert/strict');
const {calendarDays,projectCalendar}=require('../dist/domain/availability.js');
const {calendarSearch}=require('../dist/modules/availability/availability.dto.js');
test('calendar treats checkout as exclusive and includes leap day',()=>{
 const days=calendarDays('2028-02-28','2028-03-02');
 assert.deepEqual(days,['2028-02-28','2028-02-29','2028-03-01']);
 const result=projectCalendar(days,[{checkIn:'2028-02-28',checkOut:'2028-03-01',state:'CONFIRMED',expiresAt:null}],new Date('2028-02-28T00:00:00Z'));
 assert.deepEqual(result.map(day=>day.status),['BOOKED','BOOKED','AVAILABLE']);
 assert.deepEqual(Object.keys(result[0]).sort(),['date','status']);
});
test('expired holds and released reservations do not occupy public calendar',()=>{
 const now=new Date('2026-11-20T10:00:00Z');const days=['2026-11-20'];
 const base={checkIn:'2026-11-20',checkOut:'2026-11-21',expiresAt:'2026-11-20T10:00:00Z'};
 assert.equal(projectCalendar(days,[{...base,state:'HELD'},{...base,state:'RELEASED',expiresAt:null}],now)[0].status,'AVAILABLE');
 assert.equal(projectCalendar(days,[{...base,state:'HELD',expiresAt:'2026-11-20T10:00:01Z'}],now)[0].status,'HELD');
 assert.equal(projectCalendar(days,[{...base,state:'HELD',expiresAt:'2026-11-20T10:00:01Z'},{...base,state:'CONFIRMED',expiresAt:null}],now)[0].status,'BOOKED');
});
test('public range and pagination are bounded, strict and calendar-date validated',()=>{
 const valid={fromDate:'2026-11-01',toDate:'2026-12-01'};
 assert.equal(calendarSearch.safeParse(valid).success,true);
 for(const input of [{...valid,toDate:'2026-11-01'},{...valid,toDate:'2026-12-14'},{...valid,pageSize:21},{...valid,ownerId:'private'},{...valid,fromDate:'2026-02-30'}])assert.equal(calendarSearch.safeParse(input).success,false);
 assert.throws(()=>calendarDays('2026-11-01','2027-01-01'),/42/);
});


test('admin links each occupied night to its booking while public availability omits IDs', () => {
  const { projectAdminCalendar } = require('../dist/domain/availability.js');
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
  const now = new Date('2026-11-27T00:00:00Z');
  const reservations = [
    { bookingId: 'confirmed', checkIn: days[0], checkOut: days[2], state: 'CONFIRMED', expiresAt: null },
    { bookingId: 'hold', checkIn: days[2], checkOut: days[3], state: 'HELD', expiresAt: '2026-11-27T00:05:00Z' },
    { bookingId: 'expired', checkIn: days[3], checkOut: '2026-12-05', state: 'HELD', expiresAt: now },
  ];
  const expected = ['BOOKED', 'BOOKED', 'HELD', 'AVAILABLE'];
  assert.deepEqual(projectAdminCalendar(days, reservations, now), days.map((date, i) => ({
    date, status: expected[i], bookingId: ['confirmed', 'confirmed', 'hold', null][i],
  })));
  assert.deepEqual(projectCalendar(days, reservations, now), days.map((date, i) => ({ date, status: expected[i] })));
});

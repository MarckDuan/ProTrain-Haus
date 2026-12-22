// Development-only store. No names, contact data, payments or real reservations.
export type DemoBooking={sessionId:string;status:'requested'|'confirmed'|'attended'|'cancelled'};
const key='protrain-phase1-demo-bookings-v1';
export function readDemoBookings():DemoBooking[]{try{const v:unknown=JSON.parse(sessionStorage.getItem(key)||'[]');if(!Array.isArray(v))return [];return v.filter((b):b is DemoBooking=>typeof b?.sessionId==='string'&&['requested','confirmed','attended','cancelled'].includes(b.status));}catch{return [];}}
export function writeDemoBooking(b:DemoBooking){const all=readDemoBookings().filter(x=>x.sessionId!==b.sessionId);all.push(b);try{sessionStorage.setItem(key,JSON.stringify(all));}catch{/* Storage may be unavailable in private browsers. */}}

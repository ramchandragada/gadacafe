import { portions } from './portions.mjs';
import menu from './menu.json' with { type: 'json' };

const statuses = ['New', 'Confirmed', 'Seated/Picked up', 'Cancelled'];
const catalog = new Map(menu.flatMap(category => category.items.map(item => [item.id, item])));
const hashSalt = '80f5dc8484d3384cdd3153a369e7a1ee';
const passwordDigest = '4e25571e6fbca4b894f33d03a8d2e6faf9fcfc92b721f0163d85fcc7acd869fa';
const textEncoder = new TextEncoder();
const hex = bytes => [...new Uint8Array(bytes)].map(n => n.toString(16).padStart(2, '0')).join('');
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const istNow = () => new Date(Date.now() + 19800000).toISOString().slice(0,16);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const json = (payload,status = 200,headers = {}) => Response.json(payload,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const numberFor = id => 'GC-' + String(id).padStart(4, '0');
const sessionCookie = (token, age) => 'gada_owner=' + token + '; Path=/api; Max-Age=' + age + '; HttpOnly; SameSite=Strict; Secure';
const digest = async value => hex(await crypto.subtle.digest('SHA-256',textEncoder.encode(value)));
const dayValid = date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().startsWith(date + 'T');

async function login(request, db, body) {
  const now = Date.now();
  const client = await digest(request.headers.get('CF-Connecting-IP') || 'local');
  const key = await db.prepare(`INSERT INTO gada_login_limits VALUES (?,1,?) ON CONFLICT(client) DO UPDATE SET
    count=CASE WHEN expires<=? THEN 1 ELSE count+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING count`).bind(client,now+600000,now,now).first();
  if (key.count > 10) fail(429,'Too many attempts. Try again in ten minutes.');
  if (typeof body.passcode !== 'string' || body.passcode.length > 160) fail(401,'Check the owner passcode and try again.');
  const source = await crypto.subtle.importKey('raw',textEncoder.encode(body.passcode),'PBKDF2',false,['deriveBits']);
  const computed = hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:textEncoder.encode(hashSalt),iterations:100000},source,256));
  if (computed !== passwordDigest) fail(401,'Check the owner passcode and try again.');
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([
    db.prepare('DELETE FROM gada_login_limits WHERE client=? OR expires<=?').bind(client,now),
    db.prepare('DELETE FROM gada_owner_sessions WHERE expires<=?').bind(now),
    db.prepare('INSERT INTO gada_owner_sessions VALUES (?, ?)').bind(await digest(token), now+8*3600000)
  ]);
  return json({ok:true},200,{'Set-Cookie':sessionCookie(token,28800)});
}
async function owner(request, db) {
  const token = (request.headers.get('Cookie')||'').match(/(?:^|;\s*)gada_owner=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) fail(401,'Sign in to CafeMitra.');
  const session = await digest(token);
  if (!await db.prepare('SELECT 1 FROM gada_owner_sessions WHERE token=? AND expires>?').bind(session,Date.now()).first()) fail(401,'Your session has ended. Sign in again.');
  return session;
}
function serialize(row) {
  return {id:row.id,number:numberFor(row.id),name:row.name,phone:row.phone,type:row.type,day:row.day,slot:row.slot,guests:row.guests,items:JSON.parse(row.items),note:row.note,value:row.value,status:row.status};
}
function selectedItems(raw) {
  if (!Array.isArray(raw) || raw.length > 150) fail(400,'Please check the selected items.');
  const keys = new Set();
  return raw.map(({id,variant,quantity}) => {
    const item = catalog.get(id);
    const prices = item?.price.split('/').map(Number) || [];
    if (!item || !Number.isInteger(variant) || !Number.isFinite(prices[variant]) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 || keys.has(id + ':' + variant)) fail(400,'Please check your items and quantities.');
    keys.add(id + ':' + variant);
    const label = portions(item)[variant].label;
    return {id,variant,name:label ? item.name+' · '+label : item.name,price:prices[variant],quantity};
  });
}
async function createBooking(db, body) {
  const {requestKey,name,phone,type,day,slot,guests,note=''} = body;
  if (!/^[a-f0-9-]{36}$/i.test(requestKey||'')) fail(400,'Please refresh the booking form and try again.');
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) fail(400,'Please enter a name of up to 80 characters.');
  if (typeof phone !== 'string' || !/^[6-9]\d{9}$/.test(phone)) fail(400,'Enter a 10-digit Indian mobile number starting with 6–9.');
  if (!['Dine-in','Takeaway'].includes(type) || !dayValid(day) || typeof slot !== 'string' || !/^([01]\d|2[0-3]):(00|30)$/.test(slot)) fail(400,'Please select a valid date and time slot.');
  if (type === 'Dine-in' && (!Number.isInteger(guests) || guests < 1 || guests > 999)) fail(400,'Enter a guest count between 1 and 999.');
  if (typeof note !== 'string' || note.trim().length > 600) fail(400,'Please keep the note within 600 characters.');
  const items = type === 'Takeaway' ? selectedItems(body.items||[]) : [];
  const values = [name.trim(),phone,type,day,slot,type==='Dine-in'?guests:0,JSON.stringify(items),note.trim(),items.reduce((sum,i)=>sum+i.price*i.quantity,0)];
  const lookup = () => db.prepare('SELECT * FROM gada_bookings WHERE request_key=?').bind(requestKey).first();
  const replay = row => {
    if (['name','phone','type','day','slot','guests','items','note','value'].some((key,i)=>row[key]!==values[i])) fail(409,'This request was already submitted with different details. Start a new booking.');
    return json({booking:serialize(row)});
  };
  const existing = await lookup();
  if (existing) return replay(existing);
  if (day+'T'+slot <= istNow()) fail(400,'That time has passed in Solapur. Please choose another slot.');
  const inserted = await db.prepare(`INSERT INTO gada_bookings(request_key,name,phone,type,day,slot,guests,items,note,value,created)
    VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING RETURNING *`).bind(requestKey,...values,Date.now()).first();
  return inserted ? json({booking:serialize(inserted)},201) : replay(await lookup());
}
export async function api(request,env) {
  try {
    const {pathname,searchParams,origin} = new URL(request.url);
    const method = request.method;
    if (method!=='GET' && request.headers.has('Origin') && request.headers.get('Origin')!==origin) fail(403,'Please submit this form from GADA Cafe.');
    const db=env.DB;
    let body={};
    if (method==='POST' || method==='PATCH') {
      if (!(request.headers.get('Content-Type')||'').startsWith('application/json')) fail(415,'Please use the booking form.');
      const raw=await request.text();
      if(raw.length>32768) fail(413,'Please shorten your request.');
      try { body=JSON.parse(raw) } catch { fail(400,'The request could not be read. Please retry.') }
      if(!body || typeof body!=='object' || Array.isArray(body)) fail(400,'Invalid request.');
    }
    if(pathname==='/api/bookings' && method==='POST') return await createBooking(db,body);
    if(pathname==='/api/login' && method==='POST') return await login(request,db,body);
    const session=await owner(request,db);
    if(pathname==='/api/logout' && method==='POST') {
      await db.prepare('DELETE FROM gada_owner_sessions WHERE token=?').bind(session).run();
      return json({ok:true},200,{'Set-Cookie':sessionCookie('',0)});
    }
    if(pathname==='/api/bookings' && method==='GET') {
      const day=searchParams.get('date')||istNow().slice(0,10);
      if(!dayValid(day)) fail(400,'Choose a valid day.');
      const {results}=await db.prepare('SELECT * FROM gada_bookings WHERE day=? ORDER BY id DESC').bind(day).all();
      return json({day,now:istNow(),bookings:results.map(serialize)});
    }
    const match=pathname.match(/^\/api\/bookings\/(\d+)$/);
    if(match && (method==='PATCH'||method==='DELETE')) {
      let result;
      if(method==='PATCH') {
        if(!statuses.includes(body.status)) fail(400,'Choose a valid status.');
        result=await db.prepare('UPDATE gada_bookings SET status=? WHERE id=?').bind(body.status,Number(match[1])).run();
      } else result=await db.prepare('DELETE FROM gada_bookings WHERE id=?').bind(Number(match[1])).run();
      if(!result.meta.changes) fail(404,'This booking no longer exists.');
      return json({ok:true});
    }
    fail(404,'This page could not be found.');
  } catch (error) { return json({error:error.status ? error.message : 'The cafe could not save or load this request. Please try again.'},error.status||503) }
}

const catalogOptions = () => menu.map(category=>'<optgroup label="'+escape(category.name)+'">'+category.items.map(item=>portions(item).map(({price,label},variant)=>'<option value="'+escape(item.id)+'~'+variant+'" data-name="'+escape(label ? item.name+' · '+label : item.name)+'" data-price="'+escape(price)+'">'+escape(label ? item.name+' · '+label : item.name)+' · ₹'+escape(price)+'</option>').join('')).join('')+'</optgroup>').join('');
export function bookPage() {
return `<section class="gada-book"><header class="booking-head"><h1>Book a table</h1><p>Save a seat for chai or plan a pickup on Akkalkot Road.</p></header>
<div id="booking-form-panel" class="booking-panel">
<form id="gada-book-form"><fieldset class="booking-type"><legend>Your visit</legend><label><input type="radio" name="type" value="Dine-in" checked> Dine-in booking</label><label><input type="radio" name="type" value="Takeaway"> Takeaway pre-order</label></fieldset>
<div class="booking-grid"><label>Name<input name="name" required maxlength="80" autocomplete="name" placeholder="Guest name"></label><label>Mobile number<input name="phone" type="tel" inputmode="numeric" required pattern="[6-9][0-9]{9}" maxlength="10" title="10 digits, starting with 6–9" placeholder="10-digit Indian mobile" autocomplete="tel-national"></label>
<label>Date<input type="date" required name="day"></label><label>Time in Solapur (IST)<select required name="slot" aria-describedby="slot-hint"></select><small id="slot-hint" role="status"></small></label><label id="dine-in-guests">Number of guests<input name="guests" type="number" inputmode="numeric" min="1" max="999" value="2" required></label></div>
<fieldset hidden id="takeaway-items"><legend>Pickup items (optional)</legend><div class="booking-item-picker"><label>Menu item<select id="pick-item"><option value="">Choose from the menu</option></select><template id="pickup-options">${catalogOptions()}</template></label><label>Quantity<input id="pick-qty" type="number" min="1" max="99" value="1"></label><button type="button" id="add-item" class="booking-light">Add item</button></div><ul id="picked-items"></ul><p id="estimate" aria-live="polite"></p></fieldset>
<label>Note (optional)<textarea name="note" rows="3" maxlength="600" placeholder="Anything we should know?"></textarea></label><p id="book-feedback" class="booking-feedback" role="status"></p><button class="booking-primary" type="submit">Request a table</button></form></div>
<section id="booking-success" class="booking-panel" hidden aria-live="polite"></section></section><script src="/booking.js?v=future-slots" defer></script>`;
}
export function ownerPage() {
return `<section class="gada-book gada-owner"><header class="booking-head"><h1>CafeMitra</h1><p>Table bookings and takeaway orders, on Solapur time.</p></header><section class="booking-panel" id="owner-login"><form id="owner-form"><label>Owner passcode<input type="password" autocomplete="current-password" required maxlength="160" name="passcode"></label><button type="submit" class="booking-primary">Sign in</button></form></section>
<section id="owner-dashboard" hidden><div class="owner-toolbar"><label>Booking date (IST)<input type="date" id="owner-day"></label><button class="booking-light" type="button" id="owner-sound">Enable sound</button><button class="booking-light" type="button" id="owner-out">Sign out</button></div><div class="owner-stats" id="owner-stats"></div><div id="owner-list"></div></section><p id="owner-feedback" class="booking-feedback" role="status"></p></section><script src="/owner.js" defer></script>`;
}

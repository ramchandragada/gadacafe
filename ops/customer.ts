import type { Catalog } from './catalog';
const escape=(input:unknown)=>String(input??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const rupees=(amount:number)=>'₹'+amount.toLocaleString('en-IN',{minimumFractionDigits:Number.isInteger(amount)?0:2,maximumFractionDigits:2});
export function orderMenuMarkup(catalog:Catalog,filter=''){
 const groups=catalog.categories.filter(c=>c.visible).map(c=>({...c,items:c.items.filter(i=>i.active&&(!filter||[c.name,i.name,i.description,...i.tags].join(' ').toLowerCase().includes(filter)))})).filter(c=>c.items.length);
 const tabs=groups.map(c=>`<a href="#co-cat-${encodeURIComponent(c.id)}">${escape(c.name)}</a>`).join('');
 const list=groups.map(c=>`<section id="co-cat-${escape(c.id)}"><h2>${escape(c.name)}</h2>${c.items.map(i=>`<article class="co-dish"><div><small class="co-diet ${i.tags.includes('check-egg') && i.diet==='Veg'?'':i.diet==='Egg'?'egg':i.diet==='Non-veg'?'meat':'veg'}">${i.tags.includes('check-egg') && i.diet==='Veg' ? 'Ask about egg' : escape(i.diet)}</small><h3>${escape(i.name)}</h3>${i.description?`<p>${escape(i.description)}</p>`:''}<strong>${rupees(i.variants.length?Math.min(...i.variants.map(v=>v.price)):i.basePrice)}${i.variants.length>1?' onwards':''}</strong></div><div class="co-product"><img width="120" height="110" loading="lazy" decoding="async" src="${escape(i.image || c.image)}" alt=""><div class="co-product-actions" data-id="${escape(i.id)}"><button type="button" class="co-secondary" data-add="${escape(i.id)}" ${!i.availableNow?'disabled':''} aria-label="${i.availableNow?'Add':'Unavailable:'} ${escape(i.name)}">${i.availableNow?'Add':'Not available right now'}</button></div></div></article>`).join('')}</section>`).join('')||'<p>No dishes match your search.</p>';
 return {tabs,list};
}
export function storeNotice(catalog:Catalog,delivery=true,now=Date.now()){
 const s=catalog.settings;
 if(!s.onlineOrderingEnabled||!s.acceptingOrders)return 'Online orders are paused. You can still browse the menu or call the cafe.';
 if(!delivery||!s.deliveryHours?.length)return '';
 const ist=new Date(now+330*60000),day=ist.getUTCDay(),time=ist.toISOString().slice(11,16),today=s.deliveryHours[day],previous=s.deliveryHours[(day+6)%7];
 if(previous.enabled&&previous.close<previous.open&&time<previous.close)return '';
 if(today.enabled&&time>=today.open&&(today.close<today.open||time<today.close))return '';
 return 'Delivery is closed at this hour. Takeaway may still be available.';
}
const field = (label: string, name: string, attributes = '') =>
  `<label>${label}<input name="${name}" ${attributes}></label>`;
const numberField = (label: string, name: string, min: number, max: number) =>
  field(label, name, `type="number" inputmode="decimal" step="any" min="${min}" max="${max}" required`);
const heading = (kicker: string, title: string) =>
  `<header class="co-heading"><p>${kicker}</p><h1>${title}</h1></header>`;
function order(catalog?:Catalog){
 const menu=catalog?orderMenuMarkup(catalog):{tabs:'',list:'Loading the menu…'};
 const notice=catalog?storeNotice(catalog):'';
 return `${heading('From the GADA kitchen', 'Order online')}
<p class="co-fine">Food images are illustrative.</p><div id="co-status" role="status" ${notice?'':'hidden'}>${escape(notice)}</div>
<div class="co-layout"><section><label class="co-search">Find a dish<input type="search" id="co-search" placeholder="Search chai, bun maska, pulao…" autocomplete="off"></label>
<nav id="co-cats" aria-label="Menu categories">${menu.tabs}</nav><div id="co-items" aria-live="polite" data-revision="${catalog?.revision??0}">${menu.list}</div></section>
<aside class="co-aside"><h2>Your order</h2><div id="co-mini"></div></aside></div>
<button id="co-stick" class="co-stick" hidden></button>
<dialog id="co-sheet" aria-labelledby="co-sheet-title"><div id="co-sheet-body"></div><button type="button" class="co-close" aria-label="Close dialog">×</button></dialog>`;
}
const checkout = `${heading('Your order', 'Checkout')}
<div id="co-status" role="status"></div><div id="co-empty"></div>
<form id="co-checkout" hidden><div class="co-layout"><div>
<section class="co-panel"><h2>How would you like your order?</h2><fieldset><legend>Order type</legend><div class="co-choices"><label><input name="channel" type="radio" value="delivery" checked> Delivery</label><label><input name="channel" type="radio" value="takeaway"> Takeaway</label></div></fieldset></section>
<section class="co-panel"><h2>Your details</h2><div class="co-fields">${field('Name', 'name', 'autocomplete="name" required maxlength="80"')}${field('Mobile number', 'phone', 'type="tel" autocomplete="tel-national" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" required title="Enter a 10-digit Indian mobile number starting with 6–9"')}</div></section>
<section class="co-panel" id="co-delivery"><h2>Delivery address</h2><div class="co-fields">${field('House / flat', 'house', 'autocomplete="address-line1" required maxlength="120"')}${field('Building / street', 'building', 'autocomplete="address-line2" required maxlength="120"')}${field('Area', 'area', 'required maxlength="120"')}${field('Landmark (optional)', 'landmark', 'maxlength="120"')}${field('Pincode', 'pincode', 'autocomplete="postal-code" inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" required')}</div>
<h3>Delivery pin</h3><p>Choose your delivery location to check the distance and fee.</p><button type="button" id="co-locate" class="co-secondary">Use my current location</button><button type="button" id="co-map-open" class="co-secondary">Choose on OpenStreetMap</button><div id="co-map-panel" hidden><p>Tap the map to place your pin. Zoom in to refine it.</p><div id="co-map" aria-label="Delivery pin map"></div><button type="button" id="co-map-in" aria-label="Zoom in">+</button> <button type="button" id="co-map-out" aria-label="Zoom out">−</button> <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></div><p id="co-geo-status" role="status"></p><div class="co-fields">${numberField('Latitude', 'lat', -90, 90)}${numberField('Longitude', 'lng', -180, 180)}</div>
</section><section class="co-panel"><h2>When and how to pay</h2><div class="co-fields"><label>Schedule<select name="schedule"><option value="">As soon as possible</option></select></label><label>Payment<select name="payment"><option value="cash">Cash on delivery</option><option value="upi">UPI on delivery</option></select></label></div>
<label>Order note (optional)<textarea name="note" rows="2" maxlength="300"></textarea></label><label class="co-check"><input name="offers" type="checkbox"> I’d like to receive WhatsApp offers from GADA Cafe.</label>
<label class="co-hp" aria-hidden="true">Leave blank<input name="website" autocomplete="off" tabindex="-1"></label></section></div>
<aside class="co-aside"><h2>Bill summary</h2><div id="co-check-lines"></div><a href="/order">Edit cart</a><div id="co-quote" aria-live="polite"></div><p id="co-error" role="alert"></p><button type="submit" id="co-submit" class="co-primary" disabled>Place order</button><p class="co-fine">We use your name, phone and address to fulfil your order and contact you about it. <a href="/privacy">Privacy policy</a></p></aside></div></form>`;
export function customerPage(path: string,catalog?:Catalog): string | null {
  let content: string;
  if (path === '/order') content = order(catalog);
  else if (path === '/checkout') content = checkout;
  else if (/^\/track\/[\w-]+$/.test(path)) content = heading('From our kitchen', 'Track your order') + '<div id="co-track" aria-live="polite">Loading your order…</div>';
  else if (/^\/order\/[\w-]+\/receipt$/.test(path)) content = heading('GADA Cafe · Solapur', 'Your receipt') + '<div id="co-receipt" aria-live="polite">Loading receipt…</div>';
  else return null;
  return `<link rel="stylesheet" href="/customer.css?v=photo1"><div id="co" class="wrap">${content}</div><script type="module" src="/ops-customer.js?v=photo1"></script>`;
}

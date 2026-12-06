const field = (label: string, name: string, attributes = '') =>
  `<label>${label}<input name="${name}" ${attributes}></label>`;
const numberField = (label: string, name: string, min: number, max: number) =>
  field(label, name, `type="number" inputmode="decimal" step="any" min="${min}" max="${max}" required`);
const heading = (kicker: string, title: string) =>
  `<header class="co-heading"><p>${kicker}</p><h1>${title}</h1></header>`;
const order = `${heading('From the GADA kitchen', 'Order online')}
<div id="co-status" role="status">Checking the kitchen…</div>
<div class="co-layout"><section><label class="co-search">Find a dish<input type="search" id="co-search" placeholder="Search chai, bun maska, pulao…" autocomplete="off"></label>
<nav id="co-cats" aria-label="Menu categories"></nav><div id="co-items" aria-live="polite">Loading the menu…</div></section>
<aside class="co-aside"><h2>Your order</h2><div id="co-mini"></div></aside></div>
<button id="co-stick" class="co-stick" hidden></button>
<dialog id="co-sheet" aria-labelledby="co-sheet-title"><div id="co-sheet-body"></div><button type="button" class="co-close" aria-label="Close dialog">×</button></dialog>`;
const checkout = `${heading('Your order', 'Checkout')}
<div id="co-status" role="status"></div><div id="co-empty"></div>
<form id="co-checkout" hidden><div class="co-layout"><div>
<section class="co-panel"><h2>How would you like your order?</h2><fieldset><legend>Order type</legend><div class="co-choices"><label><input name="channel" type="radio" value="delivery" checked> Delivery</label><label><input name="channel" type="radio" value="takeaway"> Takeaway</label></div></fieldset></section>
<section class="co-panel"><h2>Your details</h2><div class="co-fields">${field('Name', 'name', 'autocomplete="name" required maxlength="80"')}${field('Mobile number', 'phone', 'type="tel" autocomplete="tel-national" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" required title="Enter a 10-digit Indian mobile number starting with 6–9"')}</div></section>
<section class="co-panel" id="co-delivery"><h2>Delivery address</h2><div class="co-fields">${field('House / flat', 'house', 'autocomplete="address-line1" required maxlength="120"')}${field('Building / street', 'building', 'autocomplete="address-line2" required maxlength="120"')}${field('Area', 'area', 'required maxlength="120"')}${field('Landmark (optional)', 'landmark', 'maxlength="120"')}${field('Pincode', 'pincode', 'autocomplete="postal-code" inputmode="numeric" pattern="[1-9][0-9]{5}" maxlength="6" required')}</div>
<h3>Delivery pin</h3><p>Use your device location or enter the coordinates of your delivery address to check the distance and fee.</p><button type="button" id="co-locate" class="co-secondary">Use my current location</button><p id="co-geo-status" role="status"></p><div class="co-fields">${numberField('Latitude', 'lat', -90, 90)}${numberField('Longitude', 'lng', -180, 180)}</div>
</section><section class="co-panel"><h2>When and how to pay</h2><div class="co-fields"><label>Schedule<select name="schedule"><option value="">As soon as possible</option></select></label><label>Payment<select name="payment"><option value="cash">Cash on delivery</option><option value="upi">UPI on delivery</option></select></label></div>
<label>Order note (optional)<textarea name="note" rows="2" maxlength="300"></textarea></label><label class="co-check"><input name="offers" type="checkbox"> I’d like to receive WhatsApp offers from GADA Cafe.</label>
<label class="co-hp" aria-hidden="true">Leave blank<input name="website" autocomplete="off" tabindex="-1"></label></section></div>
<aside class="co-aside"><h2>Bill summary</h2><div id="co-check-lines"></div><a href="/order">Edit cart</a><div id="co-quote" aria-live="polite"></div><p id="co-error" role="alert"></p><button type="submit" id="co-submit" class="co-primary" disabled>Place order</button><p class="co-fine">We use your name, phone and address to fulfil your order and contact you about it. <a href="/privacy">Privacy policy</a></p></aside></div></form>`;
export function customerPage(path: string): string | null {
  let content: string;
  if (path === '/order') content = order;
  else if (path === '/checkout') content = checkout;
  else if (/^\/track\/[\w-]+$/.test(path)) content = heading('From our kitchen', 'Track your order') + '<div id="co-track" aria-live="polite">Loading your order…</div>';
  else if (/^\/order\/[\w-]+\/receipt$/.test(path)) content = heading('GADA Cafe · Solapur', 'Your receipt') + '<div id="co-receipt" aria-live="polite">Loading receipt…</div>';
  else return null;
  return `<link rel="stylesheet" href="/customer.css"><div id="co" class="wrap">${content}</div><script type="module" src="/ops-customer.js"></script>`;
}

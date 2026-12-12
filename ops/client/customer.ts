import { bindDeliveryMap } from './delivery-map';
type Channel = 'delivery' | 'takeaway';
import { orderMenuMarkup,storeNotice } from '../customer';
import type { Catalog, CatalogItem as Item, Settings } from '../catalog';
interface Line {itemId:string; variantId?:string; modifierIds:string[]; quantity:number; note:string}
interface PricedLine {name:string;variant?:string;modifiers?:string[];quantity:number;unitPrice:number;lineTotal:number;note?:string}
interface Bill {items:PricedLine[];hash:string;subtotal:number;packaging:number;deliveryFee:number;discount:number;taxable:number;cgst:number;sgst:number;roundOff:number;total:number;distanceKm?:number;etaMinutes:number;taxMode:string}
interface Ticket extends Bill {number:string;token:string;channel:Channel;createdAt:string;scheduledAt?:string;status:string;paymentMode:string;paymentStatus:string;invoiceNumber?:string;upiUrl?:string;timeline:Array<{status:string;at:string}>;riderName?:string;riderPhone?:string;cancellationReason?:string;feedback?:{rating:number;comment:string}|null}
const $ = <T extends HTMLElement = HTMLElement>(selector:string, root:ParentNode=document):T => {
  const el=root.querySelector<T>(selector);
  if(!el) throw new Error('Missing interface element');
  return el;
};
const esc=(input:unknown)=>String(input??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const money=(n:number)=> '₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2});
const fmt=(value:string)=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(value))+' IST';
const api='/ops/api';
const STORE='gada.customer.cart.v1';
const RESUME='gada.customer.attempt.v1';
function readStore(key:string){try{return localStorage.getItem(key)}catch{return null}}
function writeStore(key:string,value:string|null){try{if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value)}catch{/* In-memory cart stays usable. */}}
function readCart():Line[]{
  try{
    const saved:unknown=JSON.parse(readStore(STORE)||'[]');
    if(!Array.isArray(saved))return [];
    return saved.filter((v):v is Line=>!!v && typeof v.itemId==='string' && (!v.variantId||typeof v.variantId==='string') && Array.isArray(v.modifierIds)&&v.modifierIds.every((id:unknown)=>typeof id==='string')&&Number.isInteger(v.quantity)&&v.quantity>0&&v.quantity<=99&&typeof v.note==='string').slice(0,100);
  }catch{return []}
}
let cart=readCart();
let catalog:Catalog;
let settings:Settings;
let items=new Map<string,Item>();
let attempt=readStore(RESUME)||'';
let currentQuote:Bill|null=null;
let placing=false;
let quoteVersion=0;
let quoteTimer:ReturnType<typeof setTimeout>;
async function fetchJson<T>(url:string, data?:unknown):Promise<T>{
 const response=await fetch(url,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});
 let result;
 try{result=await response.json()}catch{throw new Error('The cafe could not respond. Please try again.')}
 if(!response.ok)throw Object.assign(new Error(result.error||'We could not complete that request.'),{quote:result.quote,status:response.status});
 return result as T;
}
const message=(error:unknown)=>error instanceof Error?error.message:'Could not reach the cafe. Please try again.';
async function loadCatalog(){
 const next=await fetchJson<Catalog>(api+'/catalog');
 catalog=next;settings=next.settings;
 items=new Map(next.categories.filter(c=>c.visible!==false).flatMap(c=>c.items.filter(i=>i.active!==false).map(i=>[i.id,i] as const)));
}
function nowIST(){return new Date(Date.now()+330*60000).toISOString()}
function paused(){return !catalog.settings.onlineOrderingEnabled||catalog.settings.acceptingOrders===false}
function banner(delivery=true){
 const out=storeNotice(catalog,delivery);
 $('#co-status').textContent=out;
 $('#co-status').hidden=!out;
}
function unit(l:Line):number{
 const i=items.get(l.itemId);
 if(!i)return 0;
 return (i.variants.find(v=>v.id===l.variantId)?.price??i.basePrice)+i.modifierGroups.flatMap(g=>g.modifiers).filter(m=>l.modifierIds.includes(m.id)).reduce((sum,m)=>sum+m.price,0);
}
function lineText(l:Line){
 const i=items.get(l.itemId);
 return {name:i?.name||'Removed menu item',options:[i?.variants.find(v=>v.id===l.variantId)?.label,...(i?.modifierGroups.flatMap(g=>g.modifiers).filter(m=>l.modifierIds.includes(m.id)).map(m=>m.label)||[])].filter(Boolean).join(' · ')};
}
function totals(){return {count:cart.reduce((v,l)=>v+l.quantity,0),subtotal:cart.reduce((v,l)=>v+unit(l)*l.quantity,0)}}
function persist(){
 writeStore(STORE,JSON.stringify(cart));
 if(document.querySelector('#co-mini'))renderSummary();
}
function simpleLines(){
 return cart.map(l=>{const x=lineText(l);return `<div class="co-line"><div><b>${l.quantity} × ${esc(x.name)}</b><small>${esc(x.options)}</small>${l.note?`<small>${esc(l.note)}</small>`:''}</div><span>${money(l.quantity*unit(l))}</span></div>`}).join('');
}
function updateProductControls(){
 for(const panel of document.querySelectorAll<HTMLElement>('.co-product-actions')){
  const id=panel.dataset.id!, item=items.get(id);
  if(!item)continue;
  const quantity=cart.filter(line=>line.itemId===id).reduce((n,line)=>n+line.quantity,0);
  const state=quantity+'-'+item.availableNow;
  if(panel.dataset.state===state)continue;
  panel.dataset.state=state;
  const name=esc(item.name), key=esc(id);
  panel.innerHTML=quantity?`<div class="co-product-step"><button type="button" data-product-minus="${key}" aria-label="Decrease ${name}">−</button><strong>${quantity}</strong><button type="button" data-product-plus="${key}" aria-label="Increase ${name}" ${item.availableNow?'':'disabled'}>+</button></div>${item.variants.length||item.modifierGroups.length?`<button type="button" class="co-customize" data-add="${key}" ${item.availableNow?'':'disabled'}>Customize</button>`:''}`:`<button type="button" class="co-secondary" data-add="${key}" aria-label="Add ${name}" ${item.availableNow?'':'disabled'}>${item.availableNow?'Add':'Sold out'}</button>`;
 }
}
function renderSummary(){
 updateProductControls();
 const {count,subtotal}=totals();
 $('#co-mini').innerHTML=count?`${simpleLines()}<div class="co-line"><strong>Item total</strong><strong>${money(subtotal)}</strong></div><button type="button" class="co-primary" data-cart>View cart</button>`:'<p>Choose a dish to start your order.</p>';
 const sticky=$<HTMLButtonElement>('#co-stick');
 sticky.hidden=!count;sticky.textContent=`View cart · ${count} ${count===1?'item':'items'} · ${money(subtotal)}`;
}
function categoryMenu(){
 const filter=$<HTMLInputElement>('#co-search').value.trim().toLowerCase();
 const {tabs,list}=orderMenuMarkup(catalog,filter);
 $('#co-cats').innerHTML=tabs;$('#co-items').innerHTML=list;updateProductControls();
}
const dialog=()=> $<HTMLDialogElement>('#co-sheet');
function showSheet(content:string){$('#co-sheet-body').innerHTML=content;if(!dialog().open)dialog().showModal()}
function configureItem(item:Item){
 if(!item.availableNow)return;
 showSheet(`<form id="co-custom"><h2 id="co-sheet-title">${esc(item.name)}</h2><p>${esc(item.description)}</p>${item.variants.length?`<fieldset><legend>Choose a variant</legend>${item.variants.map((v,n)=>`<label class="co-opt"><input type="radio" name="variant" value="${esc(v.id)}" ${n===0?'checked':''}> ${esc(v.label)} <span>${money(v.price)}</span></label>`).join('')}</fieldset>`:''}${item.modifierGroups.map((g,n)=>`<fieldset><legend>${esc(g.name)}</legend><small>Choose ${g.min===g.max?g.min:g.min+' to '+g.max}</small>${g.modifiers.map((m,j)=>`<label class="co-opt"><input type="${g.max===1?'radio':'checkbox'}" name="g${n}" value="${esc(m.id)}" ${j<g.min?'checked':''}> ${esc(m.label)} <span>${m.price?'+'+money(m.price):''}</span></label>`).join('')}${g.max===1&&!g.min?`<label class="co-opt"><input type="radio" name="g${n}" checked value=""> No extra</label>`:''}</fieldset>`).join('')}<label>Quantity<input name="qty" type="number" min="1" max="99" value="1" required></label><label>Item note (optional)<input name="note" maxlength="200" placeholder="e.g. less spicy"></label><p role="alert" id="co-form-error"></p><button class="co-primary" type="submit">Add to cart</button></form>`);
 const form=$<HTMLFormElement>('#co-custom');
 form.onsubmit=e=>{
  e.preventDefault();
  const i=items.get(item.id);
  if(!i?.availableNow){$('#co-form-error').textContent='This item has just sold out.';return}
  const data=new FormData(form), ids:string[]=[];
  for(const [n,g] of item.modifierGroups.entries()){
   const selected=data.getAll('g'+n).map(String).filter(Boolean);
   if(selected.length<g.min||selected.length>g.max){$('#co-form-error').textContent=`Choose ${g.min} to ${g.max} for ${g.name}.`;return}ids.push(...selected);
  }
  const line={itemId:item.id,quantity:Number(data.get('qty')),variantId:String(data.get('variant')||'')||undefined,modifierIds:ids.sort(),note:String(data.get('note')||'').trim()};
  const same=cart.find(l=>l.itemId===line.itemId&&l.variantId===line.variantId&&l.note===line.note&&l.modifierIds.join()===line.modifierIds.join());
  if(same&&same.quantity+line.quantity>99){$('#co-form-error').textContent='Maximum 99 of this selection.';return}
  if(same)same.quantity+=line.quantity;else cart.push(line);
  persist();dialog().close();
 };
}
function showCart(){
 const cartContent=cart.map((line,n)=>{const x=lineText(line);return `<div class="co-cart-row"><h3>${esc(x.name)}</h3><small>${esc(x.options)}</small><div class="co-qty"><button type="button" data-step="-1" data-row="${n}" aria-label="Decrease quantity">−</button><b>${line.quantity}</b><button type="button" data-step="1" data-row="${n}" aria-label="Increase quantity">+</button><button type="button" data-remove="${n}">Remove</button><strong>${money(unit(line)*line.quantity)}</strong></div><label>Item note<input data-note="${n}" value="${esc(line.note)}" maxlength="200"></label></div>`}).join('');
 showSheet(`<h2 id="co-sheet-title">Your cart</h2>${cartContent||'<p>Your cart is empty.</p>'}${cart.length?`<div class="co-line"><b>Item total</b><b>${money(totals().subtotal)}</b></div>${paused()?'<p>Online orders are paused.</p>':'<a class="co-primary" href="/checkout">Continue to checkout</a>'}`:''}`);
}
async function initMenu(){
 const ready=loadCatalog();
 $('#co-search').addEventListener('input',()=>{if(catalog)categoryMenu()});
 $('#co').addEventListener('click',async e=>{
  const target=(e.target as Element).closest<HTMLElement>('button');if(!target)return;
  try{await ready}catch{return}
  if(target.matches('.co-close'))dialog().close();
  else if(target.hasAttribute('data-add')){const i=items.get(target.dataset.add!);if(i)configureItem(i)}
  else if(target.hasAttribute('data-product-plus')||target.hasAttribute('data-product-minus')){
   const plus=target.hasAttribute('data-product-plus');
   const id=(plus?target.dataset.productPlus:target.dataset.productMinus)!;
   const matches=cart.filter(line=>line.itemId===id);
   if(matches.length!==1){showCart();return}
   const line=matches[0];
   if(plus&&(!items.get(id)?.availableNow||line.quantity>=99)){showCart();return}
   line.quantity+=plus?1:-1;
   if(!line.quantity)cart.splice(cart.indexOf(line),1);
   persist();
  }
  else if(target.matches('#co-stick,[data-cart]'))showCart();
  else if(target.hasAttribute('data-remove')){cart.splice(Number(target.dataset.remove),1);persist();showCart()}
  else if(target.hasAttribute('data-step')){const i=Number(target.dataset.row);cart[i].quantity=Math.min(99,cart[i].quantity+Number(target.dataset.step));if(cart[i].quantity<1)cart.splice(i,1);persist();showCart()}
 });
 $('#co').addEventListener('input',e=>{const el=e.target as HTMLInputElement;if(el.matches('[data-note]')){cart[Number(el.dataset.note)].note=el.value;persist()}});
 await ready;banner();
 if(Number($('#co-items').dataset.revision)!==catalog.revision||$<HTMLInputElement>('#co-search').value)categoryMenu();
 renderSummary();
 let previous=JSON.stringify(catalog),refreshing=false;
 setInterval(async()=>{if(refreshing||document.hidden)return;refreshing=true;try{await loadCatalog();const key=JSON.stringify(catalog);if(key!==previous){previous=key;banner();categoryMenu();renderSummary()}}catch{/* Keep last menu; checkout rechecks availability. */}finally{refreshing=false}},4500);
}
function billLines(b:Bill){
 const pairs:Array<[string,number]>=[['Item total',b.subtotal],['Packaging',b.packaging],['Delivery fee',b.deliveryFee]];
 if(b.discount)pairs.push(['Discount',-b.discount]);
 if(b.taxMode==='A')pairs.push(['Taxable value',b.taxable],['CGST (2.5%)',b.cgst],['SGST (2.5%)',b.sgst]);
 pairs.push(['Round-off',b.roundOff]);
 return `<dl class="co-bill">${pairs.map(([k,v])=>`<div><dt>${k}</dt><dd>${money(v)}</dd></div>`).join('')}<div><dt>Grand total</dt><dd>${money(b.total)}</dd></div></dl>${b.taxMode==='B'?'<p>Composition taxable person, not eligible to collect tax on supplies.</p>':''}`;
}
function pricedLines(lines:PricedLine[],rate=false){
 return lines.map(l=>`<div class="co-line"><div><b>${l.quantity} × ${esc(l.name)}</b><small>${[l.variant,...(l.modifiers||[])].filter(Boolean).map(esc).join(' · ')}</small>${l.note?`<small>${esc(l.note)}</small>`:''}${rate?`<small>${money(l.unitPrice)} each</small>`:''}</div><span>${money(l.lineTotal)}</span></div>`).join('');
}
function checkoutData(){
 const form=$<HTMLFormElement>('#co-checkout'),d=new FormData(form);
 const text=(k:string)=>String(d.get(k)||'').trim();
 return {channel:text('channel') as Channel,items:cart,name:text('name'),phone:text('phone'),address:{house:text('house'),building:text('building'),area:text('area'),landmark:text('landmark'),pincode:text('pincode'),lat:text('lat')===''?null:Number(text('lat')),lng:text('lng')===''?null:Number(text('lng'))},paymentMode:text('payment'),scheduledAt:text('schedule')||undefined,notes:text('note'),offersConsent:d.has('offers'),website:text('website')};
}
function refreshOptions(){
 const data=checkoutData(),delivery=data.channel==='delivery';
 const section=$('#co-delivery');section.hidden=!delivery;
 section.querySelectorAll<HTMLInputElement|HTMLButtonElement>('input,button').forEach(el=>{el.disabled=!delivery});
 const opts=$<HTMLSelectElement>('[name=payment]').options;
 opts[0].text=delivery?'Cash on delivery':'Cash at pickup';opts[1].text=delivery?'UPI on delivery':'UPI at pickup';
 banner(delivery);
}
function showQuote(b:Bill){
 currentQuote=b;
 $('#co-check-lines').innerHTML=pricedLines(b.items);
 $('#co-quote').innerHTML=`${billLines(b)}<p>Estimated time: ${esc(b.etaMinutes)} min${b.distanceKm!=null?' · '+Number(b.distanceKm).toFixed(1)+' km':''}</p>`;
 $<HTMLButtonElement>('#co-submit').disabled=placing||paused();
}
function quoteLater(){
 currentQuote=null;const version=++quoteVersion;
 clearTimeout(quoteTimer);
 const data=checkoutData(),submit=$<HTMLButtonElement>('#co-submit');
 submit.disabled=true;$('#co-error').textContent='';$('#co-quote').textContent='';
 if(paused())return;
 if(data.channel==='delivery'){
  const needed=catalog.settings.minOrderValue-totals().subtotal;
  if(needed>0){$('#co-quote').textContent='Add '+money(needed)+' more for delivery, or choose takeaway.';return}
  if(data.address.lat===null||data.address.lng===null){$('#co-quote').textContent='Set your delivery pin for the exact fee and total.';return}
 }
 $('#co-quote').textContent='Checking prices and availability…';
 quoteTimer=setTimeout(async()=>{
  try{
   const {quote}=await fetchJson<{quote:Bill}>(api+'/quote',data);
   if(version===quoteVersion)showQuote(quote);
  }catch(e){if(version===quoteVersion){$('#co-quote').textContent=message(e)+(data.channel==='delivery'?' You can switch to takeaway above.':'');submit.disabled=true}}
 },240);
}
async function orderKey(payload:ReturnType<typeof checkoutData>){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(payload)));
 const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
 const [existing,key]=attempt.split('.');
 if(existing===hash&&key)return key;
 const next=crypto.randomUUID();attempt=hash+'.'+next;writeStore(RESUME,attempt);return next;
}
function slots(){
 const select=$<HTMLSelectElement>('[name=schedule]'),now=Date.now();
 const next=Math.ceil((now+1000)/1800000)*1800000, date=nowIST().slice(0,10);
 for(let ts=next;new Date(ts+330*60000).toISOString().slice(0,10)===date;ts+=1800000){
  const option=document.createElement('option');option.value=new Date(ts).toISOString();
  option.textContent='Later today · '+new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'}).format(ts)+' IST';select.add(option);
 }
}
async function initCheckout(){
 await loadCatalog();banner();
 if(!cart.length){$('#co-empty').innerHTML='<p>Your cart is empty.</p><a class="co-primary" href="/order">Browse the menu</a>';return}
 const form=$<HTMLFormElement>('#co-checkout');form.hidden=false;
 $('#co-check-lines').innerHTML=simpleLines();slots();refreshOptions();quoteLater();
 form.addEventListener('input',e=>{
  const name=(e.target as HTMLInputElement).name;
  if(!placing&&['channel','lat','lng','schedule'].includes(name)){refreshOptions();quoteLater()}
 });
 bindDeliveryMap(form, settings.shopLatitude, settings.shopLongitude);
 const locate=$<HTMLButtonElement>('#co-locate');
 locate.onclick=()=>{
  const status=$('#co-geo-status');
  if(!navigator.geolocation){status.textContent='Location is unavailable. Enter the latitude and longitude manually.';return}
  locate.disabled=true;status.textContent='Finding your location…';
  navigator.geolocation.getCurrentPosition(pos=>{
   $<HTMLInputElement>('[name=lat]').value=pos.coords.latitude.toFixed(6);$<HTMLInputElement>('[name=lng]').value=pos.coords.longitude.toFixed(6);status.textContent='Location added. Check that this is your delivery address.';locate.disabled=false;quoteLater();
  },()=>{status.textContent='Location could not be accessed. Enter latitude and longitude manually.';locate.disabled=false},{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
 };
 form.onsubmit=async e=>{
  e.preventDefault();
  if(placing||!currentQuote||paused()||!form.reportValidity())return;
  placing=true;const submit=$<HTMLButtonElement>('#co-submit');submit.disabled=true;submit.textContent='Placing order…';$('#co-error').textContent='';
  const data=checkoutData(),hash=currentQuote.hash;
  try{
   const key=await orderKey(data);
   const {order}=await fetchJson<{order:Ticket}>(api+'/orders',{...data,idempotencyKey:key,quoteHash:hash});
   cart=[];writeStore(STORE,null);writeStore(RESUME,null);attempt='';
   location.replace('/track/'+encodeURIComponent(order.token)+'#confirmation');
  }catch(e){
   const fresh=(e as {quote?:Bill}).quote;
   $('#co-error').textContent=fresh?'Your bill changed. Review the updated items and total, then place your order again.':message(e);
   if(fresh)showQuote(fresh);
  }finally{placing=false;submit.textContent='Place order';submit.disabled=!currentQuote||paused()}
 };
}
const statusNames:Record<string,string>={placed:'Placed',accepted:'Accepted',preparing:'Preparing',ready:'Ready',out_for_delivery:'Out for delivery',delivered:'Delivered',picked_up:'Picked up',closed:'Closed',rejected:'Rejected',cancelled:'Cancelled','pending verification':'Awaiting bank reconciliation',pending_verification:'Awaiting bank reconciliation',paid:'Paid',unpaid:'Unpaid',refunded:'Refunded'};
function contacts(o:Ticket){
 const phone=(settings.phone||'+919860114104').replace(/[^\d+]/g,'');
 return `<div class="co-actions"><a class="co-secondary" href="https://wa.me/${phone.replace(/^\+/,'')}?text=${encodeURIComponent('Hello GADA Cafe, my order number is '+o.number+'.')}">Message us on WhatsApp</a><a class="co-secondary" href="tel:${esc(phone)}">Call cafe</a></div>`;
}
const completed=(s:string)=>['closed','picked_up','delivered'].includes(s);
function timeline(o:Ticket){
 const normal=o.channel==='delivery'?['placed','accepted','preparing','ready','out_for_delivery','delivered']:['placed','accepted','preparing','ready','picked_up'];
 const entries=o.timeline||[];
 const steps=['cancelled','rejected'].includes(o.status)?[...new Set([...entries.map(e=>e.status),o.status])]:normal;
 return `<ol class="co-timeline">${steps.map((s,n)=>{const event=entries.find(e=>e.status===s);return `<li class="${event||o.status==='closed'||n<=steps.indexOf(o.status)?'done':''}"><b>${esc(statusNames[s]||s)}</b>${event?`<small>${esc(fmt(event.at))}</small>`:''}</li>`}).join('')}</ol>`;
}
async function initTrack(token:string){
 const target=$('#co-track'),url=api+'/track/'+encodeURIComponent(token);
 let previous='',busy=false,feedbackSent=false;
 settings=(await fetchJson<{settings:Settings}>(api+'/settings')).settings;
 async function refresh(){
  if(busy)return;busy=true;
  try{
   const {order:o}=await fetchJson<{order:Ticket}>(url);
   const key=JSON.stringify(o);
   if(key===previous)return;
   previous=key;
   if(o.feedback)feedbackSent=true;
   if(!target.querySelector('#co-ticket')){
    target.innerHTML='<div id="co-ticket"></div><div id="co-action-box"></div><p id="co-track-msg" role="status"></p>';
   }
   const confirmed=location.hash==='#confirmation';
   $('#co-ticket').innerHTML=`<section class="co-panel"><p>${confirmed?'Order received':'Order number'}</p><h2>${esc(o.number)}</h2><h3>${esc(statusNames[o.status]||o.status)}</h3>${o.cancellationReason?`<p>${esc(o.cancellationReason)}</p>`:''}${!completed(o.status)&&!['cancelled','rejected'].includes(o.status)?`<p>${o.scheduledAt?'Scheduled for '+esc(fmt(o.scheduledAt)):'Estimated time: '+esc(o.etaMinutes)+' minutes'}</p>`:''}${timeline(o)}${o.status==='out_for_delivery'&&o.riderName?`<p>Rider: ${esc(o.riderName.split(' ')[0])} ${o.riderPhone?`<a href="tel:${esc(o.riderPhone.replace(/[^\d+]/g,''))}">Call rider</a>`:''}</p>`:''}</section><section class="co-panel"><h2>Order summary</h2>${pricedLines(o.items)}${billLines(o)}<p>${o.paymentMode==='upi'?'UPI':'Cash'} · ${esc(statusNames[o.paymentStatus]||o.paymentStatus)}${o.paymentMode==='upi'&&o.paymentStatus==='unpaid'?' · Amount to pay '+money(o.total):''}</p><div class="co-actions"><a class="co-secondary" href="/order/${encodeURIComponent(token)}/receipt">View receipt</a>${confirmed?`<a class="co-secondary" href="/track/${encodeURIComponent(token)}">Tracking link</a>`:''}</div>${contacts(o)}</section>`;
   const action=$('#co-action-box');
   if(o.status==='placed'&&!action.querySelector('#co-cancel')){
    action.innerHTML='<form id="co-cancel" class="co-panel"><h2>Cancel this order</h2><label>Reason<input name="reason" required maxlength="150"></label><button class="co-secondary">Cancel order</button></form>';
    const form=$<HTMLFormElement>('#co-cancel');
    form.onsubmit=async e=>{e.preventDefault();await act(form,{action:'cancel',reason:String(new FormData(form).get('reason')||'')},'Order cancelled.')};
   }else if(completed(o.status)&&!feedbackSent&&!action.querySelector('#co-feedback')){
    action.innerHTML='<form id="co-feedback" class="co-panel"><h2>How was your order?</h2><label>Rating<select name="rating" required><option value="">Choose a rating</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'">'+n+(n===1?' star':' stars')+'</option>').join('')+'</select></label><label>Comment (optional)<textarea name="comment" maxlength="500"></textarea></label><button class="co-primary">Send feedback</button></form>';
    const form=$<HTMLFormElement>('#co-feedback');
    form.onsubmit=async e=>{e.preventDefault();const d=new FormData(form);if(await act(form,{action:'feedback',rating:Number(d.get('rating')),comment:d.get('comment')},'Thank you for your feedback.')){feedbackSent=true;action.replaceChildren()}};
   }else if(!completed(o.status)&&o.status!=='placed')action.replaceChildren();
  }catch(e){if(!previous)target.textContent=message(e);else $('#co-track-msg').textContent='Reconnecting to the cafe…'}finally{busy=false}
 }
 async function act(form:HTMLFormElement,data:unknown,msg:string){
  const button=$<HTMLButtonElement>('button',form);if(button.disabled)return false;button.disabled=true;
  try{await fetchJson(url,data);$('#co-track-msg').textContent=msg;previous='';await refresh();return true}catch(e){$('#co-track-msg').textContent=message(e);return false}finally{button.disabled=false}
 }
 await refresh();
 const stream=new EventSource(api+'/updates?token='+encodeURIComponent(token));stream.addEventListener('refresh',refresh);
 const timer=setInterval(refresh,10000);
 window.addEventListener('pagehide',()=>{stream.close();clearInterval(timer)},{once:true});
}
async function initReceipt(token:string){
 const [result,{settings:s}]=await Promise.all([fetchJson<{order:Ticket}>(api+'/track/'+encodeURIComponent(token)),fetchJson<{settings:Settings}>(api+'/settings')]);
 const o=result.order,unpaid=o.paymentStatus==='unpaid'&&!['cancelled','rejected'].includes(o.status);
 const upi=unpaid&&o.upiUrl?.startsWith('upi://pay?')?o.upiUrl:null;
 $('#co-receipt').innerHTML=`<article class="co-panel co-paper"><img src="/brand/gada-logo.svg" alt="GADA Cafe" width="125" height="74"><h2>${esc(s.cafeName||'GADA Cafe')}</h2><p>${esc(s.address||'Shop No. 4, Shree Laxmi Chambers, Jodbasavna Chowk, Akkalkot Road, Solapur, Maharashtra 413005')}<br>${esc(s.phone||'+91 98601 14104')}${s.fssaiNumber?'<br>FSSAI '+esc(s.fssaiNumber):''}${o.taxMode==='A'?'<br>GSTIN '+esc(s.gstin)+' · SAC 996331':''}</p><h3>${o.invoiceNumber?'Invoice '+esc(o.invoiceNumber):'Order summary'}</h3><p>${esc(o.number)} · ${esc(o.channel)}<br>${esc(fmt(o.createdAt))}</p>${pricedLines(o.items,true)}${billLines(o)}<p>Payment: ${esc(o.paymentMode.toUpperCase())} · ${esc(statusNames[o.paymentStatus]||o.paymentStatus)}</p>${upi?`<div id="co-upi"></div><p>Amount payable: ${money(o.total)}</p><a class="co-screen" href="${esc(upi)}">Pay with UPI app</a>`:''}<p>Thank you for ordering from GADA Cafe.</p><a href="/track/${encodeURIComponent(token)}">Track order &amp; leave feedback</a></article><div class="co-actions co-screen"><button id="co-print" type="button" class="co-secondary">Print bill</button><label>Paper size<select id="co-paper"><option value="80mm">80 mm</option><option value="58mm">58 mm</option><option value="A4">A4 / PDF</option></select></label></div>`;
 const select=$<HTMLSelectElement>('#co-paper');select.value=Number(s.billPaperWidth)===58?'58mm':'80mm';
 const printStyle=document.createElement('style');document.head.append(printStyle);
 function setPaper(){const v=select.value;printStyle.textContent=v==='A4'?'@media print{@page{size:A4;margin:14mm}}':`@media print{@page{size:auto;margin:0}.co-paper{width:${v};padding:2mm!important}}`}
 setPaper();select.onchange=setPaper;$('#co-print').onclick=()=>window.print();
 if(upi){
  const qr=await import('qrcode');
  $('#co-upi').innerHTML=await qr.toString(upi,{type:'svg',margin:4,width:170});
  $('#co-upi svg').setAttribute('aria-label','UPI QR for '+money(o.total));
 }
}
async function start(){
 try{
  const p=location.pathname;
  if(p==='/order'||p==='/menu')await initMenu();
  else if(p==='/checkout')await initCheckout();
  else if(p.startsWith('/track/'))await initTrack(decodeURIComponent(p.split('/')[2]));
  else if(p.endsWith('/receipt'))await initReceipt(decodeURIComponent(p.split('/')[2]));
 }catch(e){
  const host=document.querySelector<HTMLElement>('#co-status,#co-track,#co-receipt')||$('#co');
  host.hidden=false;host.textContent=message(e)+' ';
  const retry=document.createElement('button');retry.className='co-secondary';retry.textContent='Try again';retry.onclick=()=>location.reload();host.append(retry);
 }
}
void start();

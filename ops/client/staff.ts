import {$,api,app,blank,btn,close,field,h,metric,money,note,portal,reportError,role,staffId,state,tab,title} from './staff-ui';
import type {Order,Ticket,Table,Catalog,Staff,Settings} from './staff-ui';
import {loadPickups,openOrder,orderAction,orderFilter,orderSubmit,orderToolbar,pendingAlerts,renderOrders,renderTables,selected} from './staff-orders';
import {lineSubmit,pickInput,pickerAction,replay} from './staff-picker';
import {kitchenAction,kitchenFilter,renderKitchen,stationBar} from './staff-kitchen';
import {management,manageAction,manageSubmit} from './staff-management';
let busy=false,loading=false,sound:AudioContext|null=null,prior='',sse=false,first=true,oldReady=new Set<string>(),oldTickets=new Set<string>(),tick=0;
const localName=document.title;
function tone(f=740){if(!sound||sound.state!=='running')return;const o=sound.createOscillator(),g=sound.createGain(),t=sound.currentTime;o.frequency.value=f;g.gain.setValueAtTime(.1,t);g.gain.exponentialRampToValueAtTime(.001,t+.35);o.connect(g);g.connect(sound.destination);o.start();o.stop(t+.4);}
function changed(id:string,html:string){const el=$(id);if(el.dataset.mark!==html){el.innerHTML=html;el.dataset.mark=html;}}
async function refresh(force=false){
 if(loading||busy&&!force)return;loading=true;try{let util='',content='';
 if(portal==='admin'&&!['orders','manual','tables'].includes(tab)){const r=await management(tab,force||first);util=r.util;content=r.content;}
 else{
 const orders=portal!=='kitchen',tables=portal==='waiter'||portal==='admin',kots=portal==='kitchen';
 const jobs:Promise<void>[]=[];
 if(portal==='admin'&&tab==='orders')jobs.push(loadPickups());
 if(orders)jobs.push(api<{orders:Order[]}>('orders').then(v=>{state.orders=v.orders;}));
 if(tables)jobs.push(api<{tables:Table[]}>('tables').then(v=>{state.tables=v.tables;}));
 if(kots)jobs.push(api<{kots:Ticket[]}>('kots').then(v=>{state.kots=v.kots;}));
 if(portal!=='rider')jobs.push(api<Catalog>('catalog').then(v=>{state.catalog=v;state.settings={...state.settings,...v.settings};}));
 if(portal==='admin'&&(first||force)){jobs.push(api<{settings:Settings}>('settings').then(v=>{Object.assign(state.settings,v.settings);}));jobs.push(api<{staff:Staff[]}>('staff').then(v=>{state.staff=v.staff;}));}
 await Promise.all(jobs);
 if(portal==='admin'&&tab==='orders'){util=orderToolbar();content=renderOrders();const incoming=pendingAlerts();if(incoming.length){if(!first&&incoming.map(i=>i.id).join()!==prior&&typeof Notification!=='undefined'&&Notification.permission==='granted')new Notification('New GADA Cafe order',{body:incoming[0].number});if(++tick%2===0)tone(800);document.title=tick%2?'New order · GADA Cafe':localName;}else document.title=localName;prior=incoming.map(i=>i.id).join();}
 if(tab==='tables')content=renderTables();
 if(tab==='manual')content=`<div class="panel"><h2>Counter and phone orders</h2><p>Enter takeaway, delivery or marketplace orders and send them to the kitchen.</p>${btn('manual','Create order','',true)}</div>`;
 if(portal==='kitchen'){util=tab==='availability'?field('search','Search menu','search','','id="availability-search"'):stationBar();content=renderKitchen();const ids=new Set(state.kots.map(k=>k.id));if(!first&&[...ids].some(i=>!oldTickets.has(i)))tone();oldTickets=ids;}
 if(portal==='waiter'){const ready=state.tables.filter(t=>Number(t.readyCount)>0);const next=new Set(ready.map(t=>t.id+'|'+t.readyCount));if(!first&&[...next].some(k=>!oldReady.has(k))){tone(950);navigator.vibrate?.([100,80,100]);note(ready.map(t=>'Table '+t.number+' · '+t.readyCount+' ready to serve').join(' / '));}oldReady=next;if(tab==='ready')content=ready.map(t=>`<div class="line"><strong>Table ${h(t.number)} · ${h(t.readyCount)} ready</strong>${btn('order','Serve items',t.orderId)}</div>`).join('')||blank('No items waiting to be served.');}
 if(portal==='rider'){
 const shift=await api<{cash:number;upi:number;deliveries:number;onDuty?:boolean;handovers?:Array<{actual:number;status:string}>}>('shift');
 if(tab==='shift'){content=`<div class="metric-strip">${metric('Deliveries',shift.deliveries)}${metric('Cash in hand',money(shift.cash))}${metric('UPI collected',money(shift.upi))}</div><form id="rider-handover" class="panel stack">${field('actual','Cash counted (₹)','number',shift.cash,'min="0" step=".01" required')}${field('note','Handover note')}<button class="primary">Request handover</button></form>${(shift.handovers||[]).map(x=>`<p>${money(x.actual)} · ${h((x as {confirmedAt?:string}).confirmedAt?'Confirmed':'Awaiting confirmation')}</p>`).join('')}`;}else{util=`<div class="actions">${btn('duty-on','Go on duty')}${btn('duty-off','Go off duty')}</div>`;content=state.orders.filter(o=>o.riderId===staffId&&!['closed','cancelled','rejected'].includes(o.status)).map(o=>`<article class="card"><h2>${h(o.number)}</h2><span class="chip">${h(title(o.status))}</span><p>${h(o.name)} · ${h(o.address?.area)}<br>${o.paymentStatus==='pending verification'?'Awaiting manager verification':'Collect '+money(o.total)+' · '+h(title(o.paymentMode))}</p>${btn('order','Open delivery',o.id,true)}</article>`).join('')||blank('No assigned deliveries.');}}
 }
 if(!document.activeElement?.closest('#staff-utility')||force)changed('staff-utility',util);
 if(!document.activeElement?.closest('#staff-content form')||force)changed('staff-content',content);
 if(first&&tab==='reservations'&&/^#pickup-\d+$/.test(location.hash))document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'center'});
 $('staff-content').setAttribute('aria-busy','false');$('staff-live').textContent=sse?'Live':'Connected · 5s refresh';first=false;
 }catch(e){$('staff-live').textContent='Reconnecting…';if(first||force){reportError(e);$('staff-content').setAttribute('aria-busy','false');}}
 finally{loading=false;}
}
async function click(a:string,id:string,el:HTMLButtonElement){if(a==='close'){close();return;}if(a==='logout'){await api('logout',{});location.href='/'+portal;return;}if(a==='sound'){if(sound){await sound.close();sound=null;el.textContent='Enable sound';}else{sound=new AudioContext();await sound.resume();tone();el.textContent='Mute sound';if(typeof Notification!=='undefined'&&Notification.permission==='default')await Notification.requestPermission();}return;}
 if(a==='duty-on'||a==='duty-off'){await api('riders/duty',{onDuty:a==='duty-on'});note(a==='duty-on'?'You are on duty.':'You are off duty.');}
 else if(!(await pickerAction(a,id))&&!(await kitchenAction(a,id))&&!(await orderAction(a,id))&&!(await manageAction(a,id)))return;
 await refresh(true);}
app.addEventListener('click',async e=>{const b=(e.target as Element).closest<HTMLButtonElement>('button[data-action]');if(!b||b.disabled||busy)return;busy=true;b.disabled=true;try{await click(b.dataset.action!,b.dataset.key||'',b);}catch(err){reportError(err);}finally{b.disabled=false;busy=false;}});
app.addEventListener('input',e=>{const el=e.target as HTMLInputElement;if(el.id==='staff-search'){orderFilter(el.id,el.value);return;}if(el.id==='availability-search'){kitchenFilter(el.id,el.value);return;}if(el.closest('#pick')){pickInput(el);return;}if(el.closest('#staff-order-form')&&['cash','tendered'].includes(el.name)){const f=el.form!;if($('cash-change'))$('cash-change').textContent='Change due '+money(Math.max(0,Number((f.elements.namedItem('tendered') as HTMLInputElement).value)-Number((f.elements.namedItem('cash') as HTMLInputElement).value)));}});
app.addEventListener('change',e=>{const el=e.target as HTMLInputElement;if(el.id.startsWith('flt-'))orderFilter(el.id,el.value);if(el.id==='kds-station')kitchenFilter(el.id,el.value);});
app.addEventListener('submit',async e=>{const f=e.target as HTMLFormElement;e.preventDefault();if(busy)return;busy=true;const b=f.querySelector<HTMLButtonElement>('button:not([type=button])');if(b)b.disabled=true;try{if(f.id==='staff-line-form')lineSubmit(f);else if(f.id==='staff-order-form')await orderSubmit(f);else if(f.id==='rider-handover'){const d=new FormData(f);await api('shift',{actual:Number(d.get('actual')),note:d.get('note')});note('Cash handover requested.');}else await manageSubmit(f);await refresh(true);}catch(err){reportError(err);}finally{busy=false;if(b)b.disabled=false;}});
document.addEventListener('keydown',e=>{if(portal!=='admin'||tab!=='orders'||e.altKey||e.ctrlKey||e.metaKey||(e.target as Element).closest('input,textarea,select,button,form'))return;const a=({a:'accept',r:'reject',p:'bill'} as Record<string,string>)[e.key.toLowerCase()];const oid=($<HTMLDialogElement>('staff-dialog').open?selected()?.id:null)||pendingAlerts().find(row=>!('booking' in row))?.id;if(a&&oid){e.preventDefault();void orderAction(a,oid).catch(reportError);}});
window.addEventListener('offline',()=>{$('staff-live').textContent='Offline';note('Offline. Waiter kitchen tickets will send when connected.');});
window.addEventListener('online',()=>{void replay().then(()=>refresh(true)).catch(reportError);});
void replay().catch(reportError);void refresh();setInterval(()=>void refresh(),5000);
if(typeof EventSource!=='undefined'){const es=new EventSource('/ops/api/updates');es.onopen=()=>{sse=true;};es.onerror=()=>{sse=false;};es.addEventListener('refresh',()=>void refresh());}

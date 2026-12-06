import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {openLocalDatabase} from '../scripts/local-db.mjs';

const load=async entry=>{
 const js=await build({entryPoints:[entry],write:false,bundle:true,platform:'neutral',target:'es2022',format:'esm'});
 return import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].contents).toString('base64'));
};
const {ordersApi,priceTotals,distanceKm,transitionAllowed}=await load('ops/orders.ts');
const {getSettings}=await load('ops/catalog.ts');
test('distance, five percent tax, rounding and channel-specific states',()=>{
 assert(distanceKm(17,75,17.027,75)>2.99&&distanceKm(17,75,17.027,75)<3.01);
 const config={taxMode:'A',packagingMode:'per_order',packagingCharge:10};
 assert.deepEqual(priceTotals(20400,4,'delivery',config,2000),{subtotal:20400,discount:0,packaging:1000,deliveryFee:2000,taxable:23400,cgst:585,sgst:585,roundOff:30,total:24600});
 assert.equal(priceTotals(20400,4,'delivery',{...config,taxMode:'B'},2000).total,23400);
 assert.equal(priceTotals(20400,4,'dine-in',{...config,taxMode:'C'}).packaging,0);
 assert(transitionAllowed('delivery','ready','out_for_delivery'));
 assert(!transitionAllowed('takeaway','ready','out_for_delivery'));
 assert(!transitionAllowed('delivery','out_for_delivery','cancelled'));
});
test('transactional delivery, role protection, table add-ons, split settlement, cash handover and guarded duplicates',async()=>{
 const {DB,sqlite}=openLocalDatabase(),env={DB,OPERATIONS_PILOT:'1',PILOT_SIMULATION:'1'};
 const roles=Object.fromEntries(['owner','manager','waiter','rider','kitchen'].map(role=>[role,{id:role,name:role,role}]));
 const request=async(path,body,user=null,status=200)=>{
  const r=await ordersApi(new Request('https://pilot.example/ops/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,user);
  const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;
 };
 const act=(id,body,who=roles.manager,status=200)=>request('orders/'+id+'/action',body,who,status);
 try{
  for(const r of Object.values(roles))sqlite.prepare('INSERT INTO staff(id,name,username,role,credential_hash) VALUES(?,?,?,?,?)').run(r.id,r.name,r.name,r.role,'test');
  const settings=await getSettings(env);
  sqlite.prepare('UPDATE settings SET data=?').run(JSON.stringify({...settings,onlineOrderingEnabled:true,shopLatitude:17,shopLongitude:75,taxMode:'A',upiVpa:'test@upi'}));
  const payload={channel:'delivery',paymentMode:'upi',name:'Synthetic',phone:'9000000000',address:{house:'1',area:'Test',pincode:'413005',lat:17.027,lng:75},items:[{itemId:'bun-maska',quantity:1},{itemId:'bun-maska',quantity:1,modifierIds:['extra-butter']},{itemId:'tea',quantity:2,modifierIds:['sugar-less']}],idempotencyKey:crypto.randomUUID()};
  await request('quote',{...payload,address:{...payload.address,lat:17.072}},null,422);
  const {quote}=await request('quote',payload);
  const wrong=await request('orders',{...payload,quoteHash:'old'},null,409);assert.equal(wrong.quote.hash,quote.hash);
  const initial={...payload,quoteHash:quote.hash};
  const {order}=await request('orders',initial,null,201);
  assert.equal(order.total,246);assert.equal(order.subtotal,204);
  assert.equal((await request('orders',initial)).order.id,order.id);
  await act(order.id,{action:'status',status:'accepted'},roles.waiter,403);
  await act(order.id,{action:'status',status:'accepted'});
  const kots=(await request('kots',null,roles.kitchen)).kots;assert.equal(kots.length,2);
  for(const k of kots)await request('kots/'+k.id+'/action',{action:'bump'},roles.kitchen);
  assert.equal((await request('track/'+order.token)).order.status,'ready');
  await act(order.id,{action:'assign',riderId:'rider'});
  await act(order.id,{action:'status',status:'out_for_delivery'},roles.rider);
  await act(order.id,{action:'status',status:'delivered'},roles.rider);
  const settle={action:'settle',idempotencyKey:crypto.randomUUID(),payments:[{mode:'upi',amount:246,utr:'1234'}]};
  assert.equal((await act(order.id,settle,roles.rider)).order.paymentStatus,'pending verification');
  await act(order.id,{action:'verify',idempotencyKey:crypto.randomUUID()},roles.rider,403);
  assert.equal((await act(order.id,{action:'verify',idempotencyKey:crypto.randomUUID()})).order.paymentStatus,'paid');
  await act(order.id,settle,roles.rider);
  assert.equal((await request('shift',null,roles.rider)).upi,246);
  const {order:table}=await request('orders',{channel:'dine-in',tableId:'3',guests:2,items:[],idempotencyKey:crypto.randomUUID()},roles.waiter,201);
  const batch={action:'add',items:[{itemId:'akuri-parsi-bhurji',quantity:1},{itemId:'chicken-berry-pulao',quantity:1},{itemId:'tea',quantity:2}],idempotencyKey:crypto.randomUUID()};
  await act(table.id,batch,roles.waiter);await act(table.id,batch,roles.waiter);
  await act(table.id,{action:'add',items:[{itemId:'caramel-custard',quantity:1}],idempotencyKey:crypto.randomUUID()},roles.waiter);
  const tableKots=(await request('kots',null,roles.kitchen)).kots.filter(k=>k.orderId===table.id);
  assert.equal(tableKots.length,3);for(const k of tableKots)await request('kots/'+k.id+'/action',{action:'bump'},roles.kitchen);
  const billed=(await act(table.id,{action:'status',status:'bill_requested'},roles.waiter)).order;
  assert(billed.invoiceNumber);assert.equal(billed.status,'bill_requested');
  const split={action:'settle',idempotencyKey:crypto.randomUUID(),payments:[{mode:'cash',amount:100},{mode:'upi',amount:billed.total-100,utr:'7654'}]};
  await act(table.id,split,roles.waiter,403);const closed=(await act(table.id,split)).order;
  assert.equal(closed.paymentStatus,'paid');assert.equal(closed.payments.length,2);
  assert.equal((await request('tables',null,roles.waiter)).tables.find(t=>t.id==='3').status,'cleaning');
  await request('tables/3/free',{},roles.waiter);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM invoices').get().n,2);
 }finally{sqlite.close();}
});

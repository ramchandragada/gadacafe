import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {openLocalDatabase} from '../scripts/local-db.mjs';

const bundle=await build({entryPoints:[new URL('../ops/catalog.ts',import.meta.url).pathname],bundle:true,format:'esm',platform:'node',write:false});
const {getCatalog,catalogApi,catalogGuard,priceLine,isDeliveryOpen,getSettings}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const actor=role=>({id:role,name:role,role});
function call(env,path,role,body){return catalogApi(new Request('https://example.org/ops/api/'+path,{
  method:body?'POST':'GET',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined
}),env,role?actor(role):null);}
test('installs 135 items and eight tables atomically, normalises and prices item variants and modifiers',async()=>{
  const env=openLocalDatabase();
  try{
    const [catalog,settings]=await Promise.all([getCatalog(env),getSettings(env)]);
    assert.equal(catalog.categories.flatMap(c=>c.items).length,135);
    assert.equal(env.sqlite.prepare('SELECT count(*) n FROM dining_tables').get().n,8);
    const line=(itemId,modifierIds=[],variantId=null)=>priceLine(catalog,{itemId,quantity:1,modifierIds,variantId});
    assert.equal(line('bun-maska',['extra-butter']).lineTotal,70);
    assert.equal(line('tea',['sugar-less']).lineTotal,37);
    assert.notEqual(line('bun-maska').station,line('tea').station);
    assert.equal(line('milk-single-double',[],'milk-single-double-double').lineTotal,65);
    assert.throws(()=>line('milk-single-double'),/variant/);
    assert.throws(()=>line('tea',['sugar-no','sugar-less']),/Sugar/);
    assert.throws(()=>line('tea',['extra-butter']),/option/);
    assert.equal(settings.onlineOrderingEnabled,false);
    assert.equal(settings.taxMode,'C');
    assert.equal(isDeliveryOpen(settings,new Date('2031-01-01T18:31:00Z')),true);
    const hours=Array.from({length:7},()=>({enabled:false,open:'00:00',close:'24:00'}));
    hours[1]={enabled:true,open:'22:30',close:'02:00'}; // Monday into Tuesday, IST
    assert.equal(isDeliveryOpen({...settings,deliveryHours:hours},new Date('2026-12-07T20:00:00Z')),true);
    assert.equal(isDeliveryOpen({...settings,deliveryHours:hours},new Date('2026-12-07T20:30:00Z')),false);
  } finally {env.sqlite.close();}
});
test('denies unauthorised requests and enforces the owner launch checklist',async()=>{
  const env=openLocalDatabase();
  try{
    assert.equal((await call(env,'catalog?all=1',null)).status,403);
    assert.equal((await call(env,'catalog/availability','waiter',{id:'tea',availableNow:false})).status,403);
    assert.equal((await call(env,'settings','manager',{onlineOrderingEnabled:true})).status,403);
    assert.equal((await call(env,'settings','owner',{onlineOrderingEnabled:true})).status,400);
    assert.equal((await call(env,'settings','owner',{shopLatitude:100})).status,400);
    assert.equal((await call(env,'settings','owner',{deliveryRadiusKm:7})).status,400);
    const response=await call(env,'settings','owner',{fssaiNumber:'12345678901234',upiVpa:'simulation@mock',grievanceName:'Simulation',grievancePhone:'+919000000000',grievanceEmail:'example@example.org',shopLatitude:17.5,shopLongitude:75.5,legalApproved:true,onlineOrderingEnabled:true});
    assert.equal(response.status,200);
    assert.equal((await response.json()).settings.onlineOrderingEnabled,true);
    assert.equal((await call(env,'settings','manager',{fssaiNumber:''})).status,400);
    assert.equal((await call(env,'settings','owner',{taxMode:'A'})).status,400);
  } finally {env.sqlite.close();}
});
test('86 switch and bulk edits invalidate stale order pricing, preserve audit and require fresh previews',async()=>{
  const env=openLocalDatabase();
  try{
    const old=await getCatalog(env);
    assert.equal((await call(env,'catalog/availability','kitchen',{id:'mutton-dum-biryani',availableNow:false})).status,200);
    await assert.rejects(env.DB.batch([catalogGuard(env,old.revision)]));
    const fresh=await getCatalog(env);
    assert.throws(()=>priceLine(fresh,{itemId:'mutton-dum-biryani',quantity:1}),/unavailable/);
    const payload={mode:'percent',value:10,categoryId:'hot-beverages'};
    const preview=await(await call(env,'catalog/bulk-price','manager',payload)).json();
    assert.equal(preview.changes.find(x=>x.id==='tea').after,40.7);
    assert.equal((await call(env,'catalog/bulk-price','manager',{...payload,apply:true,previewToken:'stale'})).status,409);
    assert.equal((await call(env,'catalog/bulk-price','manager',{...payload,apply:true,previewToken:preview.previewToken})).status,200);
    const updated=await getCatalog(env);
    assert.equal(priceLine(updated,{itemId:'milk-single-double',variantId:'milk-single-double-double',quantity:2}).lineTotal,143);
    assert.equal(env.sqlite.prepare('select count(*) n from audit_log').get().n,2);
  } finally {env.sqlite.close();}
});
test('manager can create, customise, reassign and hide catalog items and reorder categories',async()=>{
  const env=openLocalDatabase();
  try {
    let r=await call(env,'catalog/categories','manager',{id:'pilot',name:'Pilot',station:'Desserts'});assert.equal(r.status,200);
    r=await call(env,'catalog/items','manager',{id:'pilot-item',name:'Sample',categoryId:'pilot',basePrice:25.5,variants:[{id:'pilot-large',label:'Large',price:39}]});assert.equal(r.status,200);
    r=await call(env,'catalog/modifier-groups','manager',{name:'Topper',min:0,max:1,modifiers:[{id:'pilot-topper',label:'Extra',price:5}],itemIds:['pilot-item']});assert.equal(r.status,200);
    const c=await getCatalog(env);
    assert.equal(priceLine(c,{itemId:'pilot-item',variantId:'pilot-large',modifierIds:['pilot-topper'],quantity:2}).lineTotal,88);
    const order=c.categories.map(cat=>cat.id).reverse();
    assert.equal((await call(env,'catalog/reorder','manager',{ids:order})).status,200);
    await call(env,'catalog/categories','manager',{id:'pilot',visible:false});
    assert.equal((await getCatalog(env)).categories.some(cat=>cat.id==='pilot'),false);
  } finally {env.sqlite.close();}
});

test('isolates synthetic settings to double-flagged pilot databases and disables their checkout outside pilot mode',async()=>{
  const env=openLocalDatabase();
  try {
    const pilot={...env,OPERATIONS_PILOT:'1',PILOT_SIMULATION:'1'};
    const s=await getSettings(pilot);
    assert.equal(s.onlineOrderingEnabled,true);
    assert.equal(s.upiVpa,'gada-pilot@example.invalid');
    assert.equal(s.shopLatitude,17.674236);
    assert.equal(s.fssaiNumber,'');
    assert.equal((await getSettings(env)).onlineOrderingEnabled,false);
    assert.equal((await call(pilot,'settings','manager',{acceptingOrders:false})).status,200);
    assert.equal((await call(pilot,'settings','owner',{onlineOrderingEnabled:false})).status,200);
    assert.equal((await call(pilot,'settings','owner',{onlineOrderingEnabled:true})).status,200);
    assert.equal((await getCatalog(env)).settings.onlineOrderingEnabled,false);
  } finally {env.sqlite.close();}
});

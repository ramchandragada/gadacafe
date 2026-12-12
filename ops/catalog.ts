import baseMenu from '../lib/menu.json';
const photographedItems = new Set(baseMenu.flatMap(category => category.items.map(item => item.id)));
import type { Env, Statement, User } from './types';
import { initialCatalogStatements } from './catalog-seed';

export const stations = ['Chai & Bakery counter', 'Kitchen', 'Grill', 'Desserts'] as const;
type Dict = Record<string, unknown>;
type Diet = 'Veg' | 'Egg' | 'Non-veg';
type Variant = {id:string; label:string; price:number};
type Group = {id:string; name:string; min:number; max:number; modifiers:Variant[]; categoryIds:string[]; itemIds:string[]};
export type CatalogItem = {
  id:string; name:string; categoryId:string; description:string; image:string; diet:Diet; basePrice:number;
  active:boolean; availableNow:boolean; sortOrder:number; tags:string[]; variants:Variant[]; modifierGroups:Group[]; modifierGroupIds:string[];
};
export type Category = {id:string; name:string; station:string; image:string; sortOrder:number; visible:boolean; items:CatalogItem[]};
export type Settings = {
  cafeName:string; address:string; phone:string; email:string; googleMapsUrl:string;
  shopLatitude:number|null; shopLongitude:number|null; fssaiNumber:string; gstin:string; taxMode:'A'|'B'|'C';
  upiVpa:string; upiPayeeName:string; onlineOrderingEnabled:boolean; acceptingOrders:boolean;
  deliveryHours:{open:string; close:string;enabled:boolean}[]; deliveryFeeSlabs:{upToKm:number;fee:number}[];
  deliveryRadiusKm:number; minOrderValue:number; packagingCharge:number; packagingMode:'per_order'|'per_item';
  firstTimeCodCap:number; acceptAlertMinutes:number; prepTimeTargets:Record<string,number>; travelMinutesPerKm:number;
  managerDiscountLimit:number; waitersCanSettle:boolean; businessDayCutoff:string; billPaperWidth:number;
  swiggyUrl:string; zomatoUrl:string; instagramUrl:string; grievanceName:string; grievancePhone:string; grievanceEmail:string;
  retentionYears:number; refundDays:number; legalApproved:boolean; prepayEnabled:boolean; notificationsEnabled:boolean;
  otpEnabled:boolean; couponsEnabled:boolean; posIntegrationEnabled:boolean; escposEnabled:boolean; regionalLanguagesEnabled:boolean;
};
export type Catalog = {revision:number; settings:Settings; categories:Category[];modifierGroups:Group[]};
const query = (env:Env,sql:string,...values:unknown[]) => env.DB.prepare(sql).bind(...values);
export const catalogGuard = (env:Env,revision:number) => query(env,"UPDATE settings SET revision=CASE WHEN revision=? THEN revision ELSE 0 END WHERE store_id='solapur'",revision);
export const pilotSimulation = (env:Env) => env.OPERATIONS_PILOT==='1' && env.PILOT_SIMULATION==='1';
function effectiveSettings(env:Env,s:Settings):Settings {
  if(s.onlineOrderingEnabled && !pilotSimulation(env) && (launchMissing(s).length||!s.legalApproved||/@example\.invalid$/i.test(s.upiVpa))) return {...s,onlineOrderingEnabled:false};
  return s;
}
export async function initializeCatalog(env:Env):Promise<void> {
  try {
    const statements=initialCatalogStatements.map(sql=>env.DB.prepare(sql));
    if(pilotSimulation(env)) statements.push(query(env,
      "UPDATE settings SET data=json_patch(data,?) WHERE store_id='solapur'",
      JSON.stringify({shopLatitude:17.674236,shopLongitude:75.918649,upiVpa:'gada-pilot@example.invalid',onlineOrderingEnabled:true})
    ));
    await env.DB.batch(statements);
  } catch (error) {
    // A simultaneous first request may already have committed the complete seed.
    if (!await env.DB.prepare("SELECT revision FROM settings WHERE store_id='solapur'").first()) throw error;
  }
}
export async function getSettings(env:Env):Promise<Settings> {
  const row=await env.DB.prepare("SELECT data FROM settings WHERE store_id='solapur'").first<{data:string}>();
  if (!row) { await initializeCatalog(env); return getSettings(env); }
  return effectiveSettings(env,JSON.parse(row.data) as Settings);
}
export async function getCatalog(env:Env,includeInactive=false):Promise<Catalog> {
  const queries=[
    "SELECT data,revision FROM settings WHERE store_id='solapur'",
    'SELECT * FROM categories ORDER BY sort_order,id','SELECT * FROM items ORDER BY category_id,sort_order,id',
    'SELECT * FROM item_variants ORDER BY item_id,sort_order,id','SELECT * FROM modifier_groups ORDER BY id',
    'SELECT * FROM modifiers ORDER BY group_id,sort_order,id','SELECT * FROM category_modifier_groups','SELECT * FROM item_modifier_groups'
  ];
  const [store,cats,items,variants,groups,mods,catGroups,itemGroups] = await env.DB.batch(queries.map(s=>env.DB.prepare(s)));
  if (!store.results.length) { await initializeCatalog(env); return getCatalog(env,includeInactive); }
  const byGroup=new Map<string,Group>(), byCat=new Map<string,Category>(), byItem=new Map<string,CatalogItem>();
  for (const r of groups.results) {
    const id=String(r.id);
    byGroup.set(id,{id,name:String(r.name),min:Number(r.min_selections),max:Number(r.max_selections),modifiers:[],categoryIds:[],itemIds:[]});
  }
  const option=(r:Dict):Variant=>({id:String(r.id),label:String(r.label),price:Number(r.price)/100});
  for (const r of mods.results) byGroup.get(String(r.group_id))?.modifiers.push(option(r));
  for (const r of catGroups.results) byGroup.get(String(r.group_id))?.categoryIds.push(String(r.category_id));
  for (const r of itemGroups.results) byGroup.get(String(r.group_id))?.itemIds.push(String(r.item_id));
  for (const r of cats.results) {
    if (!includeInactive && !r.visible) continue;
    const id=String(r.id);
    byCat.set(id,{id,name:String(r.name),image:String(r.image),station:String(r.station),visible:Boolean(r.visible),sortOrder:Number(r.sort_order),items:[]});
  }
  const modifierGroups=[...byGroup.values()];
  for (const r of items.results) {
    const category=byCat.get(String(r.category_id));
    if (!category || !includeInactive && !r.active) continue;
    const id=String(r.id);
    const linked=modifierGroups.filter(g=>g.itemIds.includes(id));
    const item:CatalogItem={id,categoryId:category.id,name:String(r.name),description:String(r.description),image:String(r.image)||(photographedItems.has(id)?'/images/products/'+id+'.webp':category.image),diet:r.diet as Diet,
      basePrice:Number(r.base_price)/100,active:Boolean(r.active),availableNow:Boolean(r.available_now),sortOrder:Number(r.sort_order),tags:JSON.parse(String(r.tags)),
      variants:[],modifierGroupIds:linked.map(g=>g.id),modifierGroups:modifierGroups.filter(g=>g.categoryIds.includes(category.id)||g.itemIds.includes(id))};
    byItem.set(id,item);
    category.items.push(item);
  }
  for (const r of variants.results) byItem.get(String(r.item_id))?.variants.push(option(r));
  return {revision:Number(store.results[0].revision),settings:effectiveSettings(env,JSON.parse(String(store.results[0].data))),categories:[...byCat.values()],modifierGroups};
}
export function isDeliveryOpen(settings:Settings,date=new Date()):boolean {
  const ist=new Date(date.getTime()+19800000),day=ist.getUTCDay();
  const time=ist.toISOString().slice(11,16),today=settings.deliveryHours[day],yesterday=settings.deliveryHours[(day+6)%7];
  if (yesterday.enabled && yesterday.close<yesterday.open && time<yesterday.close) return true;
  return today.enabled && time>=today.open && (today.close<today.open || time<today.close);
}
type Choice={itemId:string;variantId?:string|null;modifierIds?:string[];quantity:number};
export function priceLine(catalog:Catalog,input:Choice) {
  const category=catalog.categories.find(c=>c.visible && c.items.some(i=>i.id===input.itemId));
  const item=category?.items.find(i=>i.id===input.itemId);
  if (!item || !category || !item.active || !item.availableNow) throw new Error('An item is unavailable. Please review your cart.');
  integer(input.quantity,1,99,'quantity');
  const selected=item.variants.find(v=>v.id===input.variantId);
  if ((item.variants.length || input.variantId) && !selected) throw new Error('Choose an available variant for '+item.name+'.');
  const ids=input.modifierIds??[];
  if (!Array.isArray(ids)||ids.length>40||new Set(ids).size!==ids.length) throw new Error('Invalid modifier selection.');
  const modifiers:Variant[]=[];
  for (const g of item.modifierGroups) {
    const chosen=g.modifiers.filter(m=>ids.includes(m.id));
    if (chosen.length<g.min || chosen.length>g.max) throw new Error('Review '+g.name+' for '+item.name+'.');
    modifiers.push(...chosen);
  }
  if (modifiers.length!==ids.length) throw new Error('An option is no longer available.');
  const cents=Math.round((selected?.price??item.basePrice)*100)+modifiers.reduce((sum,m)=>sum+Math.round(m.price*100),0);
  return {itemId:item.id,name:item.name,variantId:selected?.id??null,variantLabel:selected?.label??'',modifiers,quantity:input.quantity,unitPrice:cents/100,lineTotal:cents*input.quantity/100,station:category.station,categoryId:category.id};
}

function fail(message:string):never {throw new InputError(message);}
class InputError extends Error {}
function map(value:unknown,label='object'):Dict {if(!value||typeof value!=='object'||Array.isArray(value))fail('Invalid '+label+'.');return value as Dict;}
function list(value:unknown,max=200):unknown[]{if(!Array.isArray(value)||value.length>max)fail('Invalid list.');return value;}
function str(value:unknown,max=120,required=true):string {
  if(typeof value!=='string'||value.length>max||required&&!value.trim())fail('Enter valid text (maximum '+max+' characters).');
  return value.trim();
}
function id(value:unknown):string {const s=str(value,160);if(!/^[a-zA-Z0-9_-]+$/.test(s))fail('Invalid identifier.');return s;}
function num(v:unknown,min:number,max:number,label='amount'):number{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Invalid '+label+'.');return v;}
function integer(v:unknown,min:number,max:number,label:string):number{const n=num(v,min,max,label);if(!Number.isInteger(n))fail('Invalid '+label+'.');return n;}
function paise(v:unknown):number{const n=num(v,0,1000000);if(Math.abs(n*100-Math.round(n*100))>0.00001)fail('Use no more than two decimal places.');return Math.round(n*100);}
function bool(v:unknown):boolean {if(typeof v!=='boolean')fail('Expected true or false.');return v;}
function values<T extends string>(v:unknown,options:readonly T[]):T {if(!options.includes(v as T))fail('Invalid selection.');return v as T;}
function ids(v:unknown):string[]{const a=list(v,200).map(id);if(new Set(a).size!==a.length)fail('Duplicate selections.');return a;}
function choices(v:unknown):Variant[]{
  const options=list(v,40).map(entry=>{const r=map(entry);return {id:r.id?id(r.id):crypto.randomUUID(),label:str(r.label,100),price:paise(r.price)/100};});
  if(new Set(options.map(o=>o.id)).size!==options.length || new Set(options.map(o=>o.label)).size!==options.length)fail('Options must be unique.');
  return options;
}
function imagePath(v:unknown):string {const p=str(v,400,false);if(p && !/^\/(?:images(?:\/products)?|ops\/api\/catalog\/images)\/[A-Za-z0-9_-]+(?:\.webp)?$/.test(p))fail('Use an uploaded menu image.');return p;}
function validateSettings(s:Settings,simulation:boolean) {
  for(const key of ['cafeName','address','phone','email','upiPayeeName'] as const)str(s[key],200);
  for(const key of ['grievanceName','grievancePhone','grievanceEmail','fssaiNumber','gstin','upiVpa'] as const)str(s[key],130,false);
  for(const key of ['email','grievanceEmail'] as const)if(s[key]&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s[key]))fail('Enter a valid email.');
  for(const key of ['phone','grievancePhone'] as const)if(s[key]&&!/^\+?[\d -]{7,18}$/.test(s[key]))fail('Enter a valid phone.');
  for(const key of ['googleMapsUrl','swiggyUrl','zomatoUrl','instagramUrl'] as const) {
    const link=str(s[key],1000,key==='googleMapsUrl');
    if(link){let u:URL;try{u=new URL(link);}catch{fail('Enter a valid HTTPS URL.');}if(u.protocol!=='https:'||u.username||u.password)fail('Enter a valid HTTPS URL.');}
  }
  if(s.shopLatitude!==null)num(s.shopLatitude,-90,90,'shop latitude');
  if(s.shopLongitude!==null)num(s.shopLongitude,-180,180,'shop longitude');
  if(s.fssaiNumber&&!/^\d{14}$/.test(s.fssaiNumber))fail('FSSAI number must contain 14 digits.');
  if(s.gstin&&!/^\d{2}[0-9A-Z]{13}$/.test(s.gstin))fail('GSTIN must contain 15 characters.');
  if(s.upiVpa&&!/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(s.upiVpa))fail('Enter a valid UPI ID.');
  values(s.taxMode,['A','B','C']);if(s.taxMode==='A'&&!s.gstin)fail('A GSTIN is required for regular GST.');
  for(const k of ['onlineOrderingEnabled','acceptingOrders','waitersCanSettle','legalApproved','prepayEnabled','notificationsEnabled','otpEnabled','couponsEnabled','posIntegrationEnabled','escposEnabled','regionalLanguagesEnabled'] as const)bool(s[k]);
  num(s.deliveryRadiusKm,0.1,100,'delivery radius');
  const slabs=list(s.deliveryFeeSlabs,24);let last=0;
  for(const raw of slabs){const r=map(raw);const limit=num(r.upToKm,0.1,200,'fee slab');if(limit<=last)fail('Fee slabs must have increasing distances.');last=limit;paise(r.fee);}
  if(last<s.deliveryRadiusKm)fail('Delivery fee slabs must cover the entire radius.');
  const hours=list(s.deliveryHours,7);if(hours.length!==7)fail('Provide hours for all seven days.');
  const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  for(const raw of hours){const h=map(raw);bool(h.enabled);if(!clock.test(str(h.open,5))||(!clock.test(str(h.close,5))&&h.close!=='24:00')||h.enabled&&h.open===h.close)fail('Invalid delivery hours. Use 00:00–24:00 for all day.');}
  for(const k of ['minOrderValue','packagingCharge','firstTimeCodCap'] as const)paise(s[k]);
  values(s.packagingMode,['per_order','per_item']);integer(s.acceptAlertMinutes,1,60,'acceptance time');num(s.travelMinutesPerKm,0,120,'travel time');
  for(const [category,t] of Object.entries(map(s.prepTimeTargets))){id(category);integer(t,1,720,'prep time');}
  num(s.managerDiscountLimit,0,100,'discount limit');
  if(!clock.test(str(s.businessDayCutoff,5)))fail('Enter the business-day cutoff in HH:MM format.');
  if(![58,80].includes(s.billPaperWidth))fail('Choose 58 or 80 mm bill paper.');
  integer(s.retentionYears,1,30,'retention period');integer(s.refundDays,1,60,'refund period');
  if(s.onlineOrderingEnabled&&!simulation){if(!s.legalApproved)fail('Owner approval of reviewed legal pages is required before launch.');
    if(/@example\.invalid$/i.test(s.upiVpa))fail('Enter the cafe’s live UPI ID before launch.');
    const missing=launchMissing(s);if(missing.length)fail('Complete launch settings: '+missing.join(', ')+'.');}
}
export const launchMissing=(s:Settings)=>(['fssaiNumber','upiVpa','upiPayeeName','shopLatitude','shopLongitude','grievanceName','grievancePhone','grievanceEmail'] as const).filter(k=>s[k]===null||s[k]===''||typeof s[k]==='string'&&!String(s[k]).trim());

const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function publicSettings(s:Settings) {
  const {managerDiscountLimit,waitersCanSettle,firstTimeCodCap,acceptAlertMinutes,legalApproved,posIntegrationEnabled,escposEnabled,otpEnabled,notificationsEnabled,couponsEnabled,regionalLanguagesEnabled,...details}=s;
  return details;
}
const admin=(u:User|null)=>u?.role==='owner'||u?.role==='manager';
async function commit(env:Env,req:Request,user:User,revision:number,statements:Statement[],action:string,kind:string,key:string,before:unknown,after:unknown) {
  const device=(req.headers.get('User-Agent')||'').slice(0,200);
  await env.DB.batch([catalogGuard(env,revision),...statements,
    query(env,'INSERT INTO audit_log(actor_id,actor_name,role,action,entity_type,entity_id,before_json,after_json,device) VALUES(?,?,?,?,?,?,?,?,?)',user.id,user.name,user.role,action,kind,key,JSON.stringify(before),JSON.stringify(after),device),
    env.DB.prepare("UPDATE settings SET revision=revision+1 WHERE store_id='solapur'")]);
}
function pickId(v:unknown){return v?id(v):crypto.randomUUID();}
function findItem(catalog:Catalog,key:string){return catalog.categories.flatMap(c=>c.items).find(i=>i.id===key);}
function packOptions(env:Env,kind:'item'|'group',key:string,options:Variant[]):Statement[]{
  const table=kind==='item'?'item_variants':'modifiers',column=kind==='item'?'item_id':'group_id';
  const statements=[query(env,'DELETE FROM '+table+' WHERE '+column+'=?',key)];
  if(options.length) {
    const data=options.map(o=>({...o,price:Math.round(o.price*100)}));
    statements.push(query(env,`INSERT INTO ${table}(id,${column},label,price,sort_order)
      SELECT json_extract(value,'$.id'),?,json_extract(value,'$.label'),json_extract(value,'$.price'),CAST(key AS INTEGER) FROM json_each(?)`,key,JSON.stringify(data)));
  }
  return statements;
}
function groupLinks(env:Env,kind:'category'|'item',key:string,links:string[],byGroup:boolean):Statement[] {
  const table=kind+'_modifier_groups',col=kind+'_id',fixed=byGroup?'group_id':col,other=byGroup?col:'group_id';
  return [query(env,'DELETE FROM '+table+' WHERE '+fixed+'=?',key),
    query(env,'INSERT INTO '+table+'('+fixed+','+other+') SELECT ?,value FROM json_each(?)',key,JSON.stringify(links))];
}
function verifyLinks(v:string[],allowed:string[],label:string){if(v.some(i=>!allowed.includes(i)))fail('Unknown '+label+'.');}
async function catalogMutation(req:Request,env:Env,user:User,path:string,b:Dict,c:Catalog):Promise<Response> {
  const save=(rows:Statement[],action:string,type:string,key:string,before:unknown,after:unknown)=>
    commit(env,req,user,c.revision,rows,action,type,key,before,after);
  if(path==='settings'){
    for(const k of Object.keys(b)) if(!Object.hasOwn(c.settings,k))fail('Unknown setting: '+k+'.');
    if(('onlineOrderingEnabled' in b||'legalApproved' in b) && user.role!=='owner')return json({error:'Only the owner can approve launch settings.'},403);
    const next={...c.settings,...b} as Settings;
    if('gstin' in b && !('taxMode' in b) && !c.settings.gstin && next.gstin)next.taxMode='A';
    validateSettings(next,pilotSimulation(env));
    await save([query(env,"UPDATE settings SET data=? WHERE store_id='solapur'",JSON.stringify(next)),query(env,"UPDATE stores SET name=? WHERE id='solapur'",next.cafeName)],'settings.update','store','solapur',c.settings,next);
    return json({settings:next,launchMissing:launchMissing(next)});
  }
  if(path==='catalog/availability'){
    const key=id(b.id),item=findItem(c,key);if(!item)return json({error:'Item not found.'},404);
    const availableNow=bool(b.availableNow);
    await save([query(env,'UPDATE items SET available_now=? WHERE id=?',Number(availableNow),key)],'item.availability','item',key,{availableNow:item.availableNow},{availableNow});
    return json({id:key,availableNow});
  }
  if(path==='catalog/categories'){
    const key=pickId(b.id),current=c.categories.find(r=>r.id===key);
    const next={id:key,name:str(b.name??current?.name),station:values(b.station??current?.station??'Kitchen',stations),
      sortOrder:integer(b.sortOrder??current?.sortOrder??c.categories.length+1,0,99999,'sort order'),visible:bool(b.visible??current?.visible??true),image:imagePath(b.image??current?.image??'')};
    await save([query(env,`INSERT INTO categories(id,name,station,sort_order,visible,image) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,station=excluded.station,sort_order=excluded.sort_order,visible=excluded.visible,image=excluded.image`,key,next.name,next.station,next.sortOrder,Number(next.visible),next.image)],'category.save','category',key,current?{name:current.name,station:current.station,sortOrder:current.sortOrder,visible:current.visible,image:current.image}:null,next);
    return json({category:next});
  }
  if(path==='catalog/reorder'){
    const order=ids(b.ids),before=c.categories.map(x=>x.id);verifyLinks(order,before,'category');
    if(order.length!==before.length)fail('Include every category in the new order.');
    await save([query(env,'UPDATE categories SET sort_order=(SELECT CAST(key AS INTEGER)+1 FROM json_each(?) j WHERE j.value=categories.id)',JSON.stringify(order))],'categories.reorder','store','solapur',before,order);
    return json({ids:order});
  }
  if(path==='catalog/items'){
    const key=pickId(b.id),current=findItem(c,key),categoryId=id(b.categoryId??current?.categoryId);
    if(!c.categories.some(x=>x.id===categoryId))fail('Choose an existing category.');
    const variants=choices(b.variants??current?.variants??[]),tags=list(b.tags??current?.tags??[],8).map(t=>str(t,40));
    const groupIds=ids(b.modifierGroupIds??current?.modifierGroupIds??[]);
    verifyLinks(groupIds,c.modifierGroups.map(g=>g.id),'modifier group');
    const next={id:key,categoryId,name:str(b.name??current?.name),description:str(b.description??current?.description??'',500,false),image:imagePath(b.image??current?.image??''),diet:values(b.diet??current?.diet??'Veg',['Veg','Egg','Non-veg']),
      basePrice:paise(b.basePrice??current?.basePrice)/100,active:bool(b.active??current?.active??true),availableNow:bool(b.availableNow??current?.availableNow??true),
      sortOrder:integer(b.sortOrder??current?.sortOrder??100,0,99999,'sort order'),tags,variants,modifierGroupIds:groupIds};
    const sql=`INSERT INTO items(id,category_id,name,description,image,diet,base_price,active,available_now,sort_order,tags) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET category_id=excluded.category_id,name=excluded.name,description=excluded.description,image=excluded.image,diet=excluded.diet,base_price=excluded.base_price,active=excluded.active,available_now=excluded.available_now,sort_order=excluded.sort_order,tags=excluded.tags`;
    await save([query(env,sql,key,categoryId,next.name,next.description,next.image,next.diet,Math.round(next.basePrice*100),Number(next.active),Number(next.availableNow),next.sortOrder,JSON.stringify(tags)),
      ...packOptions(env,'item',key,variants),...groupLinks(env,'item',key,groupIds,false)],'item.save','item',key,current?{...current,modifierGroups:undefined}:null,next);
    return json({item:next});
  }
  if(path==='catalog/modifier-groups'){
    const key=pickId(b.id),current=c.modifierGroups.find(g=>g.id===key);
    const opts=choices(b.modifiers??current?.modifiers??[]),min=integer(b.min??current?.min??0,0,40,'minimum choices'),max=integer(b.max??current?.max??1,min,opts.length,'maximum choices');
    const name=str(b.name??current?.name),catIds=ids(b.categoryIds??current?.categoryIds??[]),itemIds=ids(b.itemIds??current?.itemIds??[]);
    verifyLinks(catIds,c.categories.map(cat=>cat.id),'category');verifyLinks(itemIds,c.categories.flatMap(cat=>cat.items.map(i=>i.id)),'item');
    const next={id:key,name,min,max,categoryIds:catIds,itemIds,modifiers:opts};
    await save([query(env,'INSERT INTO modifier_groups VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,min_selections=excluded.min_selections,max_selections=excluded.max_selections',key,name,min,max),
      ...packOptions(env,'group',key,opts),...groupLinks(env,'category',key,catIds,true),...groupLinks(env,'item',key,itemIds,true)],'modifier_group.save','modifier_group',key,current??null,next);
    return json({group:next});
  }
  if(path==='catalog/bulk-price'){
    const key=id(b.categoryId),category=c.categories.find(cat=>cat.id===key);if(!category)return json({error:'Category not found.'},404);
    const mode=values(b.mode,['percent','fixed']),delta=num(b.value,mode==='percent'?-100:-100000,mode==='percent'?1000:100000);
    const change=(kind:string,o:{id:string;name:string;price:number})=>{
      const after=Math.round((mode==='fixed'?o.price+delta:o.price*(1+delta/100))*100)/100;paise(after);
      return {kind,id:o.id,name:o.name,before:o.price,after};
    };
    const changes=category.items.flatMap(i=>[change('item',{...i,price:i.basePrice}),...i.variants.map(v=>change('variant',{...v,name:i.name+' · '+v.label}))]);
    const token=[c.revision,key,mode,delta].join(':');
    if(b.apply!==true)return json({changes,previewToken:token});
    if(b.previewToken!==token)return json({error:'Menu changed. Preview this update again.'},409);
    const updates=(kind:string)=>JSON.stringify(changes.filter(x=>x.kind===kind).map(x=>({id:x.id,price:Math.round(x.after*100)})));
    const prices=(table:string,col:string,payload:string)=>query(env,`WITH changes(id,price) AS (SELECT json_extract(value,'$.id'),json_extract(value,'$.price') FROM json_each(?)) UPDATE ${table} SET ${col}=(SELECT price FROM changes WHERE changes.id=${table}.id) WHERE id IN(SELECT id FROM changes)`,payload);
    await save([prices('items','base_price',updates('item')),prices('item_variants','price',updates('variant'))],'price.bulk','category',key,changes.map(x=>({id:x.id,price:x.before})),changes.map(x=>({id:x.id,price:x.after})));
    return json({changes,applied:true});
  }
  return json({error:'Unknown catalog operation.'},404);
}

const paths=new Set(['settings','catalog/availability','catalog/categories','catalog/reorder','catalog/items','catalog/modifier-groups','catalog/bulk-price','catalog/image','catalog']);
export async function catalogApi(req:Request,env:Env,user:User|null):Promise<Response|null>{
  const url=new URL(req.url),prefix='/ops/api/';
  if(!url.pathname.startsWith(prefix))return null;
  const path=url.pathname.slice(prefix.length);
  if(/^catalog\/images\/[a-zA-Z0-9_-]+\.webp$/.test(path)){
    if(req.method!=='GET')return json({error:'Use GET.'},405);
    const row=await query(env,'SELECT data FROM catalog_images WHERE id=?',path.split('/')[2].slice(0,-5)).first<{data:ArrayBuffer|number[]}>();
    return row?new Response(new Uint8Array(row.data as ArrayBuffer),{headers:{'Content-Type':'image/webp','Cache-Control':'public,max-age=31536000,immutable','X-Content-Type-Options':'nosniff'}}):json({error:'Image not found.'},404);
  }
  if(!paths.has(path))return null;
  if(req.method==='GET'&&path==='catalog'){
    const all=url.searchParams.get('all')==='1';
    if(all&&!admin(user))return json({error:'Manager access required.'},403);
    const c=await getCatalog(env,all);
    if(all)return json(c);
    const settings=publicSettings(c.settings);
    return json({...c,settings:user?.role==='waiter'?{...settings,waitersCanSettle:c.settings.waitersCanSettle}:settings});
  }
  if(req.method==='GET'&&path==='settings'){
    const s=await getSettings(env);return json(admin(user)?{settings:s,launchMissing:launchMissing(s)}:{settings:publicSettings(s)});
  }
  if(req.method!=='POST')return json({error:'Unsupported method.'},405);
  if(!user || !(admin(user)||user.role==='kitchen'&&path==='catalog/availability'))return json({error:'Staff access denied.'},403);
  const origin=req.headers.get('Origin');
  if(origin&&origin!==url.origin)return json({error:'Request origin mismatch.'},403);
  try{
    if(path==='catalog/image'){
      if(req.headers.get('Content-Type')?.split(';')[0]!=='image/webp')return json({error:'Upload a WebP image.'},415);
      if(Number(req.headers.get('Content-Length'))>600000)return json({error:'Image exceeds 600 KB.'},413);
      const reader=req.body?.getReader();if(!reader)fail('Missing image.');
      const chunks:Uint8Array[]=[];let length=0;
      for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>600000){await reader.cancel();return json({error:'Image exceeds 600 KB.'},413);}chunks.push(value);}
      const bytes=new Uint8Array(length);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}
      const formats=new TextDecoder('ascii');if(length<24||formats.decode(bytes.slice(0,4))!=='RIFF'||formats.decode(bytes.slice(8,12))!=='WEBP')fail('Invalid WebP image.');
      const key=crypto.randomUUID(),image='/ops/api/catalog/images/'+key+'.webp';
      const current=await env.DB.prepare("SELECT revision FROM settings WHERE store_id='solapur'").first<{revision:number}>();
      await commit(env,req,user,current!.revision,[query(env,'INSERT INTO catalog_images VALUES(?,?)',key,bytes.buffer)],'image.upload','catalog_image',key,null,{bytes:length});
      return json({url:image},201);
    }
    if(!req.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return json({error:'Send JSON.'},415);
    if(Number(req.headers.get('Content-Length'))>100000)return json({error:'Request too large.'},413);
    let payload:unknown;try{payload=await req.json();}catch{fail('Invalid JSON.');}
    const c=await getCatalog(env,true);
    return await catalogMutation(req,env,user,path,map(payload),c);
  }catch(error){
    const message=error instanceof Error?error.message:'';
    if(error instanceof InputError)return json({error:message},400);
    if(/revision>0|UNIQUE constraint|FOREIGN KEY constraint/i.test(message))return json({error:'The catalog changed or the identifier is already in use. Refresh and retry.'},409);
    throw error;
  }
}

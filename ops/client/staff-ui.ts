export const app=document.querySelector<HTMLElement>('#staff-app')!;
export const portal=app.dataset.portal!,tab=app.dataset.tab!,staffId=app.dataset.id!,role=app.dataset.role!;
export const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
export const h=(value:unknown)=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
export const money=(n:unknown)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2,minimumFractionDigits:0}).format(Number(n)||0);
export const title=(s:unknown)=>String(s??'').replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,v=>v.toUpperCase());
export const istDay=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
export function stamp(value:unknown){
 const raw=String(value??'').trim();
 const date=/^\d+$/.test(raw)?new Date(Number(raw)):new Date(raw.includes('T')?raw:raw.replace(' ','T')+(raw.endsWith('Z')?'':'Z'));
 return Number.isFinite(date.getTime())?date.toLocaleString('en-IN',{timeZone:'Asia/Kolkata',month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
}
export const age=(v:string)=>Math.max(0,Math.floor((Date.now()-new Date(v).getTime())/60000))||0;
export const option=(value:unknown,label:unknown,selected:unknown='')=>`<option value="${h(value)}" ${String(value)===String(selected)?'selected':''}>${h(label)}</option>`;
export const btn=(action:string,text:string,id:unknown='',primary=false)=>`<button type="button" data-action="${h(action)}" data-key="${h(id)}" ${primary?'class="primary"':''}>${h(text)}</button>`;
export const metric=(label:string,value:unknown)=>`<div class="metric"><small>${h(label)}</small><strong>${h(value)}</strong></div>`;
export const blank=(text:string)=>`<p class="blank">${h(text)}</p>`;
export const field=(key:string,label:string,type='text',val:unknown='',attrs='')=>`<label>${h(label)}<input type="${h(type)}" name="${h(key)}" value="${h(val)}" ${attrs}></label>`;
export const sel=(key:string,label:string,choices:string[],val:unknown='')=>`<label>${h(label)}<select name="${h(key)}">${choices.map(x=>option(x,title(x),val)).join('')}</select></label>`;
export const check=(name:string,label:string,value:boolean)=>`<label class="checks"><input type="checkbox" name="${h(name)}" ${value?'checked':''}>${h(label)}</label>`;
export function modal(title:string,html:string){$('dialog-title').textContent=title;$('staff-detail').innerHTML=html;$('staff-dialog-error').textContent='';const d=$<HTMLDialogElement>('staff-dialog');if(!d.open)d.showModal();}
export function close(){const d=$<HTMLDialogElement>('staff-dialog');if(d.open)d.close();}
export function note(text:string){$('staff-alert').textContent=text;}
export function reportError(err:unknown){const el=$<HTMLDialogElement>('staff-dialog').open?$('staff-dialog-error'):$('staff-alert');el.textContent=err instanceof Error?err.message:String(err);}
export async function api<T=Record<string,unknown>>(url:string,body?:unknown,method=body===undefined?'GET':'POST'):Promise<T>{
 const resp=await fetch('/ops/api/'+url,{method,cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await resp.json().catch(()=>({error:'The server could not complete this request.'}));
 if(resp.status===401){location.reload();throw new Error('Sign in again to continue.');}
 if(!resp.ok)throw new Error(result.error||result.message||'Request failed.');return result;
}
export type Setting=string|number|boolean|null|Record<string,unknown>|unknown[];
export type Settings=Record<string,Setting>;
export interface Modifier{ id:string;label:string;price:number }
export interface Group{id:string;name:string;min:number;max:number;modifiers:Modifier[];itemIds?:string[];categoryIds?:string[]}
export interface Item{id:string;name:string;description:string;image:string;categoryId:string;diet:string;basePrice:number;availableNow:boolean;active:boolean;sortOrder:number;tags:string[];variants:Modifier[];modifierGroups:Group[]}
export interface Category{id:string;name:string;station:string;sortOrder:number;visible:boolean;items:Item[]}
export interface Catalog{categories:Category[];modifierGroups:Group[];settings:Settings}
export interface Line{id:string;itemId:string;name:string;quantity:number;unitPrice:number;lineTotal:number;variant?:string;variantLabel?:string;modifiers?:Array<string|{label?:string;name?:string}>;note?:string;seat?:number;status:string}
export interface Payment{mode:string;amount:number;utr?:string;status?:string}
export interface Order{id:string;number:string;channel:string;status:string;name:string;phone:string;address?:Record<string,string|number>;createdAt:string;paymentMode:string;paymentStatus:string;total:number;subtotal:number;packaging:number;deliveryFee:number;discount:number;taxable:number;cgst:number;sgst:number;roundOff:number;tableId?:string;tableNumber?:string;waiterId?:string;waiterName?:string;riderId?:string;guests?:number;notes?:string;items:Line[];payments?:Payment[];timeline?:Array<{status:string;at:string;actor?:string;reason?:string}>;audit?:Array<{action:string;created_at:string}>;invoiceNumber?:string;taxMode?:string;upiUrl?:string;token?:string;itemCount?:number;distanceKm?:number;prepMinutes?:number}
export interface Ticket{orderStatus:string;id:string;number:string;orderId:string;orderNumber:string;channel:string;station:string;tableNumber?:string;waiterName?:string;createdAt:string;items:Line[];status?:string}
export interface Table{id:string;number:string;area:string;seats:number;status:string;orderId?:string;guests?:number;waiterName?:string;waiterId?:string;total?:number;createdAt?:string;readyCount?:number}
export interface Staff{id:string;name:string;username:string;role:string;active:boolean;phone:string;totpEnabled:boolean}
export const state={orders:[] as Order[],kots:[] as Ticket[],tables:[] as Table[],staff:[] as Staff[],catalog:{categories:[],modifierGroups:[],settings:{}} as Catalog,settings:{} as Settings};
export function catalogItems(){return state.catalog.categories.flatMap(c=>c.items);}
export function safePhone(value:unknown){return String(value??'').replace(/[^\d+]/g,'');}
export function totals(o:Order){return [['Items',o.subtotal],['Packaging',o.packaging],['Delivery',o.deliveryFee],['Discount',-Number(o.discount)],['Taxable value',o.taxable],['CGST',o.cgst],['SGST',o.sgst],['Round-off',o.roundOff],['Grand total',o.total]].filter(([k,v])=>v||k==='Grand total'||k==='Items').map(([k,v])=>`<div class="line"><span>${k}</span><strong>${money(v)}</strong></div>`).join('');}
export function lineText(i:Line){const mods=i.modifiers?.map(m=>typeof m==='string'?m:m.label||m.name).filter(Boolean);return [i.variantLabel||i.variant,...(mods||[]),i.seat?'Seat '+i.seat:''].filter(Boolean).map(h).join(' · ');}

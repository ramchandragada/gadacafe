import type {User,Env} from './types';
import {authApi,currentUser,loginPage,testSignInEnabled} from './auth';
import {catalogApi,getCatalog} from './catalog';
import {ordersApi} from './orders';
import {backupApi} from './backup';
import {managementApi} from './management';
import {customersApi} from './customers';
import {updates} from './updates';
import {staffPage} from './staff';
import {customerPage} from './customer';
const problem=(error:string,status:number)=>Response.json({error},{status,headers:{'cache-control':'no-store'}});
export async function routeApi(req:Request,env:Env):Promise<Response>{
 const url=new URL(req.url);
 if(!['GET','HEAD'].includes(req.method)){
  const origin=req.headers.get('origin');
  if(origin&&origin!==url.origin)return problem('Use the cafe site for this request.',403);
  if(Number(req.headers.get('content-length')||0)>262144)return problem('Request is too large.',413);
 }
 try{
  const user=await currentUser(req,env);
  if(url.pathname==='/ops/api/updates'&&req.method==='GET')return updates(req,env,user);
  for(const handler of [authApi,catalogApi,managementApi,customersApi,backupApi,ordersApi]){
   const handled=await handler(req,env,user);if(handled)return handled;
  }
  return problem('Unknown operation.',404);
 }catch(e){const ref=crypto.randomUUID();console.error('Operations request failed',ref,e instanceof Error?e.name:'Error');return problem('Request could not be completed. Reference '+ref,500);}
}
const portals:Record<string,string[]>={admin:['owner','manager'],waiter:['waiter','manager','owner'],kitchen:['kitchen','manager','owner'],rider:['rider']};
export type Screen={title:string;body:string;status:number;staff?:boolean};
export async function operationalPage(req:Request,env:Env):Promise<Screen|null>{
 const p=new URL(req.url).pathname;
 const area=p.split('/')[1];
 if(Object.hasOwn(portals,area)){
  const user:User|null=await currentUser(req,env);
  if(!user)return {title:'GADA staff sign-in',body:loginPage(p,testSignInEnabled(req,env)),status:200,staff:true};
  if(!portals[area].includes(user.role))return {title:'Workspace access',body:'<main class="wrap section"><h1>Choose your workspace</h1><p>This area requires a different staff role.</p><a href="/'+(user.role==='owner'||user.role==='manager'?'admin':user.role)+'">Open my workspace</a></main>',status:403,staff:true};
  const body=staffPage(p,user);return body?{body,title:'GADA staff workspace',status:200,staff:true}:null;
 }
 const body=customerPage(p,p==='/order'?await getCatalog(env):undefined);
 return body?{body,title:p==='/order'?'Order online':p==='/checkout'?'Checkout':p.startsWith('/track/')?'Order tracking':'Receipt',status:200}:null;
}

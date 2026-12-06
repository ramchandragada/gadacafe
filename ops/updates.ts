import type {Env,User} from './types';
import {currentUser} from './auth';
// Only version markers travel over the event stream. API reads reapply role and ownership checks.
export async function updates(req:Request,env:Env,user:User|null){
 const token=new URL(req.url).searchParams.get('token');
 if(!user&&!token)return Response.json({error:'Staff sign-in or a tracking link is required.'},{status:401});
 const stamp=async()=>{
  if(token){const row=await env.DB.prepare('SELECT version FROM orders WHERE token=?').bind(token).first<{version:number}>();return row?String(row.version):null;}
  if(!(await currentUser(req,env)))return null;
  const row=await env.DB.prepare('SELECT MAX(id) AS version FROM audit_log').first<{version:number|null}>();return String(row?.version||0);
 };
 let last=await stamp();if(last===null)return Response.json({error:'Tracking link or session has expired.'},{status:404});
 const encoder=new TextEncoder();let ticks=0,stopped=false;
 const stream=new ReadableStream<Uint8Array>({
  start(c){c.enqueue(encoder.encode('retry: 2500\n: connected\n\n'));},
  async pull(c){
   await new Promise(resolve=>setTimeout(resolve,2000));
   if(stopped)return;
   if(req.signal.aborted||++ticks>=15){c.close();return;}
   try{const next=await stamp();if(stopped)return;if(next===null){c.close();return;}
    c.enqueue(encoder.encode(next!==last?'event: refresh\ndata: {}\n\n':': heartbeat\n\n'));last=next;
   }catch{if(!stopped)c.close();}
  },cancel(){stopped=true;}
 });
 return new Response(stream,{headers:{'content-type':'text/event-stream','cache-control':'no-store','x-accel-buffering':'no','referrer-policy':'no-referrer'}});
}

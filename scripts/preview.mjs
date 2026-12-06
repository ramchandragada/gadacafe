import http from 'node:http';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import { openLocalDatabase } from './local-db.mjs';
import worker from '../dist/server/index.js';

const args=process.argv.slice(2);
const option=(key,fallback)=>args.includes(key)?args[args.indexOf(key)+1]:fallback;
const port=Number(option('--port',process.env.PORT || 4173));
const host=option('--host','127.0.0.1');
const {DB}=openLocalDatabase(process.env.GADA_LOCAL_DB || resolve('.sites-runtime/restaurant-operations.sqlite'));
const env={DB};
for (const [key,value] of Object.entries(process.env)) {
  if (key.startsWith('OPS_') || ['PILOT_BOOTSTRAP_SECRET','PILOT_SIMULATION','OPERATIONS_PILOT','PRIVATE_SCHEDULE_HOST'].includes(key)) env[key]=value;
}
const service=http.createServer(async(req,res)=>{
  try {
    const address=new URL(req.url, 'http://'+req.headers.host);
    const abort=new AbortController();
    res.once('close',()=>abort.abort());
    const request=new Request(address,{method:req.method,headers:req.headers,signal:abort.signal,
      ...(!['GET','HEAD'].includes(req.method)?{body:Readable.toWeb(req),duplex:'half'}:{})});
    const result=await worker.fetch(request,env,{waitUntil(promise){Promise.resolve(promise).catch(()=>console.error('Background task failed'));}});
    const headers=Object.fromEntries(result.headers);
    const cookies=result.headers.getSetCookie();
    if(cookies.length)headers['set-cookie']=cookies;
    res.writeHead(result.status,headers);
    if(result.body) Readable.fromWeb(result.body).on('error',()=>res.destroy()).pipe(res);
    else res.end();
  }catch{
    if(!res.headersSent)res.writeHead(500);
    res.end('Server error');
  }
});
service.listen(port,host,()=>console.log('Local operations preview listening on '+host+':'+service.address().port));

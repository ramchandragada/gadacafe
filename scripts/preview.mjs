import http from 'node:http';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../dist/server/index.js';
const sqlite=new DatabaseSync('/tmp/gada-preview.sqlite');sqlite.exec(fs.readFileSync('drizzle/0000_bookings.sql','utf8'));
function prepare(sql,params=[]){const st=sqlite.prepare(sql);return {bind:(...args)=>prepare(sql,args),first:()=>st.get(...params),all:()=>({results:st.all(...params)}),run:()=>({meta:st.run(...params)})};}
http.createServer(async(req,res)=>{try{let chunks=[];for await(const c of req)chunks.push(c);const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined}),{DB:{prepare,batch:async statements=>{sqlite.exec('BEGIN');try{const result=statements.map(s=>s.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}}});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch(e){console.error(e);res.writeHead(500);res.end('Server error');}}).listen(Number(process.argv[process.argv.indexOf('--port')+1])||4173,'0.0.0.0');

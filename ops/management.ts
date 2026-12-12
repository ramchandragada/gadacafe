import type {Env,User} from './types';
import {backupHealth} from './backup';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store'}});
const today=()=>new Date(Date.now()+19800000).toISOString().slice(0,10);
function validDate(v:string){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function range(date:string,cutoff:string,days:number){return new Date(Date.parse(date+'T'+cutoff+':00+05:30')+days*86400000).toISOString();}
function csvCell(value:unknown){
 let s=String(value??'');if (/^[=+@\t\r]/.test(s)||/^-[^\d]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export async function managementApi(req:Request,env:Env,user:User|null):Promise<Response|null>{
 const u=new URL(req.url),p=u.pathname.slice('/ops/api'.length),db=env.DB;
 if(!/^\/(report|reservations|health|audit|practice-cleanup)(\/|$)/.test(p))return null;
 if(!user)return json({error:'Staff sign-in required.'},401);
 if(!['owner','manager'].includes(user.role))return json({error:'Manager access required.'},403);
 // Permit an operator to remove exactly one explicitly marked rehearsal on the isolated pilot.
 if(p==='/practice-cleanup'&&req.method==='POST'){
  if(env.OPERATIONS_PILOT!=='1'||env.PILOT_SIMULATION!=='1')return json({error:'Pilot only.'},403);
  const {key}=await req.json() as {key:string};
  if(typeof key!=='string'||!/^rehearsal-[0-9a-f-]{36}$/.test(key))return json({error:'Invalid rehearsal identifier.'},400);
  const row=await db.prepare('SELECT id,phone,number FROM orders WHERE request_key=? AND notes=?').bind(key,key).first<{id:string;phone:string;number:string}>();
  if(!row)return json({removed:false});
  const statements=[
   db.prepare("UPDATE dining_tables SET status='free',order_id=NULL WHERE order_id=?").bind(row.id),
   db.prepare('DELETE FROM orders WHERE id=? AND request_key=? AND notes=?').bind(row.id,key,key),
   db.prepare("INSERT INTO audit_log(actor_id,actor_name,role,action,entity_type,entity_id,before_json,after_json) SELECT ?,?,?,'practice.removed','order',?,?,NULL WHERE changes()=1").bind(user.id,user.name,user.role,row.id,JSON.stringify({number:row.number})),
  ];
  if(row.phone)statements.push(db.prepare("DELETE FROM customers WHERE phone=? AND name='Operations rehearsal' AND blocked=0 AND NOT EXISTS(SELECT 1 FROM orders WHERE phone=?)").bind(row.phone,row.phone));
  await db.batch(statements);return json({removed:true});
 }
 if(p==='/reservations/pickups'&&req.method==='GET'){
  const {results}=await db.prepare(`SELECT id,printf('GC-%04d',id) number,name,phone,day,slot,note,value,status,items,created
    FROM gada_bookings WHERE type='Takeaway' AND (status IN ('New','Confirmed') OR day=?)
    ORDER BY day,slot,id`).bind(today()).all();
  return json({bookings:results.map(row=>({...row,items:JSON.parse(String(row.items))}))});
 }
 if(p==='/reservations'&&req.method==='GET'){
  const day=u.searchParams.get('date')||today();if(!validDate(day))return json({error:'Invalid date.'},400);
  const {results}=await db.prepare("SELECT id,printf('GC-%04d',id) number,name,phone,type,day,slot,guests,note,value,status,items FROM gada_bookings WHERE day=? ORDER BY id DESC").bind(day).all();
  return json({day,bookings:results.map(r=>({...r,items:JSON.parse(String(r.items))}))});
 }
 if(/^\/reservations\/\d+$/.test(p)&&req.method==='PATCH'){
  const id=Number(p.split('/').pop());const {status}=await req.json() as {status:string};
  const row=await db.prepare('SELECT status,type FROM gada_bookings WHERE id=?').bind(id).first();
  if(!row)return json({error:'Reservation not found.'},404);
  if(!['New','Confirmed','Seated/Picked up','Cancelled',...(row.type==='Dine-in'?['No-show']:[])].includes(status))return json({error:'Unknown reservation status.'},400);
  const [result]=await db.batch([db.prepare('UPDATE gada_bookings SET status=? WHERE id=? AND status=?').bind(status,id,row.status),db.prepare("INSERT INTO audit_log(actor_id,actor_name,role,action,entity_type,entity_id,before_json,after_json,device,created_at) SELECT ?,?,?,'reservation.status','reservation',?,?,?,?,? WHERE changes()=1").bind(user.id,user.name,user.role,String(id),JSON.stringify({status:row.status}),JSON.stringify({status}),'staff',new Date().toISOString())]);
  return result.meta.changes?json({ok:true}):json({error:'Changed by another staff member. Refresh and retry.'},409);
 }
 if(p==='/audit'&&req.method==='GET'){
  const term=(u.searchParams.get('action')||'').slice(0,80),actor=(u.searchParams.get('actor')||'').slice(0,80);
  const {results}=await db.prepare("SELECT * FROM audit_log WHERE (?='' OR action=?) AND (?='' OR actor_id=?) ORDER BY id DESC LIMIT 250").bind(term,term,actor,actor).all();
  return json({entries:results,audit:results});
 }
 if(p==='/health'&&req.method==='GET'){
  await db.prepare('SELECT 1').first();const backup=await backupHealth(env);return json({database:'Connected',realtime:'Server-sent events with polling fallback',lastBackup:backup.latest?JSON.stringify(backup.latest):'No verified snapshot yet',backup,time:new Date().toISOString()});
 }
 if(p==='/report'&&req.method==='GET'){
  const conf=await db.prepare("SELECT data FROM settings WHERE store_id='solapur'").first<{data:string}>();
  const cutoff=JSON.parse(conf?.data||'{}').businessDayCutoff||'00:00';
  const nowBusiness=new Date(Date.now()+19800000-(Number(cutoff.slice(0,2))*60+Number(cutoff.slice(3)))*60000).toISOString().slice(0,10);
  const from=u.searchParams.get('from')||nowBusiness,to=u.searchParams.get('to')||from;
  if(!validDate(from)||!validDate(to)||from>to||Date.parse(to)-Date.parse(from)>366*86400000)return json({error:'Select up to one year of valid business dates.'},400);
  const start=range(from,cutoff,0),end=range(to,cutoff,1);
  const where="o.created_at>=? AND o.created_at<? AND o.status NOT IN ('rejected','cancelled','merged')";
  const query=(sql:string)=>db.prepare(sql).bind(start,end);
  const [orders,payments,channels,items,late,voids,ratings]=await db.batch([
   query('SELECT COUNT(*) orders, COALESCE(SUM(total),0)/100.0 grandTotal, COALESCE(SUM(taxable),0)/100.0 taxable,COALESCE(SUM(cgst),0)/100.0 cgst,COALESCE(SUM(sgst),0)/100.0 sgst,COALESCE(SUM(discount),0)/100.0 discount FROM orders o WHERE '+where),
   query("SELECT COALESCE(SUM(CASE WHEN mode='cash' AND verified_by IS NOT NULL THEN amount ELSE 0 END),0)/100.0 cash, COALESCE(SUM(CASE WHEN mode='upi' AND verified_by IS NOT NULL THEN amount ELSE 0 END),0)/100.0 upi, COALESCE(SUM(CASE WHEN verified_by IS NULL THEN amount ELSE 0 END),0)/100.0 pending FROM payments p JOIN orders o ON o.id=p.order_id WHERE "+where),
   query('SELECT channel,COUNT(*) count,SUM(total)/100.0 total FROM orders o WHERE '+where+' GROUP BY channel'),
   query("SELECT i.name,SUM(quantity) quantity,SUM(line_total)/100.0 total FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.status!='voided' AND "+where+' GROUP BY i.item_id,i.name ORDER BY quantity DESC'),
   query("SELECT status,COUNT(*) count FROM orders o WHERE created_at>=? AND created_at<? GROUP BY status"),
   query("SELECT status,cancel_reason reason,COUNT(*) count FROM orders WHERE created_at>=? AND created_at<? AND status IN ('rejected','cancelled') GROUP BY status,cancel_reason"),
   query("SELECT rating,COUNT(*) count FROM order_feedback WHERE created_at>=? AND created_at<? GROUP BY rating")]);
  const sums=payments.results[0]; const totals={...orders.results[0],...sums,paid:Number(sums.cash)+Number(sums.upi)};
  const data={from,to,totals,byChannel:channels.results,byItem:items.results,byStatus:late.results,cancellations:voids.results,feedback:ratings.results};
  if(u.searchParams.get('format')==='csv'){
   const rows:unknown[][]=[['From',from,'To',to],['Metric','Value'],...Object.entries(totals),[],['Channel','Orders','Total'],...channels.results.map(r=>[r.channel,r.count,r.total]),[],['Item','Quantity','Total'],...items.results.map(r=>[r.name,r.quantity,r.total])];
   return new Response('\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="gada-sales.csv"','cache-control':'no-store'}});
  }
  return json(data);
 }
 return json({error:'Unknown management operation.'},404);
}

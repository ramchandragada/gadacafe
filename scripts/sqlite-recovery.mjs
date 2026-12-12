import { backup, DatabaseSync } from 'node:sqlite';
import { chmod, link, mkdir, mkdtemp, rm, access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function verifySnapshot(file) {
  const db=new DatabaseSync(file,{readOnly:true});
  try {
    const check=db.prepare('PRAGMA integrity_check').all();
    if(check.length!==1 || check[0].integrity_check!=='ok')throw new Error('Integrity check failed');
    if(db.prepare('PRAGMA foreign_key_check').all().length)throw new Error('Foreign key check failed');
    const hasBookings=db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='gada_bookings'").get();
    if(!hasBookings)throw new Error('Unrecognized database schema');
    return db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row=>row.name);
  }finally{db.close();}
}
export async function copyVerified(source,destination) {
  if(resolve(source)===resolve(destination))throw new Error('Source and destination must be different');
  await access(source);
  await mkdir(dirname(destination),{mode:0o700,recursive:true});
  const temp=await mkdtemp(join(dirname(destination),'.recovery-'));
  const intermediate=join(temp,'consistent.sqlite');
  const db=new DatabaseSync(source,{readOnly:true});
  try {
    await backup(db,intermediate);
    await chmod(intermediate,0o600);
    const tables=verifySnapshot(intermediate);
    // Publish atomically without replacing an existing snapshot or a live database.
    await link(intermediate,destination);
    return tables;
  }finally{db.close();await rm(temp,{recursive:true,force:true});}
}
if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const [command,source,destination]=process.argv.slice(2);
  if(!source||(!destination&&command!=='verify')||!['snapshot','restore','verify'].includes(command)){
    console.error('Usage: node scripts/sqlite-recovery.mjs snapshot|restore SOURCE NEW_DESTINATION, or verify SOURCE');
    process.exitCode=2;
  }else{
    const tables=command==='verify'?verifySnapshot(source):await copyVerified(source,destination);
    console.log('Verified '+tables.length+' tables. Integrity and foreign-key checks passed.');
  }
}

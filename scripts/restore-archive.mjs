import {readFile,mkdtemp,link,rm,mkdir,chmod} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {verifySnapshot} from './sqlite-recovery.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export async function restoreArchive(ciphertext,rawKey,destination){
 const magic=Buffer.from('GADA1'),bytes=Buffer.from(ciphertext);
 if(!bytes.subarray(0,5).equals(magic)||rawKey.length!==32)throw new Error('Expected a GADA1 encrypted archive and 32-byte key');
 const key=await crypto.subtle.importKey('raw',rawKey,'AES-GCM',false,['decrypt']);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(5,17),additionalData:magic},key,bytes.subarray(17));
 const archive=JSON.parse(new TextDecoder().decode(plain));
 if(archive.format!=='gada-d1-v1'||!archive.tables?.gada_bookings||!archive.tables.orders)throw new Error('Unexpected snapshot payload');
 const identifier=s=>'"'+s.replaceAll('"','""')+'"';
 await mkdir(dirname(destination),{recursive:true,mode:0o700});
 const temp=await mkdtemp(join(dirname(destination),'.restore-')),file=join(temp,'restore.sqlite');
 try {
  const db=new DatabaseSync(file,{enableForeignKeyConstraints:false});
  try {
   db.exec('BEGIN');
   for(const object of archive.schema.filter(s=>s.type==='table'))db.exec(object.sql);
   for(const [table,{columns,rows}] of Object.entries(archive.tables)){
    const insert=db.prepare('INSERT INTO '+identifier(table)+'('+columns.map(identifier).join(',')+') VALUES('+columns.map(()=>'?').join(',')+')');
    for(const row of rows)insert.run(...columns.map(k=>row[k]));
   }
   for(const type of ['index','view','trigger'])for(const object of archive.schema.filter(s=>s.type===type))db.exec(object.sql);
   db.exec('DELETE FROM sqlite_sequence');
   const sequence=db.prepare('INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)');
   for(const row of archive.sequences)sequence.run(row.name,row.seq);
   db.exec('COMMIT');
  }finally{db.close();}
  const tables=verifySnapshot(file);await chmod(file,0o600);await link(file,destination);return tables;
 }finally{await rm(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [input,destination]=process.argv.slice(2);if(!input||!destination)throw Error('Usage: BACKUP_KEY from secret manager; node scripts/restore-archive.mjs INPUT.bin NEW_OUTPUT.sqlite');
 const tables=await restoreArchive(await readFile(input),Buffer.from(process.env.BACKUP_KEY||'','base64'),destination);console.log('Restored '+tables.length+' tables and verified relational integrity.');
}

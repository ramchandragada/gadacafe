import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openLocalDatabase,migrate} from '../scripts/local-db.mjs';
import {copyVerified,verifySnapshot} from '../scripts/sqlite-recovery.mjs';

test('preserves existing booking numbers, rolls back failed batches and restores an independent snapshot',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'gada-restore-test-'));
  const live=join(dir,'source.sqlite'), snap=join(dir,'snapshot.sqlite'), restored=join(dir,'drill.sqlite');
  const {sqlite,DB}=openLocalDatabase(live);
  try{
    const insert=DB.prepare("INSERT INTO gada_bookings(request_key,name,phone,type,day,slot,guests,items,note,value,created) VALUES (?, 'Synthetic Guest','9000000000','Dine-in','2030-01-01','14:00',2,'[]','',0,0)");
    await insert.bind('example').run();
    migrate(sqlite);
    await assert.rejects(DB.batch([insert.bind('discard'),insert.bind('example')]));
    assert.equal(await DB.prepare('SELECT count(*) FROM gada_bookings').first('count(*)'),1);
    await copyVerified(live,snap);
    await insert.bind('newer').run();
    await copyVerified(snap,restored);
    assert.ok(verifySnapshot(restored).includes('gada_bookings'));
    const drill=new DatabaseSync(restored,{readOnly:true});
    try{
      assert.deepEqual(drill.prepare('SELECT id, request_key FROM gada_bookings').all().map(r=>({...r})),[{id:1,request_key:'example'}]);
    }finally{drill.close();}
    await assert.rejects(copyVerified(snap,live),{code:'EEXIST'});
    assert.equal(await DB.prepare('SELECT count(*) FROM gada_bookings').first('count(*)'),2);
  }finally{sqlite.close();await rm(dir,{recursive:true,force:true});}
});

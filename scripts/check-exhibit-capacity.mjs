// Exercise the upgrade on an isolated in-memory copy. No test account is
// created in the live store. Do not log file names, IDs, credentials or content.
import { mkdtempSync, rmSync, statSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { restorePreview, PreviewFiles } from '../src/server/previewStorage.ts';

export async function verifyCapacity(live, key) {
  const source=await live.load();
  if (!source) throw new Error('Missing demo snapshot');
  const dir=mkdtempSync(join(tmpdir(),'tts-isolated-'));
  try {
    const index=restorePreview(dir,source.bytes,key);
    const files=new Map();
    const snapshot={
      files:{
        async write(id,buf) { files.set(id,buf); },
        async remove(ids) { for (const id of ids) files.delete(id); },
        async read(id) { return files.get(id); }
      },
      async save(bytes){ this.bytes=bytes; }
    };
    const dbFile=join(dir,'contest.db');
    const db=new DatabaseSync(dbFile);
    try {
      if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok') throw new Error('Database check failed');
      const dbKiB=Math.ceil(statSync(dbFile).size/1024);
      const fileKiB=Math.ceil(readdirSync(dir,{recursive:true})
        .filter(n=>n.startsWith('media/') || n.endsWith('.enc'))
        .reduce((n,f)=>n+statSync(join(dir,f)).size,0)/1024);
      console.info('[Capacity] Existing DB KiB:',dbKiB,'inline file KiB:',fileKiB);
      if (dbKiB>4096) {
        try {
          const biggest=db.prepare("SELECT name, SUM(pgsize) AS bytes FROM dbstat GROUP BY name ORDER BY bytes DESC LIMIT 1").get();
          if (/^[a-z_]+$/.test(biggest.name)) console.info('[Capacity] Largest table:',biggest.name,Math.ceil(biggest.bytes/1024),'KiB');
        } catch { /* dbstat is optional */ }
      }
      db.exec("CREATE TABLE test_capacity_in_disposable_copy (id TEXT, val BLOB)");
      db.prepare('INSERT INTO test_capacity_in_disposable_copy VALUES (?, zeroblob(524288))').run(randomUUID());
    } finally { db.close(); }
    const staging = new PreviewFiles(snapshot,key,index);
    await staging.commit(dir,undefined,false);
    const check=mkdtempSync(join(dir,'check-'));
    const refs=restorePreview(check,snapshot.bytes,key);
    const restored=new PreviewFiles(snapshot,key,refs);
    if (!readFileSync(join(check,'contest.db')).equals(readFileSync(dbFile))) throw new Error('Database mismatch');
    for(const [name,ref] of Object.entries(refs)){
      if(files.has(ref.digest) && !(await restored.read(name)).equals(readFileSync(join(dir,name)))) {
        throw new Error('File mismatch');
      }
    }
    console.info('[Capacity] Verified isolated write, reload and inline file preservation.');
  } finally {rmSync(dir,{recursive:true,force:true});}
}

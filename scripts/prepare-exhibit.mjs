// Runs only in a configured project build, never via an HTTP request.
import { readFileSync, existsSync } from 'node:fs';
import { put, del } from '@vercel/blob';
import { isPublicExhibit } from '../src/server/contestMode.ts';
import { blobStorage, createBlobStorage, exhibitPath } from '../src/server/previewStorage.ts';
import { transferPath, sealOwner, openExhibit } from './exhibit-owner.mjs';

const publicKeyFile = new URL('./exhibit-public.txt',import.meta.url);
const ref = process.env.VERCEL_GIT_COMMIT_REF;
const sha = process.env.VERCEL_GIT_COMMIT_SHA;
const publish = process.env.VERCEL_ENV === 'production';
const prepare = process.env.VERCEL_ENV === 'preview' &&
  ref === 'codex/thanh-tra-khoi-tao-quan-tri-e0d9d76' && process.env.TT_DEMO_KEY && existsSync(publicKeyFile);

if (publish && (!isPublicExhibit() || !process.env.SESSION_SECRET)) {
  throw new Error('The exhibition requires independent server-side settings.');
}
if (prepare || publish) {
  const live = createBlobStorage(exhibitPath);
  if (!(await live.load())) {
    if (!/^[a-f0-9]{40}$/.test(sha || '')) throw new Error('Missing source revision.');
    const pub = readFileSync(publicKeyFile,'utf8').trim();
    const object = transferPath(pub,sha);
    const transfer = createBlobStorage(object);
    if (prepare) {
      const source = await blobStorage.load();
      if (!source) throw new Error('The private demonstration has not been initialized.');
      const sealed = sealOwner(source.bytes,Buffer.from(process.env.TT_DEMO_KEY,'hex'),pub,sha);
      await put(object,sealed,{access:'private',contentType:'application/octet-stream',
        addRandomSuffix:false,allowOverwrite:true,ttlDays:1});
      console.info('[Exhibit] One-time setup prepared. No cases, sessions or citizen accounts included.');
    } else {
      const imported = await openExhibit(live,transfer,Buffer.from(process.env.TT_PUBLIC_DEMO_KEY,'hex'),
        process.env.TT_CONTEST_IMPORT_KEY,sha);
      if (imported) {
        await del(object);
        console.info('[Exhibit] Active owner verified. Temporary setup removed.');
      }
    }
  }
  if (publish) {
    const {verifyCapacity} = await import('./check-exhibit-capacity.mjs');
    await verifyCapacity(live,Buffer.from(process.env.TT_PUBLIC_DEMO_KEY,'hex'));
    const {runPreview} = await import('../build/preview.mjs');
    const probe = async p => runPreview(new Request('https://example.invalid/api/'+p),blobStorage);
    const state = await (await probe('system/status')).json();
    if (!state.hasAdmin || !state.contestPreview || state.appEnv !== 'STAGING' ||
        (await probe('admin/users')).status !== 401) throw new Error('Exhibit access checks failed.');
    console.info('[Exhibit] Ready in simulation mode. Admin area requires sign in.');
  }
}

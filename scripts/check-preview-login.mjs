// A fresh private test file and synthetic identity, independent of the demo DB.
// Never print response bodies, identifiers, cookies, credentials or Blob URLs.
import { randomBytes, randomUUID } from 'node:crypto';
import { del, get, head } from '@vercel/blob';
import { createBlobStorage, ConcurrentEdit, runPreview } from '../build/preview.mjs';

const pathname = 'thanhtra-preview/checks/' + randomUUID() + '.enc';
const storage = createBlobStorage(pathname);
const password = 'Test8-' + randomUUID();
const exhibit = process.env.VERCEL_ENV === 'production';
if (exhibit) {
  const {freshExhibit} = await import('./exhibit-owner.mjs');
  const {hashPassword} = await import('../src/server/security.ts');
  const key = randomBytes(32);
  process.env.TT_PUBLIC_DEMO_KEY = key.toString('hex');
  await storage.save(freshExhibit(hashPassword(password),key));
} else {
  process.env.TT_DEMO_KEY = randomBytes(32).toString('hex');
  process.env.INITIAL_ADMIN_PASSWORD = password;
}
process.env.SESSION_SECRET = randomUUID();


async function call(path, payload, cookie) {
  const headers = { 'content-type':'application/json','x-requested-with':'ThanhTraSo-Client' };
  if (cookie) headers.cookie = cookie;
  const request = new Request('https://example.invalid/api/' + path, {
    method: payload ? 'POST' : 'GET', headers, body:payload && JSON.stringify(payload)
  });
  const res = await runPreview(request, storage);
  if (!res.ok) throw new Error('Preview check failed at ' + path + ' (' + res.status + ')');
  return res;
}

const staged = new Set();
const write = storage.files.write;
storage.files.write = async (id,bytes) => {
  await write(id,bytes);
  staged.add(id);
};
let created = exhibit;
try {
  await call('auth/bootstrap-status');
  created = true;
  const meta = await head(pathname);
  const download = await get(pathname,{access:'private',useCache:false});
  await download?.stream?.cancel();
  console.info('[Preview check] download and metadata ETags match:',meta.etag === download?.blob.etag);
  const login = await call('auth/staff-login', {
    identifier:'doquang', password
  });
  const cookie = login.headers.get('set-cookie')?.split(';')[0];
  const me = async () => (await call('auth/me', undefined, cookie)).json();
  if (!cookie || (await me()).user?.roleCode !== 'QUAN_TRI_VIEN') throw new Error('Session did not persist');
  try {
    await storage.save(randomBytes(64),meta.etag);
    throw new Error('An obsolete revision was accepted');
  } catch (err) {
    if (!(err instanceof ConcurrentEdit)) throw err;
  }
  const form = new FormData();
  const sample = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  form.append('image', new Blob([sample],{type:'image/png'}), 'check.png');
  const uploaded = await runPreview(new Request('https://example.invalid/api/media/upload',{
    method:'POST',headers:{cookie,'x-requested-with':'ThanhTraSo-Client'},body:form
  }),storage);
  if (uploaded.status!==201 || staged.size!==1) throw new Error('File save check failed: '+uploaded.status);
  const image = await runPreview(new Request('https://example.invalid'+(await uploaded.json()).url),storage);
  if (image.status!==200 || !Buffer.from(await image.arrayBuffer()).equals(sample)) throw new Error('File read check failed');
  console.info('[Capacity] Private file write/read verified with synthetic image.');
  await call('auth/logout',{},cookie);
  if ((await me()).authenticated) throw new Error('Logout did not persist');
  console.info('[Preview check] login, session, conditional write and logout passed');
} finally {
  if (created) await del(pathname);
  await storage.files.remove([...staged]);
}

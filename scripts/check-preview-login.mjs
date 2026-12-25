// A fresh private test file and synthetic identity, independent of the demo DB.
// Never print response bodies, identifiers, cookies, credentials or Blob URLs.
import { randomBytes, randomUUID } from 'node:crypto';
import { del, get, head } from '@vercel/blob';
import { createBlobStorage, ConcurrentEdit, runPreview } from '../build/preview.mjs';

const pathname = 'thanhtra-preview/checks/' + randomUUID() + '.enc';
const storage = createBlobStorage(pathname);
process.env.TT_DEMO_KEY = randomBytes(32).toString('hex');
process.env.SESSION_SECRET = randomUUID();
process.env.INITIAL_ADMIN_PASSWORD = 'Test8-' + randomUUID();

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

let created = false;
try {
  await call('auth/bootstrap-status');
  created = true;
  const meta = await head(pathname);
  const download = await get(pathname,{access:'private',useCache:false});
  await download?.stream?.cancel();
  console.info('[Preview check] download and metadata ETags match:',meta.etag === download?.blob.etag);
  const login = await call('auth/staff-login', {
    identifier:'doquang', password:process.env.INITIAL_ADMIN_PASSWORD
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
  await call('auth/logout',{},cookie);
  if ((await me()).authenticated) throw new Error('Logout did not persist');
  console.info('[Preview check] login, session, conditional write and logout passed');
} finally {
  if (created) await del(pathname);
}

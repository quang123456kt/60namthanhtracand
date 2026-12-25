import test from 'node:test';
import express from 'express';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { runPreview } from '../src/server/previewHandler.ts';
import { ConcurrentEdit } from '../src/server/previewStorage.ts';

const password = 'Test1-' + randomUUID();
const owner = { identifier:'doquang', password };
process.env.VERCEL_ENV='preview';
process.env.APP_ENV='STAGING';
process.env.TT_DEMO_KEY=randomBytes(32).toString('hex');
process.env.SESSION_SECRET=randomUUID();
process.env.INITIAL_ADMIN_PASSWORD=password;
delete process.env.ADMIN_BOOTSTRAP_PASSCODE;

function makeFixture() {
  let rev=null;
  const storage = {
    async load(){return rev;},
    async save(bytes, etag){
      if (etag !== rev?.etag) throw new ConcurrentEdit();
      rev={bytes,etag:randomUUID()};
    }
  };
  async function call(path, body, cookie, status=200) {
    const method=body?'POST':'GET';
    const headers={'x-requested-with':'ThanhTraSo-Client','content-type':'application/json'};
    if (cookie) headers.cookie=cookie;
    const result=await runPreview(new Request('https://example.invalid/api/'+path,{method,headers,body:body?JSON.stringify(body):undefined}),storage);
    assert.equal(result.status,status,path);
    assert.match(result.headers.get('cache-control'),/no-store/);
    return result;
  }
  return {storage,call};
}

test('Empty concurrent starts, durable auth and user control of the first password',async()=>{
  const {storage,call}=makeFixture();
  const other = express();
  const reqProto = Object.getPrototypeOf(express.request);
  const resProto = Object.getPrototypeOf(express.response);
  await Promise.all(['auth/bootstrap-status','system/status','media/overrides','auth/me'].map(p=>call(p)));
  assert.equal(Object.getPrototypeOf(Object.getPrototypeOf(other.request)),reqProto);
  assert.equal(Object.getPrototypeOf(Object.getPrototypeOf(other.response)),resProto);
  assert.ok((await (await call('gateway?__tts_path=auth%2Fbootstrap-status')).json()).initialized);
  assert.equal((await storage.load()).bytes.includes(Buffer.from(password)),false);
  const login=await call('auth/staff-login',owner);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await login.json()).user.roleCode,'QUAN_TRI_VIEN');
  const u=await (await call('admin/users',null,cookie)).json();
  assert.equal(u.users.length,1);
  assert.equal(u.users[0].username,'doquang');
  await call('cases',null,cookie,403);
  const newPassword='New2-'+randomUUID();
  await call('auth/change-password',{currentPassword:password,newPassword},cookie);
  assert.equal((await (await call('auth/me',null,cookie)).json()).authenticated,false);
  const newLogin=await call('auth/staff-login',{identifier:owner.identifier,password:newPassword});
  await call('auth/logout',{},newLogin.headers.get('set-cookie').split(';')[0]);
  assert.equal((await (await call('auth/me',null,cookie)).json()).authenticated,false);
  await call('auth/staff-login',owner,null,401);
  await call('auth/staff-login',{identifier:owner.identifier,password:newPassword});
});

test('Concurrent accounts are preserved. Storage conflicts and failed saves never issue sessions',async()=>{
  const {storage,call}=makeFixture();
  const citizen=username=>({username,fullName:'Test',email:username+'@example.invalid',password});
  await call('auth/bootstrap-status');
  await Promise.all(['demo1','demo2'].map(name=>call('auth/register',citizen(name),null,201)));
  const login=await call('auth/staff-login',owner);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await (await call('admin/users',null,cookie)).json()).users.length,3);
  storage.save=async()=>{throw new ConcurrentEdit()};
  assert.equal((await call('auth/staff-login',owner,null,409)).headers.get('set-cookie'),null);
  storage.save=async()=>{throw new Error('offline')};
  assert.equal((await call('auth/staff-login',owner,null,503)).headers.get('set-cookie'),null);
  const current=await storage.load();
  current.bytes[56]^=1;
  await call('auth/bootstrap-status',null,null,503);
});

test('No credentials in production or unconfigured previews',async()=>{
  const {storage,call}=makeFixture();
  process.env.VERCEL_ENV='production';
  try {
    await call('auth/bootstrap-status',null,null,503);
    process.env.VERCEL_ENV='preview';
    delete process.env.INITIAL_ADMIN_PASSWORD;
    await call('auth/bootstrap-status',null,null,503);
    assert.equal(await storage.load(),null);
  } finally {
    process.env.VERCEL_ENV='preview';
    process.env.INITIAL_ADMIN_PASSWORD=password;
  }
});

test('The exhibit copies only the active owner and keeps the preview private', async()=>{
  const {generateKeyPairSync}=await import('node:crypto');
  const {sealOwner,openExhibit}=await import('../scripts/exhibit-owner.mjs');
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{
    modulusLength:2048,
    publicKeyEncoding:{type:'spki',format:'der'},privateKeyEncoding:{type:'pkcs8',format:'der'}
  });
  const source=makeFixture(), target=makeFixture(), sealed=makeFixture();
  const login=await source.call('auth/staff-login',owner);
  const old=login.headers.get('set-cookie').split(';')[0];
  const current='New7-'+randomUUID();
  await source.call('auth/change-password',{currentPassword:password,newPassword:current},old);
  await source.call('auth/register',{username:'demo009',fullName:'Test',email:'mock@example.invalid',password},null,201);
  const previous=(await source.call('auth/staff-login',{...owner,password:current})).headers.get('set-cookie').split(';')[0];
  const key=Buffer.from(process.env.TT_DEMO_KEY,'hex'), publicKeyBytes=randomBytes(32);
  const archive=await source.storage.load();
  const rev=randomUUID();
  await sealed.storage.save(sealOwner(archive.bytes,key,publicKey.toString('base64'),rev));
  const open=commit=>openExhibit(target.storage,sealed.storage,publicKeyBytes,privateKey.toString('base64'),commit);
  await assert.rejects(open('another-revision'));
  assert.equal(await target.storage.load(),null);
  process.env.VERCEL_ENV='production';
  process.env.TT_PUBLIC_DEMO_KEY=publicKeyBytes.toString('hex');
  try {
    await target.call('auth/bootstrap-status',null,null,503);
    delete process.env.INITIAL_ADMIN_PASSWORD;
    delete process.env.TT_DEMO_KEY;
    await target.call('auth/bootstrap-status',null,null,503);
    assert.equal(await open(rev),true);
    assert.equal(await open(rev),false);
    assert.equal((await (await target.call('auth/me',null,previous)).json()).authenticated,false);
    const state=await (await target.call('system/status')).json();
    assert.equal(state.appEnv,'STAGING');
    assert.equal(state.contestPreview,true);
    assert.equal(state.hasAdmin,true);
    assert.equal(state.settings.maxFileSizeMb,3);
    assert.equal((await (await target.call('auth/bootstrap-status')).json()).webSetupEnabled,false);
    await target.call('admin/users',null,null,401);
    await target.call('admin/restore/',{},null,403);
    await target.call('auth/register',{username:'testAdmin',roleCode:'QUAN_TRI_VIEN'},null,403);
    const session=(await target.call('auth/staff-login',{...owner,password:current})).headers.get('set-cookie').split(';')[0];
    const users=await (await target.call('admin/users',null,session)).json();
    assert.deepEqual(users.users.map(x=>x.username),['doquang']);
    const reg=await target.call('auth/register',{username:'guest1',fullName:'Test',email:'guest@example.invalid',password},null,201);
    await target.call('admin/users',null,reg.headers.get('set-cookie').split(';')[0],403);
    await target.call('auth/change-password',{currentPassword:current,newPassword:'Test9-'+randomUUID()},session);
    assert.equal((await (await target.call('auth/me',null,session)).json()).authenticated,false);
    assert.equal((await source.storage.load()).etag,archive.etag);
  } finally {
    process.env.INITIAL_ADMIN_PASSWORD=password;
    process.env.TT_DEMO_KEY=key.toString('hex');
    delete process.env.TT_PUBLIC_DEMO_KEY;
    process.env.VERCEL_ENV='preview';
  }
});

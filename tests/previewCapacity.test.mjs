import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPreview } from '../src/server/previewHandler.ts';
import { ConcurrentEdit, packPreview, restorePreview, PreviewFiles, PreviewFull } from '../src/server/previewStorage.ts';
import { freshExhibit } from '../scripts/exhibit-owner.mjs';
import { hashPassword } from '../src/server/security.ts';

const MB=1024*1024;
const password='Aa4-'+randomUUID();
const key=randomBytes(32);
process.env.VERCEL_ENV='production';
process.env.APP_ENV='STAGING';
process.env.TT_PUBLIC_DEMO_KEY=key.toString('hex');
process.env.SESSION_SECRET=randomUUID();
delete process.env.TT_DEMO_KEY;
delete process.env.INITIAL_ADMIN_PASSWORD;
delete process.env.ADMIN_BOOTSTRAP_PASSCODE;

function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),'test-capacity-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function fixture(initial=freshExhibit(hashPassword(password),key)) {
  const blobs = new Map();
  let saved={bytes:initial,etag:randomUUID()};
  let reads=0;
  const storage={
    async load(){return saved},
    async save(bytes,previous){
      if (previous!==saved.etag) throw new ConcurrentEdit();
      saved={bytes,etag:randomUUID()};
    },
    files:{
      async read(id){ reads++; return blobs.get(id); },
      async write(id,bytes){ assert.ok(!blobs.has(id)); blobs.set(id,bytes); },
      async remove(ids){ for (const id of ids) blobs.delete(id); }
    }
  };
  async function call(path, status, body, cookie, method=body?'POST':'GET') {
    const headers={'x-requested-with':'ThanhTraSo-Client'};
    if (cookie) headers.cookie=cookie;
    if (body && !(body instanceof FormData)) {
      headers['content-type']='application/json';
      body=JSON.stringify(body);
    }
    const res=await runPreview(new Request('https://test.invalid/api/'+path,{method,headers,body}),storage);
    assert.equal(res.status,status,path);
    return res;
  }
  const signIn=async ()=>(await call('auth/staff-login',200,{identifier:'doquang',password})).headers.get('set-cookie').split(';')[0];
  return {call,signIn,storage,blobs,reads:()=>reads};
}
function upload(name,bytes) {
  const form=new FormData();
  form.append(name,new Blob([bytes]),name==='file'?'sample.pdf':'sample.jpg');
  return form;
}

test('A legacy archive at the old ceiling can save, authenticate, read old files and publish more than 12 MiB',async t=>{
  const dir=temp(t);
  restorePreview(dir,freshExhibit(hashPassword(password),key),key);
  mkdirSync(join(dir,'media'));
  const old=randomUUID()+'.jpg';
  const bytes=Buffer.alloc(3*MB,42);
  bytes.set([255,216,255]);
  const remaining=9*MB-statSync(join(dir,'contest.db')).size-256;
  for (const [name,n] of [[old,3*MB],[randomUUID()+'.jpg',3*MB],[randomUUID()+'.jpg',remaining-6*MB]]) {
    writeFileSync(join(dir,'media',name),bytes.subarray(0,n));
  }
  const {call,signIn,storage,blobs,reads}=fixture(packPreview(dir,key));
  assert.equal((await (await call('auth/bootstrap-status',200)).json()).initialized,true);
  const admin=await signIn();
  assert.equal(blobs.size,3);
  const path='media/files/'+old;
  assert.ok(Buffer.from(await (await call(path,200)).arrayBuffer()).equals(bytes));
  const uploaded=await (await call('media/upload',201,upload('image',bytes),admin)).json();
  await call('media/overrides/test01',200,{src:uploaded.url},admin,'PUT');
  await call('media/upload',201,upload('image',bytes),admin);
  assert.ok((await storage.load()).bytes.length < MB);
  assert.equal(reads(),1);
  await call('auth/logout',200,{},admin);
  const next=await signIn();
  await call('admin/users',200,null,next);
  assert.equal(reads(),1);
  assert.ok(Buffer.from(await (await call(uploaded.url.slice(5),200)).arrayBuffer()).equals(bytes));
  await call('media/overrides/test01',200,null,next,'DELETE');
  assert.equal(blobs.size,4);
  await call(uploaded.url.slice(5),404);
  await call(path,200);
});

test('Private attachments survive later edits and cannot be fetched outside their case permissions',async()=>{
  const {call,signIn,reads,blobs}=fixture();
  const reg=await call('auth/register',201,{username:'guest1',fullName:'Guest User',email:'g@example.invalid',password});
  const guest=reg.headers.get('set-cookie').split(';')[0];
  const draft={title:'Bản thử',content:'Đây là nội dung kiểm tra',categoryId:'cat-pa-hanhchinh',submitImmediately:false};
  const c=(await (await call('cases',200,draft,guest)).json()).caseRecord;
  const bytes=Buffer.alloc(3*MB,53);
  bytes.write('%PDF-1.4');
  const root='cases/'+c.id+'/attachments';
  let att;
  for (let i=0;i<5;i++) att=(await (await call(root,201,upload('file',bytes),guest)).json()).attachment;
  const download=root+'/'+att.id+'/download';
  assert.equal(blobs.size,5);
  assert.ok(![...blobs.values()].some(x=>x.includes('%PDF-1.4')));
  await call(download,401);
  await call(download,403,null,await signIn());
  assert.equal(reads(),0);
  await call('cases',200,{...draft,draftId:c.id,title:'Đã lưu thay đổi'},guest);
  assert.ok(Buffer.from(await (await call(download,200,null,guest)).arrayBuffer()).equals(bytes));
  assert.equal(reads(),1);
  await call(root,413,upload('file',Buffer.alloc(3*MB+1)),guest);
  for (const data of blobs.values()) data[42]^=1;
  await call(download,503,null,guest);
  await call('auth/me',200,null,guest);
});

test('Failed file uploads, conflicting revisions and uncertain writes never discard a committed file',async()=>{
  const {call,signIn,storage,blobs}=fixture();
  const admin=await signIn();
  const jpg=()=>upload('image',Buffer.from([255,216,255,0]));
  const write=storage.files.write, save=storage.save;
  const before=await storage.load();
  storage.files.write=async()=>{throw new Error('offline')};
  await call('media/upload',503,jpg(),admin);
  assert.equal(await storage.load(),before);
  storage.files.write=write;
  storage.save=async()=>{throw new ConcurrentEdit()};
  await call('media/upload',409,jpg(),admin);
  assert.equal(blobs.size,0);
  storage.save=async(...args)=>{await save(...args);throw new Error('Response lost')};
  await call('media/upload',503,jpg(),admin);
  assert.equal(blobs.size,1);
  storage.save=save;
  await signIn();
  assert.equal(blobs.size,1);
});

test('Full file storage blocks uploads but still accepts DB commits and sessions',async t=>{
  const {storage,signIn}=fixture();
  const dir=temp(t);
  const index=restorePreview(dir,(await storage.load()).bytes,key);
  for(let i=0;i<64;i++) index['media/'+randomUUID()+'.png']={size:2*MB,digest:randomBytes(32).toString('hex')};
  const files=new PreviewFiles(storage,key,index);
  const before=await storage.load();
  await files.commit(dir,before.etag,false);
  mkdirSync(join(dir,'media'));
  writeFileSync(join(dir,'media',randomUUID()+'.jpg'),Buffer.alloc(32));
  await assert.rejects(files.commit(dir,(await storage.load()).etag,false),PreviewFull);
  assert.ok(await signIn());
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SqliteRepository } from '../src/server/db/sqliteRepository.ts';
import { initializeOwner } from '../src/server/initialAdmin.ts';
import { verifyPassword, hashPassword } from '../src/server/security.ts';

function fixture(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(),'tts-admin-test-'));
  const db = path.join(dir,'test.db');
  const ctx = { repo: new SqliteRepository(db), reopen() {
    this.repo.close();
    this.repo = new SqliteRepository(db);
  }};
  t.after(() => {
    ctx.repo.close();
    rmSync(dir,{recursive:true, force:true});
  });
  return ctx;
}

const secret = () => 'Test0-' + randomUUID();

test('Creates the requested admin with no plaintext in database record or audit',t=>{
  const {repo} = fixture(t);
  const password = secret();
  assert.equal(initializeOwner(repo,{INITIAL_ADMIN_PASSWORD:password}),'created');
  const user = repo.findUserByIdentifier('doquang');
  assert.equal(user.username,'doquang');
  assert.equal(user.roleCode,'QUAN_TRI_VIEN');
  assert.equal(user.departmentName,'Học viện Cảnh sát nhân dân');
  assert.equal(user.status,'ACTIVE');
  assert.ok(verifyPassword(password,user.passwordHash));
  assert.ok(!verifyPassword('wrong',user.passwordHash));
  assert.equal(repo.listAuditLogs(10,'BOOTSTRAP_ADMIN').length,1);
  assert.ok(!JSON.stringify([user,repo.listAuditLogs()]).includes(password));
  assert.ok(!JSON.stringify(repo.listAuditLogs()).includes(user.passwordHash));
});

test('Uses the same account after restart, after removing the secret and after password change',t=>{
  const ctx=fixture(t);
  const initial=secret(), changed=secret();
  initializeOwner(ctx.repo,{INITIAL_ADMIN_PASSWORD:initial});
  const before=ctx.repo.findUserByIdentifier('doquang');
  ctx.reopen();
  assert.equal(initializeOwner(ctx.repo,{}),'admin-exists');
  assert.ok(verifyPassword(initial,ctx.repo.findUserByIdentifier('doquang').passwordHash));
  ctx.repo.updatePassword(before.id,hashPassword(changed));
  ctx.reopen();
  assert.equal(initializeOwner(ctx.repo,{INITIAL_ADMIN_PASSWORD:initial}),'admin-exists');
  const after=ctx.repo.findUserByIdentifier('doquang');
  assert.equal(after.id,before.id);
  assert.ok(verifyPassword(changed,after.passwordHash));
  assert.ok(!verifyPassword(initial,after.passwordHash));
  assert.equal(ctx.repo.listAuditLogs(10,'BOOTSTRAP_ADMIN').length,1);
});

test('Never upgrades a matching citizen',t=>{
  const {repo}=fixture(t);
  const user=repo.createUser({username:'DoQuang',fullName:'Citizen',passwordHash:hashPassword(secret()),roleCode:'CONG_DAN'});
  assert.equal(initializeOwner(repo,{INITIAL_ADMIN_PASSWORD:secret()}),'name-conflict');
  assert.equal(repo.findUserById(user.id).roleCode,'CONG_DAN');
  assert.equal(repo.hasAnyAdmin(),false);
});

test('Leaves existing administrator untouched even when username differs',t=>{
  const {repo}=fixture(t);
  repo.bootstrapInitialAdminOnce({username:'other_admin',fullName:'Existing',passwordHash:hashPassword(secret()),departmentId:'dept-hv-csnd'});
  assert.equal(initializeOwner(repo,{INITIAL_ADMIN_PASSWORD:secret()}),'admin-exists');
  assert.equal(repo.findUserByIdentifier('doquang'),null);
});

test('No default credential or account if password unset or invalid',t=>{
  const {repo}=fixture(t);
  assert.equal(initializeOwner(repo,{}),'not-configured');
  assert.throws(()=>initializeOwner(repo,{INITIAL_ADMIN_PASSWORD:'invalid'}),/Mật khẩu/);
  assert.equal(repo.hasAnyAdmin(),false);
});

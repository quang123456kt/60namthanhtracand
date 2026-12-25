// Build time only. The web server has no setup or migration endpoint.
import { createHash, createPrivateKey, createPublicKey, publicEncrypt, privateDecrypt } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { SqliteRepository } from '../src/server/db/sqliteRepository.ts';
import { OWNER_USERNAME } from '../src/server/initialAdmin.ts';
import { packPreview, restorePreview } from '../src/server/previewStorage.ts';

function inTemporaryDatabase(bytes, key, work) {
  const dir = mkdtempSync(join(tmpdir(), 'tt-exhibit-'));
  try {
    if (bytes) restorePreview(dir, bytes, key);
    const repo = new SqliteRepository(join(dir,'contest.db'));
    try { return work(repo); }
    finally { repo.close(); }
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
}

function activeOwner(repo) {
  const owner = repo.findUserByIdentifier(OWNER_USERNAME);
  if (!owner || owner.username !== OWNER_USERNAME || owner.roleCode !== 'QUAN_TRI_VIEN' ||
      owner.status !== 'ACTIVE' || owner.mfaEnabled || owner.mustChangePassword ||
      (owner.lockedUntil && Date.parse(owner.lockedUntil)>Date.now())) {
    throw new Error('An active exhibit owner is required.');
  }
  return owner;
}

export function freshExhibit(passwordHash, key) {
  if (!/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(passwordHash)) throw new Error('Invalid owner record.');
  const dir = mkdtempSync(join(tmpdir(), 'tt-new-'));
  try {
    const repo = new SqliteRepository(join(dir,'contest.db'));
    try {
      const result = repo.bootstrapInitialAdminOnce({
        username:OWNER_USERNAME, fullName:'Đỗ Đình Quang', departmentId:'dept-hv-csnd',
        badgeNumber:'QTV-HVCSND-0001', rankTitle:'Học viên', positionTitle:'Quản trị viên hệ thống',
        passwordHash
      });
      if (!result.created || activeOwner(repo).passwordHash !== passwordHash) throw new Error('Cannot create owner.');
      repo.addAuditLog({
        actorUserId:result.user.id, actorRole:result.user.roleCode, action:'BOOTSTRAP_ADMIN',
        targetType:'users', targetId:result.user.id, ipAddress:'127.0.0.1', userAgent:'contest-build',
        metadata:{source:'exhibit-owner-import'}
      });
    } finally {repo.close();}
    return packPreview(dir,key);
  } finally {rmSync(dir,{recursive:true,force:true});}
}

// Transfer only the existing password verifier, never a session, citizen, case or file.
// Bind the private, short-lived transfer to this owner and the exact tested revision.
const label = sha => Buffer.from('thanhtra-exhibit/v1/' + OWNER_USERNAME + '/' + sha);
export function transferPath(pub, sha) {
  return 'thanhtra-exhibit/setup/' + createHash('sha256').update(pub).update(label(sha)).digest('hex') + '.enc';
}

export function sealOwner(archive, previewKey, pub, sha) {
  const key = createPublicKey({format:'der', type:'spki', key:Buffer.from(pub,'base64')});
  return inTemporaryDatabase(archive,previewKey,repo=>{
    const verifier = activeOwner(repo).passwordHash;
    return publicEncrypt({key,oaepHash:'sha256',oaepLabel:label(sha)},Buffer.from(verifier));
  });
}

export async function openExhibit(storage, transfer, key, privateKey, sha) {
  if (await storage.load()) return false;
  const setup = await transfer.load();
  if (!setup || !privateKey) throw new Error('Missing sealed setup for this revision.');
  const importer = createPrivateKey({format:'der',type:'pkcs8',key:Buffer.from(privateKey,'base64')});
  const record = privateDecrypt({key:importer,oaepHash:'sha256',oaepLabel:label(sha)},setup.bytes);
  try {
    const data = freshExhibit(record.toString('utf8'),key);
    await storage.save(data);
    const check = await storage.load();
    if (!check || !check.bytes.equals(data)) throw new Error('Exhibit verification failed.');
    inTemporaryDatabase(check.bytes,key,repo=>{
      if (activeOwner(repo).passwordHash !== record.toString('utf8')) throw new Error('Owner verification failed.');
    });
    return true;
  } finally {record.fill(0);}
}

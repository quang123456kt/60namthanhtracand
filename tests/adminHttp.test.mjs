import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createOperationalServer } from '../server.ts';

test('Only configured admin can sign in on a fresh installation and session revocation works', async t => {
  const dir = mkdtempSync(join(tmpdir(),'tts-http-test-'));
  const options = { dbPath:join(dir,'test.db'),vaultDir:join(dir,'vault'),mediaDir:join(dir,'media'),serveFrontend:false };
  const keys = ['INITIAL_ADMIN_PASSWORD','ADMIN_BOOTSTRAP_PASSCODE','APP_ENV'];
  const prev = new Map(keys.map(k=>[k,process.env[k]]));
  let server;
  t.after(async () => {
    if (server) await server.close();
    for (const [key, value] of prev) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    rmSync(dir, {recursive:true, force:true});
  });
  process.env.APP_ENV = 'STAGING';
  delete process.env.INITIAL_ADMIN_PASSWORD;
  delete process.env.ADMIN_BOOTSTRAP_PASSCODE;
  async function start() {
    if (server) await server.close();
    server = await createOperationalServer(options);
    server.httpServer.listen(0,'127.0.0.1');
    await once(server.httpServer,'listening');
  }
  async function call(path, status, body, token) {
    const port = server.httpServer.address().port;
    const response = await fetch('http://127.0.0.1:'+port+'/api/'+path, {
      headers:{
        'X-Requested-With':'ThanhTraSo-Client',
        'Content-Type':'application/json',
        ...(token ? {Authorization:'Bearer '+token} : {})
      },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(response.status,status,path);
    return response.json();
  }
  await start();
  assert.equal((await call('auth/bootstrap-status',200)).webSetupEnabled,false);
  await call('auth/bootstrap-admin',403,{});
  const owner={identifier:'doquang',password:'T0-'+randomUUID()};
  const citizen = { username:'DoQuang', password:owner.password, fullName:'Test', email:'test@example.invalid' };
  await call('auth/register',409,citizen);
  await call('auth/register',409,{...citizen,username:'citizen',email:'doQUANG'});
  process.env.ADMIN_BOOTSTRAP_PASSCODE=randomUUID();
  assert.equal((await call('auth/bootstrap-status',200)).webSetupEnabled,true);
  await call('auth/bootstrap-admin',403,{bootstrapPasscode:randomUUID()});
  delete process.env.ADMIN_BOOTSTRAP_PASSCODE;
  process.env.INITIAL_ADMIN_PASSWORD=owner.password;
  await start();
  const status=await call('auth/bootstrap-status',200);
  assert.equal(status.initialized,true);
  await call('auth/bootstrap-admin',409,{});
  await call('auth/staff-login',401,{...owner,password:randomUUID()});
  const login=await call('auth/staff-login',200,owner);
  assert.equal(login.user.roleCode,'QUAN_TRI_VIEN');
  assert.ok(!('passwordHash' in login.user));
  const token=login.sessionToken;
  assert.ok(token);
  assert.equal((await call('auth/me',200,undefined,token)).user.id,login.user.id);
  await call('cases',403,undefined,token);
  await call('auth/logout',200,{},token);
  assert.equal((await call('auth/me',200,undefined,token)).authenticated,false);
  delete process.env.INITIAL_ADMIN_PASSWORD;
  await start();
  assert.equal((await call('auth/staff-login',200,owner)).user.id,login.user.id);
});

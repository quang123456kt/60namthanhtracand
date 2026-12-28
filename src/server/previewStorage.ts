import { del, get, put, head, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isPublicExhibit } from './contestMode.ts';
import { dirname, join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { encryptBufferForVault, decryptBufferFromVault } from './security.ts';

// Keep a single conditional commit for the DB and the encrypted file index.
// Large, immutable files need not be downloaded to sign in or save a form.
const archivePath = 'thanhtra-preview/v1/contest.enc';
const MiB = 1024 * 1024;
const maxArchive = 48 * MiB;
const maxFiles = 128 * MiB;
const db = 'contest.db';
const allowedFile = /^(?:media\/[a-zA-Z0-9_.-]+|vault\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.enc)$/;
const isAsset = (n:string) => allowedFile.test(n) && !n.endsWith('/.') && !n.endsWith('/..');
const fingerprint = (bytes:Buffer) => createHash('sha256').update(bytes).digest('hex');
const isDigest = (s:string) => /^[a-f0-9]{64}$/.test(s);
export class PreviewFull extends Error {}
export class ConcurrentEdit extends Error {}
export type Revision = { bytes: Buffer; etag: string };
type FileRef = { digest: string; size: number };
type FileIndex = Record<string,FileRef>;
interface FileStore {
  read(digest:string, size:number): Promise<Buffer>;
  write(digest:string, data:Buffer): Promise<void>;
  remove(digests:string[]): Promise<void>;
}
export interface PreviewStorage {
  load(): Promise<Revision | null>;
  save(bytes: Buffer, previous?: string): Promise<void>;
  files?: FileStore;
}

const options = {
  access: 'private', addRandomSuffix: false, contentType: 'application/octet-stream'
} as const;

export function createBlobStorage(pathname: string): PreviewStorage {
  const asset = (digest:string) => {
    if (!isDigest(digest)) throw new Error('Invalid object key');
    return pathname + '.files/' + digest + '.enc';
  };
  return {
    files: {
      async read(digest,size) {
        const result = await get(asset(digest), { access:'private', useCache:false });
        if (!result || result.statusCode !== 200 || result.blob.size !== size) {
          throw new Error('Missing or incomplete file');
        }
        return Buffer.from(await new Response(result.stream).arrayBuffer());
      },
      async write(digest, data) {
        await put(asset(digest), data, { ...options, allowOverwrite:false });
      },
      async remove(digests) {
        if (digests.length) await del(digests.map(asset));
      }
    },
    async load() {
      // Take the version from metadata before reading uncached bytes.
      let meta;
      try {
        meta = await head(pathname);
      } catch (error) {
        if (error instanceof BlobNotFoundError) return null;
        throw error;
      }
      if (!meta.etag || meta.size > maxArchive + 65536) throw new Error('Invalid preview metadata');
      const result = await get(pathname, { access: 'private', useCache: false });
      if (!result) throw new ConcurrentEdit();
      if (result.statusCode !== 200 || result.blob.size > maxArchive + 65536) {
        throw new Error('Invalid preview archive');
      }
      const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
      if (bytes.length !== meta.size) throw new ConcurrentEdit();
      return { bytes, etag: meta.etag };
    },
    async save(bytes, previous) {
      try {
        await put(pathname, bytes, {
          ...options,
          ...(previous ? { allowOverwrite: true, ifMatch: previous } : { allowOverwrite: false })
        });
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError ||
            (!previous && error instanceof Error && /already exists/i.test(error.message))) {
          throw new ConcurrentEdit();
        }
        throw error;
      }
    }
  };
}

export const exhibitPath = 'thanhtra-exhibit/v1/contest.enc';
export const blobStorage = createBlobStorage(isPublicExhibit() ? exhibitPath : archivePath);

function seal(bytes:Buffer, key:Buffer) {
  const sealed = encryptBufferForVault(bytes, key);
  return Buffer.concat([Buffer.from(sealed.ivHex, 'hex'), Buffer.from(sealed.tagHex, 'hex'), sealed.encrypted]);
}
function unseal(bytes:Buffer, key:Buffer) {
  return decryptBufferFromVault(bytes.subarray(28), bytes.subarray(0,12).toString('hex'),
    bytes.subarray(12,28).toString('hex'), key);
}

export function restorePreview(dir: string, bytes: Buffer, key: Buffer): FileIndex {
  const entries: unknown = JSON.parse(gunzipSync(unseal(bytes,key), {maxOutputLength:maxArchive}).toString('utf8'));
  if (!entries || typeof entries !== 'object' || !Object.hasOwn(entries, db)) throw new Error('Missing database');
  const index:FileIndex = {};
  for (const [name, data] of Object.entries(entries)) {
    if (name !== db && !isAsset(name)) throw new Error('Invalid archive path');
    if (name !== db && data && typeof data === 'object' && typeof data.digest === 'string'
        && isDigest(data.digest) && Number.isSafeInteger(data.size) && data.size > 0 && data.size <= 10*MiB) {
      index[name] = { digest:data.digest, size:data.size };
      continue;
    }
    // Existing v1 snapshots store files inline. Leave them intact until a write commits.
    if (typeof data !== 'string' || !data) throw new Error('Invalid archive entry');
    const file = join(dir, name);
    mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, Buffer.from(data, 'base64'), {flag:'wx', mode:0o600});
  }
  return index;
}

const diskAssets = (dir:string) => readdirSync(dir,{recursive:true,encoding:'utf8'}).filter(isAsset);
export function packPreview(dir:string, key:Buffer, index?:FileIndex, reserve=0): Buffer {
  const files:Record<string,string|FileRef> = { [db]:readFileSync(join(dir,db)).toString('base64'), ...index };
  if (!index) {
    for (const name of diskAssets(dir)) files[name]=readFileSync(join(dir,name)).toString('base64');
  }
  const json = Buffer.from(JSON.stringify(files));
  if (json.length > maxArchive - reserve) {
    throw new PreviewFull('Kho dữ liệu của bản trình diễn đã đạt giới hạn. Thay đổi chưa được lưu. Vui lòng báo quản trị viên.');
  }
  return seal(gzipSync(json,{level:2}),key);
}

// Each instance lives for one conditional write attempt, never across requests.
export class PreviewFiles {
  private index:FileIndex;
  private storage:PreviewStorage;
  private key:Buffer;
  private retired:string[] = [];
  constructor(storage:PreviewStorage, key:Buffer, index:FileIndex) {
    if (!storage.files && Object.keys(index).length) throw new Error('File store unavailable');
    this.storage=storage;
    this.key=key;
    this.index=index;
  }

  size(name:string) { return this.index[name]?.size; }
  forget(name:string) {
    const ref=this.index[name];
    if (ref) {
      this.retired.push(ref.digest);
      delete this.index[name];
    }
  }
  async read(name:string) {
    const ref=this.index[name];
    if (!ref) return undefined;
    const data=await this.storage.files!.read(ref.digest,ref.size+28);
    if (data.length !== ref.size+28 || fingerprint(data)!==ref.digest) throw new Error('Invalid file');
    return unseal(data,this.key);
  }

  async commit(dir:string, previous:string|undefined, sessionWrite:boolean) {
    const store=this.storage.files;
    const reserve=sessionWrite ? 0 : 4*MiB;
    if (!store) return this.storage.save(packPreview(dir,this.key,undefined,reserve),previous);
    const pending=diskAssets(dir);
    const refs=Object.values(this.index);
    const size=refs.reduce((s,v)=>s+v.size,0)+pending.reduce((s,n)=>s+statSync(join(dir,n)).size,0);
    if (pending.length && (size>maxFiles || refs.length+pending.length>2048)) {
      throw new PreviewFull('Kho tệp mẫu đã đầy. Tệp mới chưa được lưu. Bạn vẫn có thể đăng nhập và lưu nội dung không kèm tệp.');
    }
    const uploaded:string[]=[];
    const cleanup = async (ids:string[]) => {
      if (ids.length) await store.remove(ids).catch(()=>console.warn('[Exhibit] Deferred file cleanup'));
    };
    let committing=false;
    try {
      for (const name of pending) {
        const bytes=readFileSync(join(dir,name));
        if (this.index[name] || !bytes.length || bytes.length>10*MiB) throw new Error('Invalid staged file');
        const sealed=seal(bytes,this.key);
        const digest=fingerprint(sealed);
        await store.write(digest,sealed);
        uploaded.push(digest);
        this.index[name]={digest,size:bytes.length};
      }
      const snapshot=packPreview(dir,this.key,this.index,reserve);
      committing=true;
      await this.storage.save(snapshot,previous);
    } catch (err) {
      // Never remove a possibly committed file after an ambiguous network failure.
      if (!committing || err instanceof ConcurrentEdit) await cleanup(uploaded);
      throw err;
    }
    // Only files explicitly replaced/reset by an authorized editor can be retired.
    await cleanup(this.retired);
  }
}

import { get, put, head, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { isPublicExhibit } from './contestMode.ts';
import { dirname, join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { encryptBufferForVault, decryptBufferFromVault } from './security.ts';

// This is a bounded, single-store demonstration. Keep the DB and its small
// sample attachments together so an interrupted update cannot split them.
const archivePath = 'thanhtra-preview/v1/contest.enc';
const maxArchive = 12 * 1024 * 1024;
const db = 'contest.db';
const allowedFile = /^(?:contest\.db|media\/[a-zA-Z0-9_.-]+|vault\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.enc)$/;
export class PreviewFull extends Error {}
export class ConcurrentEdit extends Error {}
export type Revision = { bytes: Buffer; etag: string };
export interface PreviewStorage {
  load(): Promise<Revision | null>;
  save(bytes: Buffer, previous?: string): Promise<void>;
}

export function createBlobStorage(pathname: string): PreviewStorage {
  return {
    async load() {
      // Take the version from the Blob API *before* reading the uncached bytes.
      // Response headers on a download can represent a different HTTP entity.
      // A writer racing either operation invalidates our original ifMatch.
      let meta;
      try {
        meta = await head(pathname);
      } catch (error) {
        if (error instanceof BlobNotFoundError) return null;
        throw error;
      }
      if (!meta.etag || meta.size > maxArchive + 4096) throw new Error('Invalid preview metadata');
      const result = await get(pathname, { access: 'private', useCache: false });
      if (!result) throw new ConcurrentEdit();
      if (result.statusCode !== 200 || result.blob.size > maxArchive + 4096) {
        throw new Error('Invalid preview archive');
      }
      const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
      if (bytes.length !== meta.size) throw new ConcurrentEdit();
      return { bytes, etag: meta.etag };
    },
    async save(bytes, previous) {
      try {
        await put(pathname, bytes, {
          access: 'private', addRandomSuffix: false, contentType: 'application/octet-stream',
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

export function restorePreview(dir: string, bytes: Buffer, key: Buffer) {
  const packed = decryptBufferFromVault(bytes.subarray(28), bytes.subarray(0,12).toString('hex'),
    bytes.subarray(12,28).toString('hex'), key);
  const entries: unknown = JSON.parse(gunzipSync(packed, { maxOutputLength: maxArchive }).toString('utf8'));
  if (!entries || typeof entries !== 'object' || !Object.hasOwn(entries, db)) throw new Error('Missing database');
  for (const [name, data] of Object.entries(entries)) {
    if (!allowedFile.test(name) || name.endsWith('/.') || name.endsWith('/..') ||
        typeof data !== 'string' || !data) throw new Error('Invalid archive entry');
    const file = join(dir, name);
    mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, Buffer.from(data, 'base64'), {flag:'wx', mode:0o600});
  }
}

export function packPreview(dir: string, key: Buffer): Buffer {
  const files: Record<string,string> = {};
  for (const name of readdirSync(dir, { recursive:true, encoding:'utf8' })) {
    if (!allowedFile.test(name)) continue;
    files[name] = readFileSync(join(dir, name)).toString('base64');
  }
  if (!files[db]) throw new Error('Missing database');
  const json = Buffer.from(JSON.stringify(files));
  if (json.length > maxArchive) throw new PreviewFull();
  const sealed = encryptBufferForVault(gzipSync(json, {level: 2}), key);
  return Buffer.concat([Buffer.from(sealed.ivHex, 'hex'), Buffer.from(sealed.tagHex, 'hex'), sealed.encrypted]);
}

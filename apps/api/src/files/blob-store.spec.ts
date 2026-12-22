import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type BlobStore, createBlobStores, LocalBlobStore, SupabaseBlobStore } from './blob-store';

/** Máy chủ giả theo giao thức REST của Supabase Storage. */
function fakeSupabase(bucket: string, key: string): Promise<{ server: Server; url: string; files: Map<string, Buffer> }> {
  const files = new Map<string, Buffer>();
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const json = (code: number, data: unknown) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      if (req.headers.authorization !== `Bearer ${key}`) return json(403, { statusCode: '403', message: 'Invalid JWT' });
      const list = /^\/storage\/v1\/object\/list\/(.+)$/.exec(req.url!);
      const obj = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(req.url!);
      if ((list?.[1] ?? obj?.[1]) !== bucket) return json(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
      if (list) {
        const q = JSON.parse(body.toString()) as { prefix: string; limit: number; offset: number };
        const names = new Map<string, number | null>();
        for (const [k, v] of files) {
          if (!k.startsWith(`${q.prefix}/`)) continue;
          const rest = k.slice(q.prefix.length + 1);
          names.set(rest.split('/')[0], rest.includes('/') ? null : v.length);
        }
        const rows = [...names].map(([name, size]) => ({ name, id: size === null ? null : name, metadata: size === null ? null : { size } }));
        return json(200, rows.slice(q.offset, q.offset + q.limit));
      }
      const k = obj![2];
      if (req.method === 'POST') {
        files.set(k, body);
        return json(200, { Key: k });
      }
      if (!files.has(k)) return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      if (req.method === 'DELETE') {
        files.delete(k);
        return json(200, { message: 'Successfully deleted' });
      }
      res.writeHead(200);
      res.end(files.get(k));
    });
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, files, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` })));
}

describe('kho tệp', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tos-blob-'));
  let fake: Awaited<ReturnType<typeof fakeSupabase>>;
  let stores: BlobStore[];

  beforeAll(async () => {
    fake = await fakeSupabase('teacheros', 'secret');
    stores = [new LocalBlobStore(dir), new SupabaseBlobStore(`${fake.url}/`, 'secret', 'teacheros')];
  });
  afterAll(() => {
    fake.server.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('ghi, đọc, liệt kê, xoá giống nhau ở cả hai loại kho', async () => {
    for (const s of stores) {
      const data = Buffer.from([0, 255, 10, 13, 7]);
      await s.put('img/2026/12/a-1.png', data);
      await s.put('img/2026/12/a-1.png', data); // ghi đè được
      expect((await s.get('img/2026/12/a-1.png'))?.equals(data)).toBe(true);
      expect(await s.list('img/2026/12')).toEqual([{ key: 'img/2026/12/a-1.png', size: 5 }]);
      expect(await s.list('img')).toEqual([]); // chỉ có thư mục con
      expect(await s.list('chua-co')).toEqual([]);
      await s.remove('img/2026/12/a-1.png');
      await s.remove('img/2026/12/a-1.png'); // xoá tệp không còn: không lỗi
      expect(await s.get('img/2026/12/a-1.png')).toBeNull();
    }
  });

  it('liệt kê được hơn một trang (100 tệp)', async () => {
    for (let i = 0; i < 230; i++) fake.files.set(`backups/f${i}.gz`, Buffer.from('x'));
    expect(await stores[1].list('backups')).toHaveLength(230);
  });

  it('sai khóa hoặc sai bucket là LỖI, không bị hiểu nhầm là thiếu tệp', async () => {
    await expect(new SupabaseBlobStore(fake.url, 'sai', 'teacheros').get('a/b.png')).rejects.toThrow('403');
    await expect(new SupabaseBlobStore(fake.url, 'secret', 'khac').get('a/b.png')).rejects.toThrow('Bucket not found');
    await expect(new SupabaseBlobStore(fake.url, 'secret', 'khac').list('a')).rejects.toThrow('Bucket not found');
  });

  it('chặn khóa thoát khỏi thư mục', async () => {
    for (const s of stores) for (const k of ['../.env', 'a/../../b', '/etc/passwd', 'a//b', 'a\\..\\b', '']) await expect(s.get(k)).rejects.toThrow('không hợp lệ');
  });

  it('chỉ dùng Supabase khi đủ cả địa chỉ và khóa', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(createBlobStores({}).primary.kind).toBe('local');
    expect(createBlobStores({ SUPABASE_URL: 'https://x.supabase.co' }).primary.kind).toBe('local');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(createBlobStores({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' }).primary.kind).toBe('supabase');
    warn.mockRestore();
  });
});

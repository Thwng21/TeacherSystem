import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

export interface BlobInfo {
  /** Khóa đầy đủ (kể cả thư mục) */
  key: string;
  size: number;
}

/** Nơi cất nội dung tệp. Khóa có dạng "img/2026/12/<uuid>.png", không bao giờ là tên do người dùng gửi. */
export interface BlobStore {
  readonly kind: 'local' | 'supabase';
  put(key: string, data: Buffer, contentType?: string): Promise<void>;
  /** null = không có tệp; lỗi mạng/quyền thì ném lỗi (không được nhầm với "không có tệp"). */
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
  /** Liệt kê tệp trực tiếp trong một thư mục (không đệ quy). */
  list(folder: string): Promise<BlobInfo[]>;
}

const SAFE_KEY = /^[\w-]+(?:\/[\w-]+)*(?:\.[\w-]+)*$/;
export function assertKey(key: string): string {
  if (!SAFE_KEY.test(key)) throw new Error('Đường dẫn tệp không hợp lệ');
  return key;
}

const missing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';

export class LocalBlobStore implements BlobStore {
  readonly kind = 'local' as const;
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  private pathOf(key: string): string {
    const p = resolve(this.root, assertKey(key));
    if (!p.startsWith(this.root + sep)) throw new Error('Đường dẫn tệp không hợp lệ');
    return p;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const full = this.pathOf(key);
    await mkdir(dirname(full), { recursive: true });
    // Ghi ra tệp tạm rồi đổi tên: máy chủ tắt giữa chừng không để lại tệp dở dang.
    const tmp = `${full}.part`;
    await writeFile(tmp, data);
    await rename(tmp, full);
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.pathOf(key));
    } catch (e) {
      if (missing(e)) return null;
      throw e;
    }
  }

  async remove(key: string): Promise<void> {
    await unlink(this.pathOf(key)).catch((e: unknown) => {
      if (!missing(e)) throw e;
    });
  }

  async list(folder: string): Promise<BlobInfo[]> {
    const dir = this.pathOf(folder);
    let names: string[];
    try {
      names = await readdir(dir);
    } catch (e) {
      if (missing(e)) return [];
      throw e;
    }
    const out: BlobInfo[] = [];
    for (const name of names) {
      if (name.endsWith('.part')) continue;
      const s = await stat(resolve(dir, name));
      if (s.isFile()) out.push({ key: `${folder}/${name}`, size: s.size });
    }
    return out;
  }
}

/** Supabase Storage qua REST. Bucket phải ở chế độ riêng tư (Private); chỉ máy chủ giữ khóa service role. */
export class SupabaseBlobStore implements BlobStore {
  readonly kind = 'supabase' as const;
  private readonly base: string;

  constructor(
    url: string,
    private readonly serviceKey: string,
    private readonly bucket: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {
    this.base = `${url.replace(/\/+$/, '')}/storage/v1`;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { Authorization: `Bearer ${this.serviceKey}`, apikey: this.serviceKey, ...extra };
  }

  private objectUrl(key: string): string {
    return `${this.base}/object/${encodeURIComponent(this.bucket)}/${assertKey(key)}`;
  }

  private async call(url: string, init: RequestInit): Promise<{ res: Response; notFound: boolean }> {
    const res = await this.fetchFn(url, { ...init, signal: AbortSignal.timeout(60_000) });
    if (res.ok) return { res, notFound: false };
    const text = await res.text().catch(() => '');
    // Supabase trả 400 kèm statusCode "404" khi không có tệp. "Bucket not found" là lỗi cấu hình, không phải thiếu tệp.
    const notFound = !/bucket/i.test(text) && (res.status === 404 || /"statusCode"\s*:\s*"?404/.test(text));
    if (notFound) return { res, notFound: true };
    throw new Error(`Supabase Storage lỗi ${res.status}: ${text.slice(0, 200)}`);
  }

  async put(key: string, data: Buffer, contentType = 'application/octet-stream'): Promise<void> {
    const { notFound } = await this.call(this.objectUrl(key), {
      method: 'POST',
      headers: this.headers({ 'Content-Type': contentType, 'x-upsert': 'true' }),
      body: new Uint8Array(data),
    });
    if (notFound) throw new Error('Supabase Storage không nhận tệp');
  }

  async get(key: string): Promise<Buffer | null> {
    const { res, notFound } = await this.call(this.objectUrl(key), { headers: this.headers() });
    return notFound ? null : Buffer.from(await res.arrayBuffer());
  }

  async remove(key: string): Promise<void> {
    await this.call(this.objectUrl(key), { method: 'DELETE', headers: this.headers() });
  }

  async list(folder: string): Promise<BlobInfo[]> {
    const out: BlobInfo[] = [];
    for (let offset = 0; ; offset += 100) {
      const { res, notFound } = await this.call(`${this.base}/object/list/${encodeURIComponent(this.bucket)}`, {
        method: 'POST',
        headers: this.headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefix: assertKey(folder), limit: 100, offset, sortBy: { column: 'name', order: 'desc' } }),
      });
      if (notFound) return out;
      const rows = (await res.json()) as { name: string; id: string | null; metadata: { size?: number } | null }[];
      // id null = thư mục con
      for (const r of rows) if (r.id) out.push({ key: `${folder}/${r.name}`, size: r.metadata?.size ?? 0 });
      if (rows.length < 100) return out;
    }
  }
}

/** Chọn kho theo biến môi trường: đủ SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY → đám mây, không thì đĩa máy chủ. */
export function createBlobStores(env: NodeJS.ProcessEnv = process.env): { primary: BlobStore; local: LocalBlobStore } {
  const local = new LocalBlobStore(env.STORAGE_DIR || 'uploads');
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && key) return { primary: new SupabaseBlobStore(url, key, env.STORAGE_BUCKET?.trim() || 'teacheros'), local };
  if (url || key) console.warn('[TeacherOS] Cần đặt đủ SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY để lưu tệp lên Supabase — đang lưu trên đĩa máy chủ.');
  return { primary: local, local };
}

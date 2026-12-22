import { gunzipSync, gzipSync } from 'node:zlib';
import { type Db, dumpDatabase, loadOrder, restoreDatabase, verifyBackup } from './backup-core';
import { BACKUP_KEEP, backupDate, backupName, BackupService } from './backup.service';

/** Database giả: 2 bảng, đủ để kiểm tra định dạng tệp (khôi phục thật được thử trong test/backup.e2e-spec.ts). */
function fakeDb(data: Record<string, object[]>): Db {
  return {
    $queryRawUnsafe: async <T>(sql: string, ...v: unknown[]) => {
      if (sql.includes('information_schema')) return Object.keys(data[v[0] as string]?.[0] ?? {}).map((name) => ({ name })) as T;
      if (sql.includes('pg_class')) return ['_prisma_migrations', ...Object.keys(data)].map((name) => ({ name })) as T;
      if (sql.includes('_prisma_migrations')) return [{ name: '20261220000000_x' }] as T;
      if (sql.includes('count(*)')) return [{ n: data.users.length }] as T;
      const t = /FROM "(\w+)"/.exec(sql)![1];
      const from = Number(/\(0,(\d+)\)/.exec(v[0] as string)![1]);
      return data[t].slice(from, from + 400).map((r, i) => ({ pos: `(0,${from + i + 1})`, row: JSON.stringify(r) })) as T;
    },
    $executeRawUnsafe: async () => 0,
  };
}

const users = Array.from({ length: 950 }, (_, i) => ({ id: i, name: `Nguyễn Văn ${i}\n"dòng 2"` }));

describe('sao lưu database', () => {
  it('ghi đủ mọi dòng qua nhiều trang, bỏ bảng phiên đăng nhập', async () => {
    const { data, counts } = await dumpDatabase(fakeDb({ users, refresh_tokens: [{ id: 1 }], classes: [] }));
    expect(counts).toEqual({ users: 950, classes: 0 });
    const v = await verifyBackup(data);
    expect(v.counts).toEqual(counts);
    expect(v.header.migration).toBe('20261220000000_x');
    expect(gunzipSync(data).toString()).not.toContain('refresh_tokens');
  });

  it('phát hiện tệp cắt cụt, thiếu dòng, hỏng, không đúng loại', async () => {
    const { data } = await dumpDatabase(fakeDb({ users }));
    const text = gunzipSync(data).toString().trimEnd().split('\n');
    await expect(verifyBackup(data.subarray(0, data.length - 200))).rejects.toThrow('hỏng');
    await expect(verifyBackup(gzipSync(text.slice(0, -1).join('\n')))).rejects.toThrow('cắt cụt');
    await expect(verifyBackup(gzipSync([...text.slice(0, 5), ...text.slice(6)].join('\n')))).rejects.toThrow('949/950');
    await expect(verifyBackup(gzipSync('{"a":1}\n'))).rejects.toThrow('không phải');
    await expect(verifyBackup(Buffer.from('abc'))).rejects.toThrow('hỏng');
  });

  it('từ chối khôi phục vào database đang có người dùng', async () => {
    const db = fakeDb({ users });
    const run = jest.spyOn(db, '$executeRawUnsafe');
    const { data } = await dumpDatabase(db);
    await expect(restoreDatabase(db, data)).rejects.toThrow('đang có 950 tài khoản');
    expect(run).not.toHaveBeenCalled();
  });

  it('nạp bảng cha trước bảng con', () => {
    const fks = [
      { child: 'a', parent: 'b', cols: ['x'] },
      { child: 'b', parent: 'c', cols: ['x'] },
      { child: 'b', parent: 'b', cols: ['y'] },
    ];
    expect(loadOrder(['a', 'b', 'c'], fks)).toEqual(['c', 'b', 'a']);
    expect(() => loadOrder(['a', 'b'], [fks[0], { child: 'b', parent: 'a', cols: ['z'] }])).toThrow('vòng');
  });
});

describe('BackupService', () => {
  function setup() {
    const files = new Map<string, Buffer>();
    const primary = {
      kind: 'supabase',
      put: async (k: string, d: Buffer) => void files.set(k, d),
      get: async (k: string) => files.get(k) ?? null,
      remove: async (k: string) => void files.delete(k),
      list: async () => [...files].map(([key, d]) => ({ key, size: d.length })),
    };
    const db = fakeDb({ users });
    const prisma = { $transaction: (fn: (tx: Db) => unknown) => fn(db) };
    return { files, primary, svc: new BackupService(prisma as never, { primary } as never, { nodeEnv: 'production' } as never) };
  }

  it('tên tệp chứa thời điểm tạo', () => {
    const d = new Date('2026-12-22T03:04:05Z');
    expect(backupName(d)).toBe('teacheros-20261222-030405.ndjson.gz');
    expect(backupDate(backupName(d))).toEqual(d);
    expect(backupDate('../x')).toBeNull();
  });

  it('chỉ tạo bản mới khi bản gần nhất quá 24 giờ, giữ đúng số bản mới nhất', async () => {
    const { svc, files } = setup();
    const t0 = Date.parse('2026-12-01T00:00:00Z');
    expect(await svc.runIfDue(new Date(t0))).toBe(true);
    expect(await svc.runIfDue(new Date(t0 + 3600_000))).toBe(false);
    for (let i = 1; i <= 16; i++) await svc.runIfDue(new Date(t0 + i * 24 * 3600_000));
    expect(files.size).toBe(BACKUP_KEEP);
    expect((await svc.list())[0].createdAt).toEqual(new Date(t0 + 16 * 24 * 3600_000));
  });

  it('kho ghi hỏng: báo lỗi và KHÔNG xoá bản cũ', async () => {
    const { svc, files, primary } = setup();
    const t0 = Date.parse('2026-12-01T00:00:00Z');
    for (let i = 0; i < BACKUP_KEEP; i++) await svc.create(new Date(t0 + i * 1000));
    primary.put = async (k, d) => void files.set(k, d.subarray(0, 50));
    await expect(svc.create(new Date(t0 + 99_000))).rejects.toThrow();
    expect(files.size).toBe(BACKUP_KEEP + 1);
    expect((await svc.status()).lastError?.message).toContain('hỏng');
  });
});

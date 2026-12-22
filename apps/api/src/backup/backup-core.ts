import { createGunzip, createGzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { pipeline, Readable } from 'node:stream';

/**
 * Sao lưu / khôi phục database dạng NDJSON nén gzip:
 *   dòng 1: tiêu đề {format, version, createdAt, migration, tables}
 *   {"$table": "users", "columns": [...]} rồi mỗi dòng một bản ghi JSON
 *   dòng cuối: {"$end": true, "counts": {...}} — thiếu dòng này = tệp bị cắt cụt, không khôi phục.
 * Dòng dữ liệu do PostgreSQL sinh (row_to_json) và được chép nguyên văn, không qua số thực của JavaScript.
 */
export interface Db {
  $queryRawUnsafe<T>(sql: string, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(sql: string, ...values: unknown[]): Promise<number>;
}

export const BACKUP_FORMAT = 'teacheros-backup';
export const BACKUP_VERSION = 1;
/** Phiên đăng nhập và mã đặt lại mật khẩu: ngắn hạn, nhạy cảm → không đưa vào bản sao lưu. */
export const SKIP_TABLES = ['_prisma_migrations', 'refresh_tokens', 'password_reset_tokens'];

export interface BackupHeader {
  format: string;
  version: number;
  createdAt: string;
  migration: string | null;
  tables: string[];
}

const IDENT = /^[A-Za-z_]\w*$/;
export function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`Tên không hợp lệ: ${name}`);
  return `"${name}"`;
}

async function listTables(db: Db): Promise<string[]> {
  const rows = await db.$queryRawUnsafe<{ name: string }[]>(
    `SELECT c.relname::text AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND n.nspname = 'public' ORDER BY 1`,
  );
  return rows.map((r) => r.name).filter((n) => !SKIP_TABLES.includes(n));
}

async function lastMigration(db: Db): Promise<string | null> {
  const rows = await db.$queryRawUnsafe<{ name: string }[]>(
    `SELECT migration_name::text AS name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name DESC LIMIT 1`,
  );
  return rows[0]?.name ?? null;
}

async function columnsOf(db: Db, table: string): Promise<string[]> {
  const rows = await db.$queryRawUnsafe<{ name: string }[]>(
    `SELECT column_name::text AS name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND is_generated = 'NEVER' ORDER BY ordinal_position`,
    table,
  );
  return rows.map((r) => r.name);
}

/** Đọc toàn bộ dữ liệu. Gọi trong một transaction REPEATABLE READ để mọi bảng cùng một thời điểm. */
export async function dumpDatabase(db: Db, now = new Date()): Promise<{ data: Buffer; counts: Record<string, number> }> {
  const tables = await listTables(db);
  const header: BackupHeader = { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now.toISOString(), migration: await lastMigration(db), tables };
  const gz = createGzip({ level: 6 });
  const chunks: Buffer[] = [];
  gz.on('data', (c: Buffer) => chunks.push(c));
  const finished = new Promise<void>((ok, bad) => gz.once('end', ok).once('error', bad));
  const write = async (s: string) => {
    if (!gz.write(s)) await new Promise<void>((r) => gz.once('drain', r));
  };
  const counts: Record<string, number> = {};
  await write(`${JSON.stringify(header)}\n`);
  for (const t of tables) {
    await write(`${JSON.stringify({ $table: t, columns: await columnsOf(db, t) })}\n`);
    counts[t] = 0;
    // Phân trang theo vị trí vật lý (ctid): không cần biết khóa chính, không quét lại từ đầu
    for (let last = '(0,0)'; ; ) {
      const rows = await db.$queryRawUnsafe<{ pos: string; row: string }[]>(
        `SELECT t.ctid::text AS pos, row_to_json(t)::text AS row FROM ${ident(t)} t WHERE t.ctid > $1::text::tid ORDER BY t.ctid LIMIT 400`,
        last,
      );
      if (!rows.length) break;
      await write(`${rows.map((r) => r.row).join('\n')}\n`);
      counts[t] += rows.length;
      last = rows[rows.length - 1].pos;
    }
  }
  await write(`${JSON.stringify({ $end: true, counts })}\n`);
  gz.end();
  await finished;
  return { data: Buffer.concat(chunks), counts };
}

async function* lines(data: Buffer): AsyncGenerator<string> {
  let failed: unknown = null;
  const src = pipeline(Readable.from([data]), createGunzip(), (e) => (failed = e ?? null));
  try {
    yield* createInterface({ input: src, crlfDelay: Infinity });
  } catch (e) {
    failed = e;
  }
  // Lỗi giải nén có thể đến qua vòng lặp hoặc qua pipeline tùy thời điểm
  if (failed) throw new Error('Tệp sao lưu bị hỏng (không giải nén được)');
}

/** Đọc hết tệp, đếm dòng từng bảng và đối chiếu dòng kết thúc. Ném lỗi nếu tệp hỏng hoặc bị cắt cụt. */
export async function verifyBackup(data: Buffer): Promise<{ header: BackupHeader; counts: Record<string, number> }> {
  let header: BackupHeader | null = null;
  let table: string | null = null;
  let end: Record<string, number> | null = null;
  const counts: Record<string, number> = {};
  for await (const line of lines(data)) {
    if (!line) continue;
    if (end) throw new Error('Tệp sao lưu có dữ liệu thừa sau dòng kết thúc');
    if (!header) {
      header = JSON.parse(line) as BackupHeader;
      if (header.format !== BACKUP_FORMAT) throw new Error('Đây không phải tệp sao lưu của TeacherOS');
      if (header.version > BACKUP_VERSION) throw new Error('Tệp sao lưu tạo từ phiên bản mới hơn');
    } else if (line.startsWith('{"$table":')) {
      table = (JSON.parse(line) as { $table: string }).$table;
      counts[table] = 0;
    } else if (line.startsWith('{"$end":')) end = (JSON.parse(line) as { counts: Record<string, number> }).counts;
    else if (table) counts[table]++;
  }
  if (!header || !end) throw new Error('Tệp sao lưu bị cắt cụt');
  for (const t of header.tables) if (counts[t] !== end[t]) throw new Error(`Bảng ${t}: thiếu dữ liệu (${counts[t] ?? 0}/${end[t]})`);
  return { header, counts };
}

export interface Fk {
  child: string;
  parent: string;
  cols: string[];
}

/** Thứ tự nạp bảng: bảng cha trước. Khóa ngoại trỏ về chính bảng đó được xử lý riêng. */
export function loadOrder(tables: string[], fks: Fk[]): string[] {
  const out: string[] = [];
  const left = new Set(tables);
  while (left.size) {
    const ready = [...left].filter((t) => !fks.some((f) => f.child === t && f.parent !== t && left.has(f.parent)));
    if (!ready.length) throw new Error(`Khóa ngoại vòng giữa: ${[...left].join(', ')}`);
    for (const t of ready) {
      left.delete(t);
      out.push(t);
    }
  }
  return out;
}

/**
 * Khôi phục vào một database MỚI (đã chạy `prisma migrate deploy`, chưa có tài khoản nào).
 * Từ chối nếu database đích đang có người dùng — không bao giờ ghi đè dữ liệu thật.
 */
export async function restoreDatabase(db: Db, data: Buffer): Promise<Record<string, number>> {
  const { header, counts } = await verifyBackup(data);
  const [{ n }] = await db.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM "users"`);
  if (n > 0) throw new Error(`Database đích đang có ${n} tài khoản. Chỉ khôi phục vào database trống.`);
  const target = await listTables(db);
  const unknown = header.tables.filter((t) => !target.includes(t) && counts[t] > 0);
  if (unknown.length) throw new Error(`Database đích thiếu bảng: ${unknown.join(', ')}. Chạy prisma migrate deploy trước.`);
  const tables = header.tables.filter((t) => target.includes(t));

  const fks: Fk[] = (
    await db.$queryRawUnsafe<{ child: string; parent: string; cols: string }[]>(
      `SELECT ch.relname::text AS child, pa.relname::text AS parent,
              (SELECT string_agg(a.attname::text, ',') FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)) AS cols
       FROM pg_constraint c
       JOIN pg_class ch ON ch.oid = c.conrelid JOIN pg_class pa ON pa.oid = c.confrelid
       JOIN pg_namespace s ON s.oid = c.connamespace
       WHERE c.contype = 'f' AND s.nspname = 'public'`,
    )
  ).map((f) => ({ ...f, cols: f.cols.split(',') }));
  const order = loadOrder(tables, fks);

  // Gom dữ liệu theo bảng (tệp xếp theo tên bảng, còn nạp phải theo khóa ngoại)
  const store = new Map<string, { columns: string[]; rows: string[] }>();
  let cur: { columns: string[]; rows: string[] } | null = null;
  let first = true;
  for await (const line of lines(data)) {
    if (first || !line) first = false;
    else if (line.startsWith('{"$table":')) {
      const h = JSON.parse(line) as { $table: string; columns: string[] };
      cur = { columns: h.columns, rows: [] };
      store.set(h.$table, cur);
    } else if (!line.startsWith('{"$end":')) cur?.rows.push(line);
  }

  // Dữ liệu mặc định do migration chèn sẵn (nếu có) nhường chỗ cho bản sao lưu
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map(ident).join(', ')} CASCADE`);
  const done: Record<string, number> = {};
  for (const t of order) {
    const { columns, rows } = store.get(t)!;
    const have = await columnsOf(db, t);
    const cols = columns.filter((c) => have.includes(c));
    const selfCols = fks.filter((f) => f.child === t && f.parent === t).flatMap((f) => f.cols);
    const list = cols.map(ident).join(', ');
    const picks = cols.map((c) => (selfCols.includes(c) ? 'NULL' : `r.${ident(c)}`)).join(', ');
    const source = `json_populate_recordset(NULL::${ident(t)}, $1::text::json) r`;
    const batches: string[] = [];
    for (let i = 0; i < rows.length; i += 200) batches.push(`[${rows.slice(i, i + 200).join(',')}]`);
    for (const b of batches) await db.$executeRawUnsafe(`INSERT INTO ${ident(t)} (${list}) SELECT ${picks} FROM ${source}`, b);
    for (const c of selfCols.filter((x) => cols.includes(x)))
      for (const b of batches) await db.$executeRawUnsafe(`UPDATE ${ident(t)} d SET ${ident(c)} = r.${ident(c)} FROM ${source} WHERE d."id" = r."id" AND r.${ident(c)} IS NOT NULL`, b);
    const [{ n: got }] = await db.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM ${ident(t)}`);
    if (got !== counts[t]) throw new Error(`Bảng ${t}: nạp ${got}/${counts[t]} dòng`);
    done[t] = got;
  }
  return done;
}

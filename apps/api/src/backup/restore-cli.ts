/**
 * Khôi phục bản sao lưu vào một database TRỐNG (chạy trong apps/api):
 *   DATABASE_URL=<database-mới> DIRECT_URL=<database-mới> npx prisma migrate deploy
 *   RESTORE_DATABASE_URL=<database-mới> node dist/backup/restore-cli.js teacheros-….ndjson.gz
 * Chỉ kiểm tra tệp, không ghi gì: thêm --check
 */
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { restoreDatabase, verifyBackup } from './backup-core';

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!file) throw new Error('Cần đường dẫn tệp sao lưu (.ndjson.gz)');
  const data = readFileSync(file);
  if (process.argv.includes('--check')) {
    const { header, counts } = await verifyBackup(data);
    console.log(`Tệp hợp lệ — tạo lúc ${header.createdAt}, migration ${header.migration}, ${Object.values(counts).reduce((a, b) => a + b, 0)} dòng`);
    return;
  }
  // Biến riêng, bắt buộc ghi rõ: Prisma tự đọc DATABASE_URL trong .env nên dùng biến đó có thể trỏ nhầm vào database thật
  const url = process.env.RESTORE_DATABASE_URL;
  if (!url) throw new Error('Cần đặt RESTORE_DATABASE_URL trỏ tới database trống sẽ nhận dữ liệu');
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    // Một transaction: lỗi giữa chừng thì database đích trở về trống như trước
    const done = await prisma.$transaction((tx) => restoreDatabase(tx, data), { timeout: 30 * 60_000, maxWait: 30_000 });
    for (const [t, n] of Object.entries(done)) if (n) console.log(`${t}: ${n}`);
    console.log('Khôi phục xong. Mọi người cần đăng nhập lại.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});

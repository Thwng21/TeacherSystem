/**
 * Seed dữ liệu KHỞI TẠO (không phải dữ liệu giả):
 *  - 3 vai trò hệ thống
 *  - Trường, năm học hiện hành + 2 học kỳ (từ biến môi trường)
 *  - (Tùy chọn, khi đặt SEED_TEACHER_EMAIL) tài khoản giáo viên + quản trị — bắt buộc đổi mật khẩu lần đầu.
 *    Mặc định giáo viên tự đăng ký tại /register.
 *  - Danh mục kho học liệu (Phase 4 dùng)
 * KHÔNG tạo học sinh, lớp hay điểm số mẫu. Chạy lại nhiều lần an toàn (idempotent).
 */
import { PrismaClient, RoleCode } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

function env(name: string, fallback?: string): string {
  const v = process.env[name]?.trim();
  if (v) return v;
  if (fallback !== undefined) return fallback;
  throw new Error(`Thiếu biến môi trường ${name}`);
}

const ROLES: { code: RoleCode; name: string; description: string }[] = [
  { code: 'SYSTEM_ADMIN', name: 'Quản trị hệ thống', description: 'Quản lý tài khoản, năm học, cấu hình, nhật ký' },
  { code: 'TEACHER', name: 'Giáo viên', description: 'Quản lý lớp được phân công, giảng dạy, đánh giá' },
  { code: 'STUDENT', name: 'Học sinh', description: 'Học tập, làm và nộp bài, xem kết quả của bản thân' },
  { code: 'OFFICE', name: 'Giáo vụ', description: 'Theo dõi điểm danh và quản lý hồ sơ học sinh trong trường' },
];

const LIBRARY_CATEGORIES = [
  ...[6, 7, 8, 9, 10, 11, 12].map((g) => ({ slug: `tin-hoc-${g}`, name: `Tin học lớp ${g}` })),
  { slug: 'scratch', name: 'Scratch' },
  { slug: 'word', name: 'Word' },
  { slug: 'excel', name: 'Excel' },
  { slug: 'powerpoint', name: 'PowerPoint' },
  { slug: 'internet', name: 'Internet' },
  { slug: 'an-toan-thong-tin', name: 'An toàn thông tin' },
  { slug: 'thuat-toan', name: 'Thuật toán' },
  { slug: 'lap-trinh', name: 'Lập trình' },
  { slug: 'stem', name: 'STEM' },
];

/** Năm học VN: ~05/09 → 31/05. HK I kết thúc giữa tháng 1. Có thể sửa ở trang quản trị. */
function academicYearDates(name: string) {
  const m = /^(\d{4})-(\d{4})$/.exec(name);
  if (!m || +m[2] !== +m[1] + 1) throw new Error('SEED_ACADEMIC_YEAR phải có dạng 2026-2027');
  const y = +m[1];
  const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
  return {
    start: d(`${y}-09-05`),
    end: d(`${y + 1}-05-31`),
    terms: [
      { name: 'Học kỳ I', order: 1, startDate: d(`${y}-09-05`), endDate: d(`${y + 1}-01-16`) },
      { name: 'Học kỳ II', order: 2, startDate: d(`${y + 1}-01-18`), endDate: d(`${y + 1}-05-31`) },
    ],
  };
}

async function main(): Promise<void> {
  for (const r of ROLES) {
    await prisma.role.upsert({ where: { code: r.code }, update: { name: r.name, description: r.description }, create: r });
  }

  const schoolCode = env('SEED_SCHOOL_CODE', 'THCS').toUpperCase();
  const school = await prisma.school.upsert({
    where: { code: schoolCode },
    update: {},
    create: { code: schoolCode, name: env('SEED_SCHOOL_NAME', 'Trường của thầy Thương') },
  });

  const yearName = env('SEED_ACADEMIC_YEAR', '2026-2027');
  const dates = academicYearDates(yearName);
  const existingYear = await prisma.academicYear.findUnique({ where: { schoolId_name: { schoolId: school.id, name: yearName } } });
  if (!existingYear) {
    const hasCurrent = await prisma.academicYear.findFirst({ where: { schoolId: school.id, isCurrent: true } });
    await prisma.academicYear.create({
      data: {
        schoolId: school.id,
        name: yearName,
        startDate: dates.start,
        endDate: dates.end,
        isCurrent: !hasCurrent,
        terms: { create: dates.terms },
      },
    });
  }

  // Mặc định giáo viên TỰ ĐĂNG KÝ ở /register (người đầu tiên là quản trị).
  // Chỉ tạo sẵn tài khoản khi đặt SEED_TEACHER_EMAIL (vd. máy chủ không mở đăng ký).
  const email = env('SEED_TEACHER_EMAIL', '').toLowerCase();
  const existingUser = email ? await prisma.user.findFirst({ where: { email } }) : null;
  if (!email) {
    console.warn('• Không tạo sẵn tài khoản giáo viên — mở /register để tạo tài khoản đầu tiên (quản trị).');
  } else if (!existingUser) {
    const password = env('SEED_TEACHER_PASSWORD', '');
    if (password.length < 8) {
      throw new Error('Đặt SEED_TEACHER_PASSWORD (≥ 8 ký tự, có chữ và số) trong apps/api/.env để tạo tài khoản đầu tiên');
    }
    const roles = await prisma.role.findMany({ where: { code: { in: ['SYSTEM_ADMIN', 'TEACHER'] } } });
    await prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 }),
        mustChangePassword: true,
        profile: {
          create: {
            fullName: env('SEED_TEACHER_FULLNAME', 'Thương'),
            displayName: env('SEED_TEACHER_DISPLAYNAME', 'Thầy Thương'),
            title: 'Giáo viên Tin học',
            preferences: { greeting: 'thầy' },
          },
        },
        roles: { create: roles.map((r) => ({ roleId: r.id })) },
        teacher: { create: { schoolId: school.id, subjects: ['Tin học'] } },
      },
    });
    console.warn(`✔ Đã tạo tài khoản ${email} (SYSTEM_ADMIN + TEACHER). Đăng nhập và đổi mật khẩu ngay.`);
  } else {
    console.warn(`• Tài khoản ${email} đã tồn tại — bỏ qua.`);
  }

  for (const [i, c] of LIBRARY_CATEGORIES.entries()) {
    await prisma.resourceCategory.upsert({ where: { slug: c.slug }, update: { name: c.name, order: i }, create: { ...c, order: i } });
  }

  console.warn(`✔ Seed hoàn tất: trường ${school.code}, năm học ${yearName}, ${ROLES.length} vai trò, ${LIBRARY_CATEGORIES.length} danh mục học liệu.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AcademicYear, Class, Gender, Prisma, School } from '@prisma/client';
import type { StudentCredential } from '@teacheros/shared';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import { AccessService } from '../common/access/access.service';
import { paginate, skipTake } from '../common/dto/pagination.dto';
import { AuthUser, RequestMeta } from '../common/types/auth-user';
import { compareVietnameseNames } from '../common/utils/text';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { StudentsQueryDto, TransferStudentDto, UpdateStudentDto } from './dto/students.dto';
import { readGuardians, type StudentContactData } from './contact';
import { buildStudentCodePrefix, formatStudentCode, nextStudentSequence, normalizeStudentCode } from './student-code';

export interface NewStudentRow {
  fullName: string;
  dateOfBirth?: Date | null;
  gender?: Gender | null;
  /** Mã có sẵn. Nếu trùng một học sinh đã có ở cùng trường → ghi danh học sinh đó vào lớp (không tạo tài khoản mới). */
  studentCode?: string | null;
  /** Mật khẩu giáo viên đặt sẵn (từ file Excel). Trống → hệ thống sinh mật khẩu tạm. Học sinh vẫn phải đổi khi đăng nhập lần đầu. */
  password?: string | null;
  /** Liên hệ gia đình; chỉ các trường có mặt mới được ghi */
  contact?: Partial<StudentContactData> | null;
}

export interface EnrollResult {
  /** Tài khoản mới — mật khẩu tạm CHỈ có ở đây, không được lưu. */
  credentials: StudentCredential[];
  /** Học sinh đã có tài khoản, được ghi danh thêm vào lớp. */
  enrolled: { studentId: string; studentCode: string; fullName: string }[];
  /** Đã ở trong lớp, bỏ qua. */
  skipped: { studentCode: string; fullName: string; reason: string }[];
}

export type ClassContext = Class & { school: School; academicYear: AcademicYear };

/** Dữ liệu ghi vào bảng liên hệ: trường không có thì bỏ qua, rỗng thì xoá. */
function contactData(c: { phone?: string | null; address?: string | null; note?: string | null; guardians?: { relation: string; name: string; phone: string }[] }) {
  return {
    phone: c.phone === undefined ? undefined : c.phone || null,
    address: c.address === undefined ? undefined : c.address || null,
    note: c.note === undefined ? undefined : c.note?.trim() || null,
    guardians: c.guardians?.filter((g) => g.name || g.phone).map((g) => ({ relation: g.relation, name: g.name, phone: g.phone })),
  };
}
const saveContact = (tx: Tx, studentId: string, c: Parameters<typeof contactData>[0]) => {
  const data = contactData(c);
  return tx.studentContact.upsert({ where: { studentId }, create: { studentId, ...data }, update: data });
};

const toDate = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00.000Z`);

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  // ───────────────────────── Tạo & ghi danh ─────────────────────────

  async addToClass(actor: AuthUser, klass: ClassContext, rows: NewStudentRow[], meta: RequestMeta): Promise<EnrollResult> {
    if (rows.length === 0) throw new BadRequestException('Danh sách học sinh trống');
    if (rows.length > 200) throw new BadRequestException('Mỗi lần tối đa 200 học sinh');

    // 1. Mã tự nhập: không trùng nhau trong danh sách
    const customCodes = rows.map((r) => (r.studentCode ? normalizeStudentCode(r.studentCode) : null));
    const seen = new Set<string>();
    for (const c of customCodes) {
      if (!c) continue;
      if (seen.has(c)) throw new BadRequestException(`Mã học sinh ${c} xuất hiện nhiều lần trong danh sách`);
      seen.add(c);
    }

    // 2. Mã trùng học sinh đã có ở cùng trường → ghi danh; trùng tài khoản khác → lỗi
    const codes = [...seen];
    const existingStudents = codes.length
      ? await this.prisma.student.findMany({
          where: { schoolId: klass.schoolId, studentCode: { in: codes }, deletedAt: null },
          include: { user: { include: { profile: true } }, memberships: { where: { classId: klass.id, status: 'ACTIVE' } } },
        })
      : [];
    const existingByCode = new Map(existingStudents.map((s) => [s.studentCode, s]));
    const newCodes = codes.filter((c) => !existingByCode.has(c));
    if (newCodes.length) {
      const taken = await this.prisma.user.findMany({
        where: { OR: newCodes.map((c) => ({ username: { equals: c, mode: 'insensitive' as const } })) },
        select: { username: true },
      });
      if (taken.length) {
        throw new ConflictException(`Mã học sinh đã được dùng cho tài khoản khác: ${taken.map((t) => t.username).join(', ')}`);
      }
    }

    const toCreate: { row: NewStudentRow; code: string | null }[] = [];
    const toEnroll: typeof existingStudents = [];
    const skipped: EnrollResult['skipped'] = [];
    /** Học sinh đã có tài khoản: file có liên hệ thì cập nhật luôn */
    const contacts: { studentId: string; contact: Partial<StudentContactData> }[] = [];
    rows.forEach((row, i) => {
      const code = customCodes[i];
      const existing = code ? existingByCode.get(code) : undefined;
      if (!existing) return toCreate.push({ row, code });
      const name = existing.user.profile?.fullName ?? row.fullName;
      if (row.contact) contacts.push({ studentId: existing.id, contact: row.contact });
      if (existing.memberships.length) skipped.push({ studentCode: existing.studentCode, fullName: name, reason: row.contact ? 'Đã ở trong lớp, đã cập nhật liên hệ' : 'Đã ở trong lớp' });
      else toEnroll.push(existing);
    });

    // 3. Băm mật khẩu tạm NGOÀI transaction (argon2 tốn CPU) để transaction ngắn
    const studentRole = await this.prisma.role.findUniqueOrThrow({ where: { code: 'STUDENT' } });
    const prepared = await Promise.all(
      toCreate.map(async (item) => {
        const temporaryPassword = item.row.password || this.passwords.generateTemporary();
        return { ...item, temporaryPassword, passwordHash: await this.passwords.hash(temporaryPassword) };
      }),
    );

    const prefix = buildStudentCodePrefix(klass.school.code, klass.academicYear.startDate);

    return this.prisma.$transaction(
      async (tx) => {
        // Khóa theo tiền tố mã để hai thao tác đồng thời không sinh trùng mã
        await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtext(${prefix}))) AS l`;

        const used = await tx.user.findMany({ where: { username: { startsWith: prefix } }, select: { username: true } });
        const usedSet = new Set(used.map((u) => u.username!));
        let seq = nextStudentSequence(prefix, usedSet);

        const agg = await tx.classMember.aggregate({ where: { classId: klass.id }, _max: { studentNumber: true } });
        let number = agg._max.studentNumber ?? 0;

        const credentials: StudentCredential[] = [];
        for (const item of prepared) {
          let code = item.code;
          if (!code) {
            do code = formatStudentCode(prefix, seq++);
            while (usedSet.has(code));
          }
          usedSet.add(code);
          const user = await tx.user.create({
            data: {
              username: code,
              passwordHash: item.passwordHash,
              mustChangePassword: true,
              profile: { create: { fullName: item.row.fullName } },
              roles: { create: { roleId: studentRole.id } },
              student: {
                create: {
                  schoolId: klass.schoolId,
                  studentCode: code,
                  dateOfBirth: item.row.dateOfBirth ?? null,
                  gender: item.row.gender ?? null,
                  memberships: { create: { classId: klass.id, studentNumber: ++number } },
                  contact: item.row.contact ? { create: contactData(item.row.contact) } : undefined,
                },
              },
            },
            include: { student: { select: { id: true } } },
          });
          credentials.push({
            studentId: user.student!.id,
            studentCode: code,
            fullName: item.row.fullName,
            className: klass.name,
            temporaryPassword: item.temporaryPassword,
          });
        }

        const enrolled: EnrollResult['enrolled'] = [];
        for (const s of toEnroll) {
          await tx.classMember.create({ data: { classId: klass.id, studentId: s.id, studentNumber: ++number } });
          enrolled.push({ studentId: s.id, studentCode: s.studentCode, fullName: s.user.profile?.fullName ?? '' });
        }

        for (const c of contacts) await saveContact(tx, c.studentId, c.contact);

        await this.audit.log(
          {
            actorId: actor.id,
            action: 'class.add_students',
            entityType: 'class',
            entityId: klass.id,
            metadata: { created: credentials.length, enrolled: enrolled.length, skipped: skipped.length },
            ip: meta.ip,
          },
          tx,
        );
        return { credentials, enrolled, skipped };
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  }

  // ───────────────────────── Tra cứu ─────────────────────────

  async list(actor: AuthUser, q: StudentsQueryDto) {
    const classIds = await this.access.manageableClassIds(actor);
    if (q.classId && classIds && !classIds.includes(q.classId)) {
      throw new ForbiddenException('Bạn không có quyền truy cập lớp này');
    }
    const memberFilter: Prisma.ClassMemberWhereInput | undefined = q.classId
      ? { status: 'ACTIVE', classId: q.classId }
      : classIds
        ? { status: 'ACTIVE', classId: { in: classIds } }
        : undefined;
    const search = q.search?.trim();
    const where: Prisma.StudentWhereInput = {
      deletedAt: null,
      memberships: memberFilter ? { some: memberFilter } : undefined,
      user: q.accountStatus ? { status: q.accountStatus } : undefined,
      OR: search
        ? [
            { studentCode: { contains: search, mode: 'insensitive' } },
            { user: { profile: { fullName: { contains: search, mode: 'insensitive' } } } },
          ]
        : undefined,
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.student.findMany({
        where,
        orderBy: { studentCode: q.sortOrder },
        ...skipTake(q),
        include: {
          user: { select: { status: true, lastLoginAt: true, mustChangePassword: true, profile: { select: { fullName: true } } } },
          memberships: {
            where: { status: 'ACTIVE', class: { deletedAt: null } },
            include: { class: { select: { id: true, name: true, gradeLevel: true } } },
          },
        },
      }),
      this.prisma.student.count({ where }),
    ]);
    return paginate(rows.map((s) => this.toListItem(s)), total, q);
  }

  private toListItem(s: {
    id: string;
    studentCode: string;
    dateOfBirth: Date | null;
    gender: Gender | null;
    user: { status: string; lastLoginAt: Date | null; mustChangePassword: boolean; profile: { fullName: string } | null };
    memberships: { class: { id: string; name: string; gradeLevel: number } }[];
  }) {
    return {
      id: s.id,
      studentCode: s.studentCode,
      fullName: s.user.profile?.fullName ?? '',
      dateOfBirth: s.dateOfBirth,
      gender: s.gender,
      accountStatus: s.user.status,
      lastLoginAt: s.user.lastLoginAt,
      mustChangePassword: s.user.mustChangePassword,
      classes: s.memberships.map((m) => m.class),
    };
  }

  /** Danh sách lớp (roster) — sắp theo số thứ tự, rồi theo tên kiểu Việt Nam. */
  async roster(classId: string, status: 'ACTIVE' | 'TRANSFERRED' | 'LEFT', search?: string) {
    const term = search?.trim();
    const members = await this.prisma.classMember.findMany({
      where: {
        classId,
        status,
        student: {
          deletedAt: null,
          OR: term
            ? [
                { studentCode: { contains: term, mode: 'insensitive' } },
                { user: { profile: { fullName: { contains: term, mode: 'insensitive' } } } },
              ]
            : undefined,
        },
      },
      include: {
        student: {
          include: { user: { select: { status: true, lastLoginAt: true, mustChangePassword: true, lockedUntil: true, profile: { select: { fullName: true } } } }, contact: { select: { guardians: true } } },
        },
      },
    });
    const now = new Date();
    return members
      .map((m) => ({
        memberId: m.id,
        studentId: m.studentId,
        studentNumber: m.studentNumber,
        studentCode: m.student.studentCode,
        fullName: m.student.user.profile?.fullName ?? '',
        dateOfBirth: m.student.dateOfBirth,
        gender: m.student.gender,
        membershipStatus: m.status,
        joinedAt: m.joinedAt,
        leftAt: m.leftAt,
        accountStatus: m.student.user.status,
        locked: Boolean(m.student.user.lockedUntil && m.student.user.lockedUntil > now),
        lastLoginAt: m.student.user.lastLoginAt,
        mustChangePassword: m.student.user.mustChangePassword,
        guardians: readGuardians(m.student.contact?.guardians),
      }))
      .sort((a, b) => compareVietnameseNames(a.fullName, b.fullName));
  }

  async me(actor: AuthUser) {
    if (!actor.studentId) throw new NotFoundException('Tài khoản không gắn với học sinh');
    const s = await this.prisma.student.findUniqueOrThrow({
      where: { id: actor.studentId },
      include: {
        user: { select: { profile: { select: { fullName: true, displayName: true } } } },
        school: { select: { name: true } },
        memberships: {
          where: { status: 'ACTIVE', class: { deletedAt: null } },
          include: {
            class: {
              include: {
                academicYear: { select: { name: true } },
                teachers: {
                  where: { unassignedAt: null },
                  include: { teacher: { include: { user: { select: { profile: { select: { fullName: true, displayName: true } } } } } } },
                },
              },
            },
          },
        },
      },
    });
    return {
      id: s.id,
      studentCode: s.studentCode,
      fullName: s.user.profile?.fullName ?? '',
      displayName: s.user.profile?.displayName ?? null,
      school: s.school.name,
      classes: s.memberships.map((m) => ({
        id: m.class.id,
        name: m.class.name,
        gradeLevel: m.class.gradeLevel,
        academicYear: m.class.academicYear.name,
        room: m.class.room,
        teachers: m.class.teachers.map((t) => ({
          role: t.role,
          subject: t.subject,
          name: t.teacher.user.profile?.displayName ?? t.teacher.user.profile?.fullName ?? '',
        })),
      })),
    };
  }

  async get(actor: AuthUser, id: string) {
    await this.access.assertCanManageStudent(actor, id);
    const s = await this.prisma.student.findUniqueOrThrow({
      where: { id },
      include: {
        user: { select: { status: true, lastLoginAt: true, mustChangePassword: true, lockedUntil: true, createdAt: true, profile: { select: { fullName: true } } } },
        contact: true,
        memberships: {
          orderBy: { joinedAt: 'desc' },
          include: { class: { select: { id: true, name: true, gradeLevel: true, deletedAt: true, academicYear: { select: { name: true } } } } },
        },
      },
    });
    return {
      id: s.id,
      studentCode: s.studentCode,
      fullName: s.user.profile?.fullName ?? '',
      dateOfBirth: s.dateOfBirth,
      gender: s.gender,
      accountStatus: s.user.status,
      locked: Boolean(s.user.lockedUntil && s.user.lockedUntil > new Date()),
      mustChangePassword: s.user.mustChangePassword,
      lastLoginAt: s.user.lastLoginAt,
      createdAt: s.user.createdAt,
      contact: { phone: s.contact?.phone ?? null, address: s.contact?.address ?? null, note: s.contact?.note ?? null, guardians: readGuardians(s.contact?.guardians) },
      memberships: s.memberships.map((m) => ({
        id: m.id,
        status: m.status,
        joinedAt: m.joinedAt,
        leftAt: m.leftAt,
        studentNumber: m.studentNumber,
        class: { id: m.class.id, name: m.class.name, gradeLevel: m.class.gradeLevel, academicYear: m.class.academicYear.name, archived: Boolean(m.class.deletedAt) },
      })),
    };
  }

  // ───────────────────────── Thay đổi ─────────────────────────

  async update(actor: AuthUser, id: string, dto: UpdateStudentDto, meta: RequestMeta) {
    const student = await this.access.assertCanManageStudent(actor, id);
    await this.prisma.$transaction(async (tx) => {
      if (dto.fullName) await tx.profile.update({ where: { userId: student.userId }, data: { fullName: dto.fullName } });
      await tx.student.update({
        where: { id },
        data: {
          dateOfBirth: dto.dateOfBirth === undefined ? undefined : dto.dateOfBirth ? toDate(dto.dateOfBirth) : null,
          gender: dto.gender === undefined ? undefined : dto.gender,
        },
      });
      if (dto.contact) await saveContact(tx, id, dto.contact);
      await this.audit.log(
        { actorId: actor.id, action: 'student.update', entityType: 'student', entityId: id, metadata: { fields: Object.keys(dto) }, ip: meta.ip },
        tx,
      );
    });
    return this.get(actor, id);
  }

  /** Cấp mật khẩu tạm mới cho nhiều học sinh (đã được kiểm tra quyền bởi caller). */
  async issueTemporaryPasswords(
    actor: AuthUser,
    students: { id: string; userId: string; studentCode: string; fullName: string; className?: string }[],
    meta: RequestMeta,
    action = 'student.reset_password',
  ): Promise<StudentCredential[]> {
    const prepared = await Promise.all(
      students.map(async (s) => {
        const temporaryPassword = this.passwords.generateTemporary();
        return { ...s, temporaryPassword, passwordHash: await this.passwords.hash(temporaryPassword) };
      }),
    );
    const now = new Date();
    await this.prisma.$transaction(
      async (tx: Tx) => {
        for (const s of prepared) {
          await tx.user.update({
            where: { id: s.userId },
            data: { passwordHash: s.passwordHash, mustChangePassword: true, passwordChangedAt: now, failedLoginCount: 0, lockedUntil: null },
          });
        }
        await tx.refreshToken.updateMany({ where: { userId: { in: prepared.map((p) => p.userId) }, revokedAt: null }, data: { revokedAt: now } });
        await this.audit.log(
          {
            actorId: actor.id,
            action,
            entityType: 'student',
            entityId: prepared.length === 1 ? prepared[0].id : null,
            metadata: { count: prepared.length },
            ip: meta.ip,
          },
          tx,
        );
      },
      { timeout: 60_000 },
    );
    return prepared.map((p) => ({
      studentId: p.id,
      studentCode: p.studentCode,
      fullName: p.fullName,
      className: p.className,
      temporaryPassword: p.temporaryPassword,
    }));
  }

  async resetPassword(actor: AuthUser, id: string, meta: RequestMeta): Promise<StudentCredential> {
    const s = await this.access.assertCanManageStudent(actor, id);
    const [credential] = await this.issueTemporaryPasswords(
      actor,
      [{ id: s.id, userId: s.userId, studentCode: s.studentCode, fullName: s.user.profile?.fullName ?? '' }],
      meta,
    );
    return credential;
  }

  async transfer(actor: AuthUser, id: string, dto: TransferStudentDto, meta: RequestMeta) {
    if (dto.fromClassId === dto.toClassId) throw new BadRequestException('Lớp chuyển đến phải khác lớp hiện tại');
    await this.access.assertCanManageStudent(actor, id);
    const from = await this.access.assertCanManageClass(actor, dto.fromClassId);
    const to = await this.access.assertCanManageClass(actor, dto.toClassId);
    if (from.schoolId !== to.schoolId) throw new BadRequestException('Chỉ chuyển lớp trong cùng một trường');
    if (from.academicYearId !== to.academicYearId) {
      throw new BadRequestException('Chỉ chuyển lớp trong cùng năm học. Sang năm học mới, hãy ghi danh bằng mã học sinh.');
    }

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.classMember.findFirst({ where: { classId: from.id, studentId: id, status: 'ACTIVE' } });
      if (!current) throw new BadRequestException(`Học sinh không đang học lớp ${from.name}`);
      const already = await tx.classMember.findFirst({ where: { classId: to.id, studentId: id, status: 'ACTIVE' } });
      if (already) throw new ConflictException(`Học sinh đã ở lớp ${to.name}`);

      const now = new Date();
      await tx.classMember.update({ where: { id: current.id }, data: { status: 'TRANSFERRED', leftAt: now } });
      const agg = await tx.classMember.aggregate({ where: { classId: to.id }, _max: { studentNumber: true } });
      await tx.classMember.create({ data: { classId: to.id, studentId: id, studentNumber: (agg._max.studentNumber ?? 0) + 1 } });
      await this.audit.log(
        { actorId: actor.id, action: 'student.transfer', entityType: 'student', entityId: id, metadata: { from: from.id, to: to.id }, ip: meta.ip },
        tx,
      );
      return { studentId: id, from: { id: from.id, name: from.name }, to: { id: to.id, name: to.name } };
    });
  }

  async setAccountStatus(actor: AuthUser, id: string, status: 'ACTIVE' | 'INACTIVE', meta: RequestMeta) {
    const s = await this.access.assertCanManageStudent(actor, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: s.userId },
        data: { status, ...(status === 'ACTIVE' ? { lockedUntil: null, failedLoginCount: 0 } : {}) },
      });
      if (status === 'INACTIVE') {
        await tx.refreshToken.updateMany({ where: { userId: s.userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      await this.audit.log(
        { actorId: actor.id, action: status === 'ACTIVE' ? 'student.activate' : 'student.deactivate', entityType: 'student', entityId: id, ip: meta.ip },
        tx,
      );
    });
    return { id, accountStatus: status };
  }
}

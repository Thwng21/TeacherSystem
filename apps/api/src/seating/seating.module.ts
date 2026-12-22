import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Prisma } from '@prisma/client';
import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { normalizeSeating, type SeatingLayout } from '@teacheros/shared';
import { AccessService } from '../common/access/access.service';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';

const MAX_PLANS = 10;

export class SavePlanDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsObject()
  layout?: Record<string, unknown>;
}

/** Sơ đồ chỗ ngồi: mỗi giáo viên có sơ đồ riêng cho lớp (phòng máy, phòng học…). */
@Injectable()
export class SeatingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  private async scope(user: AuthUser, classId: string) {
    if (!user.teacherId) throw new ForbiddenException('Chỉ giáo viên mới xếp chỗ ngồi');
    const klass = await this.access.assertCanManageClass(user, classId);
    const members = await this.prisma.classMember.findMany({
      where: { classId, status: 'ACTIVE', student: { deletedAt: null } },
      orderBy: { studentNumber: 'asc' },
      select: { studentNumber: true, student: { select: { id: true, studentCode: true, gender: true, user: { select: { profile: { select: { fullName: true } } } } } } },
    });
    const students = members.map((m) => ({
      id: m.student.id,
      number: m.studentNumber,
      code: m.student.studentCode,
      fullName: m.student.user.profile?.fullName ?? m.student.studentCode,
      gender: m.student.gender,
    }));
    return { klass, students, ids: students.map((s) => s.id), teacherId: user.teacherId };
  }

  private view(p: { id: string; name: string; layout: Prisma.JsonValue; updatedAt: Date }, ids: string[]) {
    return { id: p.id, name: p.name, layout: normalizeSeating(p.layout, ids), updatedAt: p.updatedAt };
  }

  async get(user: AuthUser, classId: string) {
    const { klass, students, ids, teacherId } = await this.scope(user, classId);
    const plans = await this.prisma.seatingPlan.findMany({ where: { classId, teacherId }, orderBy: { createdAt: 'asc' } });
    return { class: { id: klass.id, name: klass.name, room: klass.room }, students, plans: plans.map((p) => this.view(p, ids)) };
  }

  async create(user: AuthUser, classId: string, dto: SavePlanDto) {
    const { ids, teacherId } = await this.scope(user, classId);
    if ((await this.prisma.seatingPlan.count({ where: { classId, teacherId } })) >= MAX_PLANS) throw new BadRequestException(`Mỗi lớp lưu tối đa ${MAX_PLANS} sơ đồ`);
    const layout: SeatingLayout = normalizeSeating(dto.layout, ids);
    const p = await this.prisma.seatingPlan.create({
      data: { classId, teacherId, name: dto.name?.trim() || 'Sơ đồ chính', layout: layout as unknown as Prisma.InputJsonValue },
    });
    return this.view(p, ids);
  }

  async save(user: AuthUser, classId: string, id: string, dto: SavePlanDto) {
    const { ids, teacherId } = await this.scope(user, classId);
    const p = await this.prisma.seatingPlan.findFirst({ where: { id, classId, teacherId } });
    if (!p) throw new NotFoundException('Không tìm thấy sơ đồ');
    const saved = await this.prisma.seatingPlan.update({
      where: { id },
      data: {
        ...(dto.name?.trim() ? { name: dto.name.trim() } : {}),
        ...(dto.layout ? { layout: normalizeSeating(dto.layout, ids) as unknown as Prisma.InputJsonValue } : {}),
      },
    });
    return this.view(saved, ids);
  }

  async remove(user: AuthUser, classId: string, id: string) {
    const { teacherId } = await this.scope(user, classId);
    const r = await this.prisma.seatingPlan.deleteMany({ where: { id, classId, teacherId } });
    if (!r.count) throw new NotFoundException('Không tìm thấy sơ đồ');
  }
}

@ApiTags('Seating')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('seating/classes/:classId')
export class SeatingController {
  constructor(private readonly seating: SeatingService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách lớp và các sơ đồ chỗ ngồi của giáo viên' })
  get(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.seating.get(user, classId);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Body() dto: SavePlanDto) {
    return this.seating.create(user, classId, dto);
  }

  @Put(':id')
  save(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SavePlanDto) {
    return this.seating.save(user, classId, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.seating.remove(user, classId, id);
  }
}

@Module({ controllers: [SeatingController], providers: [SeatingService] })
export class SeatingModule {}

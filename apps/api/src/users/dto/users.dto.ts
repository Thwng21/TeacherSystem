import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsEnum, IsIn, IsObject, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { RoleCode, UserStatus } from '@prisma/client';
import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE, REASONS_MAX } from '@teacheros/shared';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

const trimName = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : value;

export class UsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RoleCode })
  @IsOptional()
  @IsEnum(RoleCode)
  role?: RoleCode;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ enum: ['createdAt', 'lastLoginAt', 'email'] })
  @IsOptional()
  @IsIn(['createdAt', 'lastLoginAt', 'email'])
  sortBy: 'createdAt' | 'lastLoginAt' | 'email' = 'createdAt';
}

export class CreateTeacherDto {
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(255)
  email: string;

  @ApiProperty()
  @Transform(trimName)
  @IsString()
  @MinLength(2, { message: 'Họ tên quá ngắn' })
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ description: PASSWORD_RULE_MESSAGE })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  password: string;

  @ApiProperty()
  @IsUUID()
  schoolId: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  makeAdmin?: boolean;
}

export class ChangeEmailDto {
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(255)
  email: string;

  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Nhập mật khẩu hiện tại để xác nhận' })
  @MaxLength(72)
  currentPassword: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'] })
  @IsIn(['ACTIVE', 'INACTIVE'])
  status: 'ACTIVE' | 'INACTIVE';
}

/** Chỉ các mục được gửi mới thay đổi; giá trị được làm sạch bằng normalizeSettings. */
export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  startPage?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  hiddenNav?: unknown[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(REASONS_MAX)
  reasons?: unknown[];

  @IsOptional()
  @IsBoolean()
  helpOpen?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  muted?: unknown[];

  @IsOptional()
  @IsObject()
  quiet?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  phoneToParents?: boolean;

  @ApiPropertyOptional({ description: 'Số điện thoại; chuỗi rỗng = xóa' })
  @IsOptional()
  @Matches(/^([0-9 +().-]{8,20})?$/, { message: 'Số điện thoại không hợp lệ' })
  phone?: string;
}

export class UpdateMyProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimName)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional({ description: 'Tên hiển thị, vd "Thầy Thương"' })
  @IsOptional()
  @Transform(trimName)
  @IsString()
  @MaxLength(120)
  displayName?: string;

  @ApiPropertyOptional({ description: 'Tên trường đang dạy; chuỗi rỗng = xóa' })
  @IsOptional()
  @Transform(trimName)
  @IsString()
  @MaxLength(200)
  schoolName?: string;

  @ApiPropertyOptional({ description: 'Chức danh, vd "Giáo viên Tin học"' })
  @IsOptional()
  @Transform(trimName)
  @IsString()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  bio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[0-9 +().-]{8,20}$/, { message: 'Số điện thoại không hợp lệ' })
  phone?: string;
}

export class DeleteUserDto {
  @ApiProperty({ description: 'Email / ten dang nhap cua tai khoan, go lai de xac nhan' })
  @IsString()
  @MaxLength(255)
  confirm: string;

  @ApiPropertyOptional({ description: 'Giao vien: xoa luon cac lop chi do giao vien nay phu trach' })
  @IsOptional()
  @IsBoolean()
  deleteClasses?: boolean;

  @ApiPropertyOptional({ description: 'Kem deleteClasses: xoa luon tai khoan hoc sinh chi hoc o cac lop do' })
  @IsOptional()
  @IsBoolean()
  deleteStudents?: boolean;
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ClassMemberStatus, Gender } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsDateString, IsEnum, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { cleanPhone, MAX_GUARDIANS } from '../contact';

/** Chữ cái (có dấu), chữ số, khoảng trắng, nháy, chấm, gạch nối — cho phép tên tạm như "Học sinh 02". */
export const NAME_PATTERN = /^[\p{L}\p{M}\p{N}' .-]+$/u;
/** Mật khẩu do giáo viên đặt khi nhập danh sách: 4–64 ký tự, không khoảng trắng. */
export const IMPORT_PASSWORD_PATTERN = /^\S{4,64}$/;
const cleanName = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : value;

/** Số đúng thì đưa về 0xxxxxxxxx, số sai giữ nguyên để bước kiểm tra bên dưới báo lỗi */
const phone = ({ value }: { value: unknown }) => (typeof value === 'string' ? (cleanPhone(value) ?? value) : value);
const PHONE = /^(0\d{9,10})?$/;
const PHONE_MESSAGE = { message: 'Số điện thoại không hợp lệ' };

export class GuardianDto {
  @Transform(cleanName)
  @IsString()
  @MaxLength(30)
  relation: string;

  @Transform(cleanName)
  @IsString()
  @MaxLength(120, { message: 'Tên phụ huynh quá dài' })
  name: string;

  @Transform(phone)
  @IsString()
  @Matches(PHONE, PHONE_MESSAGE)
  phone: string;
}

/** Trường nào không gửi thì giữ nguyên; gửi rỗng là xoá. */
export class StudentContactDto {
  @IsOptional()
  @Transform(phone)
  @IsString()
  @Matches(PHONE, PHONE_MESSAGE)
  phone?: string;

  @IsOptional()
  @Transform(cleanName)
  @IsString()
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_GUARDIANS)
  @ValidateNested({ each: true })
  @Type(() => GuardianDto)
  guardians?: GuardianDto[];
}

export class StudentInputDto {
  @ApiProperty({ example: 'Nguyễn Văn An' })
  @Transform(cleanName)
  @IsString()
  @MinLength(2, { message: 'Họ tên quá ngắn' })
  @MaxLength(120, { message: 'Họ tên quá dài' })
  @Matches(NAME_PATTERN, { message: 'Họ tên chỉ gồm chữ, số và khoảng trắng' })
  fullName: string;

  @ApiPropertyOptional({ example: '2014-03-21' })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'Ngày sinh không hợp lệ' })
  dateOfBirth?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @ApiPropertyOptional({ description: 'Mã học sinh có sẵn của trường. Để trống để hệ thống tự sinh.' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? value.trim().toUpperCase() : undefined))
  @Matches(/^[A-Z0-9]{3,32}$/, { message: 'Mã học sinh gồm 3–32 chữ in hoa hoặc số' })
  studentCode?: string;

  @ApiPropertyOptional({ type: StudentContactDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => StudentContactDto)
  contact?: StudentContactDto;
}

export class UpdateStudentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(cleanName)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(NAME_PATTERN, { message: 'Họ tên chỉ gồm chữ, số và khoảng trắng' })
  fullName?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'Ngày sinh không hợp lệ' })
  dateOfBirth?: string | null;

  @ApiPropertyOptional({ enum: Gender, nullable: true })
  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender | null;

  @ApiPropertyOptional({ type: StudentContactDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => StudentContactDto)
  contact?: StudentContactDto;
}

export class StudentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classId?: string;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'], description: 'Trạng thái tài khoản' })
  @IsOptional()
  @IsIn(['ACTIVE', 'INACTIVE'])
  accountStatus?: 'ACTIVE' | 'INACTIVE';
}

export class TransferStudentDto {
  @ApiProperty()
  @IsUUID()
  fromClassId: string;

  @ApiProperty()
  @IsUUID()
  toClassId: string;
}

export class ClassStudentsQueryDto {
  @ApiPropertyOptional({ enum: ClassMemberStatus, default: 'ACTIVE' })
  @IsOptional()
  @IsEnum(ClassMemberStatus)
  status: ClassMemberStatus = 'ACTIVE';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

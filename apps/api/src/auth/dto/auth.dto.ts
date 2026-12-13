import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MAX, PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE } from '@teacheros/shared';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class TeacherLoginDto {
  @ApiProperty({ example: 'thay.thuong@example.edu.vn' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(255)
  email: string;

  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu' })
  @MaxLength(PASSWORD_MAX)
  password: string;
}

export class StudentLoginDto {
  @ApiProperty({ example: 'THCS260001', description: 'Mã học sinh do giáo viên cấp' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z0-9]{3,32}$/, { message: 'Mã học sinh không hợp lệ' })
  studentCode: string;

  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu' })
  @MaxLength(PASSWORD_MAX)
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(PASSWORD_MAX)
  currentPassword: string;

  @ApiProperty({ description: PASSWORD_RULE_MESSAGE })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  newPassword: string;
}

export class RegisterTeacherDto {
  @ApiProperty({ example: 'Nguyễn Văn Thương' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value))
  @IsString()
  @MinLength(2, { message: 'Họ tên quá ngắn' })
  @MaxLength(120)
  @Matches(/^[\p{L}\p{M}' .-]+$/u, { message: 'Họ tên chỉ gồm chữ cái và khoảng trắng' })
  fullName: string;

  @ApiProperty({ example: 'thay.thuong@example.edu.vn' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(255)
  email: string;

  @ApiProperty({ description: PASSWORD_RULE_MESSAGE })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  password: string;
}

export class RegisterAdminDto extends RegisterTeacherDto {
  @ApiProperty({ description: 'Mã thiết lập ADMIN_SETUP_KEY trong apps/api/.env' })
  @IsString()
  @MinLength(1, { message: 'Nhập mã thiết lập' })
  @MaxLength(200)
  setupKey: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{40,128}$/, { message: 'Liên kết đặt lại mật khẩu không hợp lệ' })
  token: string;

  @ApiProperty({ description: PASSWORD_RULE_MESSAGE })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  newPassword: string;
}

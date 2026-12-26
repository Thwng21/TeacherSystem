import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthResponse, RegisterResult, RegistrationInfo } from '@teacheros/shared';
import type { CookieOptions, Request, Response } from 'express';
import { AllowPendingPasswordChange, CurrentUser, Public, ReqMeta } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { AuthService, IssuedSession } from './auth.service';
import { ChangePasswordDto, ForgotPasswordDto, RegisterAdminDto, RegisterTeacherDto, ResetPasswordDto, StudentLoginDto, TeacherLoginDto } from './dto/auth.dto';
import { REFRESH_COOKIE, REFRESH_COOKIE_PATH } from './token.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private cookieOptions(expires?: Date): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.cookieSecure,
      sameSite: 'lax',
      path: REFRESH_COOKIE_PATH,
      expires,
    };
  }

  /** Đặt cookie refresh và chỉ trả phần công khai của phiên. */
  private respond(res: Response, session: IssuedSession): AuthResponse {
    res.cookie(REFRESH_COOKIE, session.refreshToken, this.cookieOptions(session.refreshExpiresAt));
    res.setHeader('Cache-Control', 'no-store');
    return { accessToken: session.accessToken, expiresIn: session.expiresIn, user: session.user };
  }

  private readCookie(req: Request): string | undefined {
    const v = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
    return typeof v === 'string' ? v : undefined;
  }

  @Public()
  @Post('login/teacher')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Giáo viên / quản trị đăng nhập bằng email' })
  async loginTeacher(@Body() dto: TeacherLoginDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.loginTeacher(dto.email, dto.password, meta));
  }

  @Public()
  @Post('login/student')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Học sinh đăng nhập bằng mã học sinh' })
  async loginStudent(@Body() dto: StudentLoginDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.loginStudent(dto.studentCode, dto.password, meta));
  }

  @Public()
  @Post('login/staff')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Nhân viên nhà trường (giáo vụ) đăng nhập bằng email' })
  async loginStaff(@Body() dto: TeacherLoginDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.loginStaff(dto.email, dto.password, meta));
  }

  @Public()
  @Post('login/admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cổng đăng nhập riêng của quản trị hệ thống' })
  async loginAdmin(@Body() dto: TeacherLoginDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.loginAdmin(dto.email, dto.password, meta));
  }

  @Public()
  @Get('admin-registration')
  @ApiOperation({ summary: 'Trang tạo quản trị có đang bật không (đã đặt ADMIN_SETUP_KEY)' })
  adminRegistration(): { enabled: boolean } {
    return { enabled: this.auth.adminRegistrationEnabled() };
  }

  @Public()
  @Post('register/admin')
  @ApiOperation({ summary: 'Tạo tài khoản quản trị (cần mã thiết lập ADMIN_SETUP_KEY)' })
  async registerAdmin(@Body() dto: RegisterAdminDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.registerAdmin(dto, meta));
  }

  @Public()
  @Get('registration')
  @ApiOperation({ summary: 'Đăng ký giáo viên có đang mở không; có phải tài khoản đầu tiên không' })
  registration(): Promise<RegistrationInfo> {
    return this.auth.registrationInfo();
  }

  @Public()
  @Post('register/teacher')
  @ApiOperation({ summary: 'Giáo viên tự đăng ký. Tài khoản đầu tiên = quản trị (đăng nhập luôn); sau đó chờ quản trị duyệt.' })
  async registerTeacher(@Body() dto: RegisterTeacherDto, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response): Promise<RegisterResult> {
    const result = await this.auth.registerTeacher(dto, meta);
    if ('pending' in result) {
      return { pending: true, message: 'Đã gửi đăng ký. Thầy/cô đăng nhập được sau khi quản trị hệ thống duyệt tài khoản.' };
    }
    return { pending: false, ...this.respond(res, result) };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cấp access token mới từ cookie refresh (xoay vòng)' })
  async refresh(@Req() req: Request, @ReqMeta() meta: RequestMeta, @Res({ passthrough: true }) res: Response) {
    try {
      return this.respond(res, await this.auth.refresh(this.readCookie(req), meta));
    } catch (err) {
      res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
      throw err;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đăng xuất thiết bị hiện tại' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(this.readCookie(req));
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @ApiBearerAuth()
  @AllowPendingPasswordChange()
  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đăng xuất khỏi mọi thiết bị' })
  async logoutAll(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.revokeAllSessions(user.id);
    res.clearCookie(REFRESH_COOKIE, this.cookieOptions());
  }

  @ApiBearerAuth()
  @Get('sessions')
  @ApiOperation({ summary: 'Các thiết bị đang đăng nhập tài khoản này' })
  sessions(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.auth.listSessions(user.id, this.readCookie(req));
  }

  @ApiBearerAuth()
  @Delete('sessions')
  @ApiOperation({ summary: 'Đăng xuất mọi thiết bị khác, giữ máy đang dùng' })
  revokeOthers(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.auth.revokeOtherSessions(user.id, this.readCookie(req));
  }

  @ApiBearerAuth()
  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đăng xuất một thiết bị' })
  revokeSession(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.auth.revokeSession(user.id, id);
  }

  @ApiBearerAuth()
  @AllowPendingPasswordChange()
  @Get('me')
  @ApiOperation({ summary: 'Thông tin phiên hiện tại' })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.getSessionUser(user.id);
  }

  @ApiBearerAuth()
  @AllowPendingPasswordChange()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đổi mật khẩu (đăng xuất các thiết bị khác)' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @ReqMeta() meta: RequestMeta,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.respond(res, await this.auth.changePassword(user.id, dto.currentPassword, dto.newPassword, meta));
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Gửi link đặt lại mật khẩu (giáo viên). Luôn trả 202.' })
  async forgotPassword(@Body() dto: ForgotPasswordDto, @ReqMeta() meta: RequestMeta) {
    await this.auth.forgotPassword(dto.email, meta);
    return { message: 'Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.' };
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đặt lại mật khẩu bằng token một lần' })
  async resetPassword(@Body() dto: ResetPasswordDto, @ReqMeta() meta: RequestMeta): Promise<void> {
    await this.auth.resetPassword(dto.token, dto.newPassword, meta);
  }
}

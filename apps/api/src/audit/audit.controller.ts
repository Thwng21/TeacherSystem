import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto/audit-query.dto';

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Tra cứu nhật ký hoạt động (quản trị)' })
  list(@Query() q: AuditQueryDto) {
    return this.audit.list(q);
  }
}

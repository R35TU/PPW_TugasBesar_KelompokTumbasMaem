import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  CurrentUser,
  JwtUserPayload,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AuditLogsService } from './audit-logs.service';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

@ApiTags('Audit Logs & AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get('audit-logs')
  @Roles(Role.ADMIN, Role.KONSULTAN, Role.DINAS)
  @ApiOperation({ summary: 'Daftar riwayat AuditLog (paginated & filterable)' })
  findAll(
    @Query() query: QueryAuditLogsDto,
    @CurrentUser() user: JwtUserPayload,
  ) {
    return this.auditLogsService.findAll(query, user);
  }

  @Post('ai/audit-logs/summary')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Roles(Role.ADMIN, Role.KONSULTAN)
  @ApiOperation({
    summary: 'Ringkasan pola & rekomendasi dari maks 50 AuditLog terbaru via Google Gemini',
  })
  summarize() {
    return this.auditLogsService.summarizeLatestLogs();
  }
}

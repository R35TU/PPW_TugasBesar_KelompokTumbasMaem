import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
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
import { DailyReportsService } from './daily-reports.service';
import { CreateDailyReportDto } from './dto/create-daily-report.dto';
import { EnhanceDailyReportDto } from './dto/enhance-daily-report.dto';
import { QueryDailyReportsDto } from './dto/query-daily-reports.dto';
import { UpdateDailyReportDto } from './dto/update-daily-report.dto';

@ApiTags('Daily Reports (Laporan Harian) & AI #1')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token JWT tidak ada, tidak valid, atau kedaluwarsa.' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class DailyReportsController {
  constructor(private readonly dailyReportsService: DailyReportsService) {}

  @Get('activities/:activityId/daily-reports')
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary:
      'Daftar laporan harian suatu kegiatan (filter ?from=&to=&status=, pagination maks 100; DINAS hanya kontrak miliknya)',
  })
  @ApiParam({ name: 'activityId', description: 'UUID Kegiatan' })
  @ApiOkResponse({ description: 'Daftar laporan harian beserta metadata pagination & progres kegiatan.' })
  @ApiForbiddenResponse({ description: 'Akses ditolak (bukan pemilik kontrak atau peran tidak diizinkan).' })
  @ApiNotFoundResponse({ description: 'Kegiatan tidak ditemukan.' })
  findByActivity(
    @Param('activityId') activityId: string,
    @Query() query: QueryDailyReportsDto,
    @CurrentUser() user: JwtUserPayload,
  ) {
    return this.dailyReportsService.findByActivity(activityId, query, user);
  }

  @Get('daily-reports/:id')
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary: 'Detail laporan harian beserta realisasi item pekerjaan (DINAS hanya kontrak miliknya)',
  })
  @ApiParam({ name: 'id', description: 'UUID Laporan Harian' })
  @ApiOkResponse({ description: 'Detail laporan harian beserta progres kegiatan dari service Task 3.' })
  @ApiForbiddenResponse({ description: 'Akses ditolak.' })
  @ApiNotFoundResponse({ description: 'Laporan harian tidak ditemukan.' })
  findOne(@Param('id') id: string, @CurrentUser() user: JwtUserPayload) {
    return this.dailyReportsService.findOne(id, user);
  }

  @Post('activities/:activityId/daily-reports')
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary:
      'Buat laporan harian baru beserta realisasi volume item pekerjaan secara atomik (khusus KONSULTAN)',
  })
  @ApiParam({ name: 'activityId', description: 'UUID Kegiatan' })
  @ApiCreatedResponse({ description: 'Laporan harian berhasil dibuat & progres diperbarui via Task 3.' })
  @ApiBadRequestResponse({
    description: 'Tanggal di luar periode kegiatan, workItemId lintas kegiatan, atau volume negatif.',
  })
  @ApiForbiddenResponse({ description: 'Hanya KONSULTAN yang dapat membuat laporan harian.' })
  create(
    @Param('activityId') activityId: string,
    @Body() dto: CreateDailyReportDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.dailyReportsService.create(activityId, dto, actor);
  }

  @Patch('daily-reports/:id')
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary:
      'Perbarui laporan harian & realisasi volume secara atomik (khusus KONSULTAN)',
  })
  @ApiParam({ name: 'id', description: 'UUID Laporan Harian' })
  @ApiOkResponse({ description: 'Laporan harian berhasil diperbarui & progres diperbarui via Task 3.' })
  @ApiBadRequestResponse({
    description: 'Validasi tanggal, workItemId, URL foto, atau volume gagal.',
  })
  @ApiForbiddenResponse({ description: 'Hanya KONSULTAN yang dapat memperbarui laporan harian.' })
  @ApiNotFoundResponse({ description: 'Laporan harian tidak ditemukan.' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDailyReportDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.dailyReportsService.update(id, dto, actor);
  }

  @Delete('daily-reports/:id')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary: 'Hapus laporan harian beserta realisasi item turunannya (khusus KONSULTAN)',
  })
  @ApiParam({ name: 'id', description: 'UUID Laporan Harian' })
  @ApiOkResponse({ description: 'Laporan harian berhasil dihapus & progres kegiatan terbaru dikembalikan.' })
  @ApiForbiddenResponse({ description: 'Hanya KONSULTAN yang dapat menghapus laporan harian.' })
  @ApiNotFoundResponse({ description: 'Laporan harian tidak ditemukan.' })
  remove(@Param('id') id: string, @CurrentUser() actor: JwtUserPayload) {
    return this.dailyReportsService.remove(id, actor);
  }

  @Post('ai/daily-reports/enhance')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary:
      'Use Case Utama AI #1: Rapikan narasi, identifikasi risiko, saran instruksi, dan catatan kelengkapan via Google Gemini',
  })
  @ApiOkResponse({
    description:
      'Strict JSON: { formalWorkSummary, identifiedRisks[], suggestedInstruction, completenessNotes[], disclaimer, generatedAt }',
  })
  @ApiBadGatewayResponse({
    description:
      'Layanan Gemini AI timeout, error, atau menghasilkan JSON tidak valid. Laporan tetap dapat disimpan manual.',
  })
  @ApiForbiddenResponse({ description: 'Hanya KONSULTAN yang dapat menggunakan fitur AI enhance.' })
  enhanceWithAi(
    @Body() dto: EnhanceDailyReportDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.dailyReportsService.enhanceWithAi(dto, actor);
  }
}

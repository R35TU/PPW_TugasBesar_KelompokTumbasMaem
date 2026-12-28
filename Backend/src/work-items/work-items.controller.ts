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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  CurrentUser,
  JwtUserPayload,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CreateWorkItemDto } from './dto/create-work-item.dto';
import { SuggestWorkItemsDto } from './dto/suggest-work-items.dto';
import { UpdateWorkItemDto } from './dto/update-work-item.dto';
import { WorkItemsService } from './work-items.service';

@ApiTags('WorkItems (RKK Ringkas) & AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class WorkItemsController {
  constructor(private readonly workItemsService: WorkItemsService) {}

  @Get('activities/:activityId/work-items')
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary:
      'Daftar item pekerjaan (RKK Ringkas) beserta bobot dan progres fisik (DINAS hanya kontrak miliknya)',
  })
  findByActivity(
    @Param('activityId') activityId: string,
    @CurrentUser() user: JwtUserPayload,
  ) {
    return this.workItemsService.findByActivity(activityId, user);
  }

  @Post('activities/:activityId/work-items')
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary: 'Tambah item pekerjaan (RKK Ringkas) & hitung ulang bobot otomatis (khusus KONSULTAN)',
  })
  create(
    @Param('activityId') activityId: string,
    @Body() dto: CreateWorkItemDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.workItemsService.create(activityId, dto, actor);
  }

  @Patch('work-items/:id')
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary: 'Perbarui item pekerjaan (RKK Ringkas) & hitung ulang bobot otomatis (khusus KONSULTAN)',
  })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateWorkItemDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.workItemsService.update(id, dto, actor);
  }

  @Delete('work-items/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary:
      'Hapus item pekerjaan (ditolak 409 Conflict jika sudah dirujuk laporan harian; khusus KONSULTAN)',
  })
  async remove(@Param('id') id: string, @CurrentUser() actor: JwtUserPayload) {
    await this.workItemsService.remove(id, actor);
  }

  @Post('ai/activities/:activityId/suggest-work-items')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Roles(Role.KONSULTAN)
  @ApiOperation({
    summary:
      'AI Suggest Work Items: generator draf daftar awal item RKK via Google Gemini (tidak auto-simpan)',
  })
  suggestWorkItems(
    @Param('activityId') activityId: string,
    @Body() dto: SuggestWorkItemsDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.workItemsService.suggestWorkItems(activityId, dto, actor);
  }
}

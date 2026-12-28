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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  JwtUserPayload,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ActivitiesService } from './activities.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { QueryActivitiesDto } from './dto/query-activities.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';

@ApiTags('Activities (Kegiatan)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get('contracts/:contractId/activities')
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary:
      'Daftar kegiatan pada suatu kontrak beserta progres fisik (DINAS hanya kontrak miliknya)',
  })
  findByContract(
    @Param('contractId') contractId: string,
    @Query() query: QueryActivitiesDto,
    @CurrentUser() user: JwtUserPayload,
  ) {
    return this.activitiesService.findByContract(contractId, query, user);
  }

  @Post('contracts/:contractId/activities')
  @Roles(Role.KONSULTAN)
  @ApiOperation({ summary: 'Tambah kegiatan baru di bawah kontrak (khusus KONSULTAN)' })
  create(
    @Param('contractId') contractId: string,
    @Body() dto: CreateActivityDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.activitiesService.create(contractId, dto, actor);
  }

  @Get('activities/:id')
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary: 'Detail kegiatan beserta ringkasan item RKK dan progres fisik (DINAS hanya kontrak miliknya)',
  })
  findOne(@Param('id') id: string, @CurrentUser() user: JwtUserPayload) {
    return this.activitiesService.findOne(id, user);
  }

  @Patch('activities/:id')
  @Roles(Role.KONSULTAN)
  @ApiOperation({ summary: 'Perbarui data kegiatan (khusus KONSULTAN)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateActivityDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.activitiesService.update(id, dto, actor);
  }

  @Delete('activities/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(Role.KONSULTAN)
  @ApiOperation({ summary: 'Hapus kegiatan beserta item RKK turunannya (khusus KONSULTAN)' })
  async remove(@Param('id') id: string, @CurrentUser() actor: JwtUserPayload) {
    await this.activitiesService.remove(id, actor);
  }
}

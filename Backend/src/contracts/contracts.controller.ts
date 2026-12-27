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
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  CurrentUser,
  JwtUserPayload,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ContractsService } from './contracts.service';
import { CreateContractDto } from './dto/create-contract.dto';
import { QueryContractsDto } from './dto/query-contracts.dto';
import { UpdateContractDto } from './dto/update-contract.dto';

@ApiTags('Contracts & AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class ContractsController {
  constructor(private readonly contractsService: ContractsService) {}

  @Get('contracts/dinas-options')
  @Roles(Role.ADMIN, Role.KONSULTAN)
  @ApiOperation({ summary: 'Daftar akun ber-role DINAS untuk pilihan form kontrak' })
  findDinasOptions() {
    return this.contractsService.findDinasOptions();
  }

  @Get('contracts')
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary: 'Daftar kontrak (pagination, search, filter status; DINAS hanya kontrak miliknya)',
  })
  findAll(@Query() query: QueryContractsDto, @CurrentUser() user: JwtUserPayload) {
    return this.contractsService.findAll(query, user);
  }

  @Post('contracts')
  @Roles(Role.KONSULTAN)
  @ApiOperation({ summary: 'Buat kontrak pengawasan baru (khusus KONSULTAN)' })
  create(@Body() dto: CreateContractDto, @CurrentUser() actor: JwtUserPayload) {
    return this.contractsService.create(dto, actor);
  }

  @Get('contracts/:id')
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary: 'Detail kontrak berdasarkan ID (DINAS hanya kontrak miliknya)',
  })
  findOne(@Param('id') id: string, @CurrentUser() user: JwtUserPayload) {
    return this.contractsService.findOne(id, user);
  }

  @Patch('contracts/:id')
  @Roles(Role.KONSULTAN)
  @ApiOperation({ summary: 'Perbarui data kontrak (khusus KONSULTAN)' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateContractDto,
    @CurrentUser() actor: JwtUserPayload,
  ) {
    return this.contractsService.update(id, dto, actor);
  }

  @Delete('contracts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(Role.KONSULTAN)
  @ApiOperation({ summary: 'Hapus kontrak (khusus KONSULTAN)' })
  async remove(@Param('id') id: string, @CurrentUser() actor: JwtUserPayload) {
    await this.contractsService.remove(id, actor);
  }

  @Post('ai/contracts/:id/brief')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Roles(Role.KONSULTAN, Role.DINAS)
  @ApiOperation({
    summary: 'AI Contract Brief: review kelengkapan metadata kontrak via Google Gemini',
  })
  brief(@Param('id') id: string, @CurrentUser() user: JwtUserPayload) {
    return this.contractsService.brief(id, user);
  }
}

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Task 2 Contracts & DINAS Ownership (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const createdUserIds: string[] = [];
  const createdContractIds: string[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());

    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (createdContractIds.length > 0) {
      await prisma.contract.deleteMany({ where: { id: { in: createdContractIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await app.close();
  });

  const login = async (username: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username, password: 'password123' })
      .expect(200);
    return res.body.data.token as string;
  };

  it('should enforce auth, CRUD, DINAS scoping, validation, pagination, and AI brief', async () => {
    // 1. Unauthenticated -> 401
    await request(app.getHttpServer()).get('/api/contracts').expect(401);

    const adminToken = await login('admin');
    const konsultanToken = await login('konsultan');
    const dinasToken = await login('dinas');

    const dinasMe = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(200);
    const dinasId = dinasMe.body.data.id as string;
    const konsultanMe = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(200);
    const konsultanId = konsultanMe.body.data.id as string;

    // 2. ADMIN is not allowed to access operational contracts -> 403
    await request(app.getHttpServer())
      .get('/api/contracts')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);

    // 3. KONSULTAN can list contracts with pagination/filter
    const listRes = await request(app.getHttpServer())
      .get('/api/contracts?page=1&limit=1&status=ACTIVE')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(200);
    expect(listRes.body.meta).toBeDefined();
    expect(listRes.body.meta.perPage).toBe(1);
    expect(listRes.body.meta.totalPages).toBeGreaterThanOrEqual(1);

    // 4. Dinas options endpoint
    const optionsRes = await request(app.getHttpServer())
      .get('/api/contracts/dinas-options')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(200);
    expect(optionsRes.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: dinasId })]),
    );
    expect(optionsRes.body.data.every((u: any) => u.role === undefined)).toBe(true);

    // 5. Validation: invalid dates -> 400, invalid value -> 400, non-DINAS dinasId -> 400
    const uniqueSpk = `E2E/SPK/${Date.now()}`;
    const validPayload = {
      name: 'KONTRAK E2E PENGAWASAN',
      activityType: 'Pengawasan Teknis',
      spkNumber: uniqueSpk,
      spmkNumber: 'E2E/SPMK/001',
      startDate: '2026-10-20',
      endDate: '2027-01-18',
      contractValue: 1500000000,
      fundingSource: 'APBD',
      description: 'Kontrak untuk pengujian e2e Task 2.',
      dinasId,
    };

    await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({ ...validPayload, endDate: '2026-10-01' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({ ...validPayload, contractValue: 0 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({ ...validPayload, dinasId: konsultanId })
      .expect(400);

    // 6. DINAS cannot create/update/delete -> 403
    await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${dinasToken}`)
      .send(validPayload)
      .expect(403);

    // 7. KONSULTAN creates contract -> 201
    const createdRes = await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send(validPayload)
      .expect(201);
    const contractId = createdRes.body.data.id as string;
    createdContractIds.push(contractId);
    expect(createdRes.body.data.dinasId).toBe(dinasId);

    // 8. Duplicate SPK -> 409
    await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send(validPayload)
      .expect(409);

    // 9. DINAS change attempts -> 403
    await request(app.getHttpServer())
      .patch(`/api/contracts/${contractId}`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .send({ name: 'DIUBAH DINAS' })
      .expect(403);
    await request(app.getHttpServer())
      .delete(`/api/contracts/${contractId}`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(403);

    // 10. DINAS owner can read own contract and list includes it
    await request(app.getHttpServer())
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(200);

    // 11. Create another DINAS user and a contract for that user
    const otherUsername = `e2e_dinas_${Date.now()}`;
    const otherDinasRes = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: otherUsername,
        email: `${otherUsername}@dpupr.go.id`,
        password: 'Password123',
        fullName: 'Dinas Lain E2E',
        role: 'DINAS',
      })
      .expect(201);
    const otherDinasId = otherDinasRes.body.data.id as string;
    createdUserIds.push(otherDinasId);

    const otherContractRes = await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        ...validPayload,
        name: 'KONTRAK DINAS LAIN E2E',
        spkNumber: `E2E/SPK/LAIN/${Date.now()}`,
        dinasId: otherDinasId,
      })
      .expect(201);
    const otherContractId = otherContractRes.body.data.id as string;
    createdContractIds.push(otherContractId);

    // 12. Original DINAS cannot read other Dinas contract -> 403, and list excludes it
    await request(app.getHttpServer())
      .get(`/api/contracts/${otherContractId}`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(403);

    const scopedList = await request(app.getHttpServer())
      .get('/api/contracts?limit=100')
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(200);
    const scopedIds = scopedList.body.data.map((c: any) => c.id);
    expect(scopedIds).toContain(contractId);
    expect(scopedIds).not.toContain(otherContractId);

    // 13. AI brief: forbidden for other Dinas contract; endpoint works for owner (503/502 without key)
    await request(app.getHttpServer())
      .post(`/api/ai/contracts/${otherContractId}/brief`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(403);

    const briefRes = await request(app.getHttpServer())
      .post(`/api/ai/contracts/${contractId}/brief`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect((res) => {
        expect([200, 502, 503]).toContain(res.status);
      });
    if (briefRes.status === 200) {
      expect(briefRes.body.data.executiveBrief).toBeDefined();
      expect(Array.isArray(briefRes.body.data.missingOrWeakFields)).toBe(true);
      expect(Array.isArray(briefRes.body.data.reviewNotes)).toBe(true);
    }

    // 14. KONSULTAN updates contract -> 200 and updated value is returned
    const updateRes = await request(app.getHttpServer())
      .patch(`/api/contracts/${contractId}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({ name: 'KONTRAK E2E DIUBAH', status: 'COMPLETED' })
      .expect(200);
    expect(updateRes.body.data.name).toBe('KONTRAK E2E DIUBAH');
    expect(updateRes.body.data.status).toBe('COMPLETED');

    // 15. KONSULTAN deletes contract -> 204, then GET -> 404
    await request(app.getHttpServer())
      .delete(`/api/contracts/${contractId}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/contracts/${contractId}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(404);
  });
});

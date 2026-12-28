import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Task 3 Activities, WorkItems (RKK) & Progress Engine (e2e)', () => {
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
      await prisma.contract.deleteMany({
        where: { id: { in: createdContractIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await app.close();
  });

  const login = async (username: string, password = 'password123') => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username, password })
      .expect(200);
    return res.body.data.token as string;
  };

  it('should enforce CRUD, DINAS ownership, deterministic weights/progress, 409 delete protection, and AI suggest', async () => {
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

    // 1. Create test contract owned by dinas
    const contractRes = await request(app.getHttpServer())
      .post('/api/contracts')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        name: 'KONTRAK E2E TASK 3',
        activityType: 'Pengawasan Teknis',
        spkNumber: `E2E/T3/SPK/${Date.now()}`,
        spmkNumber: 'E2E/T3/SPMK/001',
        startDate: '2026-10-01',
        endDate: '2026-12-31',
        contractValue: 2000000000,
        fundingSource: 'APBD',
        dinasId,
      })
      .expect(201);
    const contractId = contractRes.body.data.id as string;
    createdContractIds.push(contractId);

    // 2. Unauthenticated -> 401; ADMIN -> 403
    await request(app.getHttpServer())
      .get(`/api/contracts/${contractId}/activities`)
      .expect(401);
    await request(app.getHttpServer())
      .get(`/api/contracts/${contractId}/activities`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);

    // 3. Date validations on Activity
    await request(app.getHttpServer())
      .post(`/api/contracts/${contractId}/activities`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        name: 'Kegiatan Tanggal Terbalik',
        location: 'Purbalingga',
        contractorName: 'PT. Uji',
        startDate: '2026-11-15',
        endDate: '2026-11-01',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/contracts/${contractId}/activities`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        name: 'Kegiatan Di Luar Kontrak',
        location: 'Purbalingga',
        contractorName: 'PT. Uji',
        startDate: '2026-09-01',
        endDate: '2026-11-30',
      })
      .expect(400);

    // 4. DINAS cannot create activity -> 403
    await request(app.getHttpServer())
      .post(`/api/contracts/${contractId}/activities`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .send({
        name: 'Kegiatan Dinas',
        location: 'Purbalingga',
        contractorName: 'PT. Uji',
        startDate: '2026-10-05',
        endDate: '2026-12-20',
      })
      .expect(403);

    // 5. KONSULTAN creates Activity -> 201
    const actRes = await request(app.getHttpServer())
      .post(`/api/contracts/${contractId}/activities`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        name: 'RUAS E2E: JL. SUDIRMAN',
        location: 'Kec. Purbalingga',
        contractorName: 'PT. BUMI REJEKI',
        startDate: '2026-10-05',
        endDate: '2026-12-20',
        contractValue: 1000000000,
      })
      .expect(201);
    const activityId = actRes.body.data.id as string;

    // 6. Create 2 WorkItems and verify deterministic weights (25% & 75%)
    const wi1Res = await request(app.getHttpServer())
      .post(`/api/activities/${activityId}/work-items`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        divisionName: 'Divisi 2 - Drainase',
        paymentCode: '2.1.(1)',
        description: 'Galian Saluran',
        unit: 'm3',
        targetVolume: 100,
        unitPrice: 1000000,
      })
      .expect(201);
    const wi1Id = wi1Res.body.data.id as string;
    expect(wi1Res.body.data.weightPercent).toBe(100);

    // Duplicate paymentCode -> 409
    await request(app.getHttpServer())
      .post(`/api/activities/${activityId}/work-items`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        paymentCode: '2.1.(1)',
        description: 'Duplikat Kode',
        unit: 'm3',
        targetVolume: 10,
        unitPrice: 1000,
      })
      .expect(409);

    // Negative volume -> 400
    await request(app.getHttpServer())
      .post(`/api/activities/${activityId}/work-items`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        description: 'Volume Negatif',
        unit: 'm3',
        targetVolume: -5,
        unitPrice: 1000,
      })
      .expect(400);

    const wi2Res = await request(app.getHttpServer())
      .post(`/api/activities/${activityId}/work-items`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({
        divisionName: 'Divisi 6 - Perkerasan Aspal',
        paymentCode: '6.3.(5a)',
        description: 'Laston AC-WC',
        unit: 'ton',
        targetVolume: 300,
        unitPrice: 1000000,
      })
      .expect(201);
    const wi2Id = wi2Res.body.data.id as string;
    expect(wi2Res.body.data.weightPercent).toBe(75);

    // Verify work-items list shows recalculated 25% & 75%
    const wiListRes = await request(app.getHttpServer())
      .get(`/api/activities/${activityId}/work-items`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(200);
    expect(wiListRes.body.meta.totalWeightPercent).toBe(100);
    const wi1InList = wiListRes.body.data.find((i: any) => i.id === wi1Id);
    const wi2InList = wiListRes.body.data.find((i: any) => i.id === wi2Id);
    expect(wi1InList.weightPercent).toBe(25);
    expect(wi2InList.weightPercent).toBe(75);

    // 7. Insert a DailyReport + DailyReportWorkItem referencing wi1Id (50/100 = 50% of 25% weight -> 12.5% progress)
    await prisma.dailyReport.create({
      data: {
        activityId,
        authorId: konsultanId,
        reportDate: new Date('2026-10-15'),
        locationSta: 'STA 0+100',
        weatherCondition: 'Cerah',
        workSummary: 'Galian saluran 50 m3',
        status: 'VERIFIED',
        items: {
          create: [{ workItemId: wi1Id, actualVolume: 50 }],
        },
      },
    });

    // Activity detail & contract activities list must both show 12.5% from Single Source of Truth
    const actDetailRes = await request(app.getHttpServer())
      .get(`/api/activities/${activityId}`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(200);
    expect(actDetailRes.body.data.progressPercent).toBe(12.5);

    const contractActsRes = await request(app.getHttpServer())
      .get(`/api/contracts/${contractId}/activities`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .expect(200);
    expect(contractActsRes.body.meta.contractProgressPercent).toBe(12.5);

    // 8. Delete workItem referenced by DailyReport -> MUST return 409 Conflict
    await request(app.getHttpServer())
      .delete(`/api/work-items/${wi1Id}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(409);

    // 9. Delete unused workItem -> 204 and wi1Id weight recalculates to 100% (progress becomes 50%)
    await request(app.getHttpServer())
      .delete(`/api/work-items/${wi2Id}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(204);

    const afterDeleteRes = await request(app.getHttpServer())
      .get(`/api/activities/${activityId}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(200);
    expect(afterDeleteRes.body.data.progressPercent).toBe(50);

    // 10. Other DINAS cannot read activity or work items -> 403
    const otherUsername = `e2e_t3_dinas_${Date.now()}`;
    const otherDinasRes = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: otherUsername,
        email: `${otherUsername}@dpupr.go.id`,
        password: 'Password123',
        fullName: 'Dinas Lain T3',
        role: 'DINAS',
      })
      .expect(201);
    createdUserIds.push(otherDinasRes.body.data.id);

    const otherDinasToken = await login(otherUsername, 'Password123');
    await request(app.getHttpServer())
      .get(`/api/contracts/${contractId}/activities`)
      .set('Authorization', `Bearer ${otherDinasToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/activities/${activityId}`)
      .set('Authorization', `Bearer ${otherDinasToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/activities/${activityId}/work-items`)
      .set('Authorization', `Bearer ${otherDinasToken}`)
      .expect(403);

    // 11. AI suggest work items: DINAS forbidden (403); KONSULTAN works (200/502/503) & does NOT auto-save
    await request(app.getHttpServer())
      .post(`/api/ai/activities/${activityId}/suggest-work-items`)
      .set('Authorization', `Bearer ${dinasToken}`)
      .send({})
      .expect(403);

    const countBeforeAi = await prisma.workItem.count({ where: { activityId } });
    await request(app.getHttpServer())
      .post(`/api/ai/activities/${activityId}/suggest-work-items`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({ additionalContext: 'Overlay jalan kabupaten' })
      .expect((res) => {
        expect([200, 502, 503]).toContain(res.status);
      });
    const countAfterAi = await prisma.workItem.count({ where: { activityId } });
    expect(countAfterAi).toBe(countBeforeAi);

    // 12. Update & Delete Activity
    const patched = await request(app.getHttpServer())
      .patch(`/api/activities/${activityId}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({ status: 'COMPLETED' })
      .expect(200);
    expect(patched.body.data.status).toBe('COMPLETED');

    await request(app.getHttpServer())
      .delete(`/api/activities/${activityId}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/activities/${activityId}`)
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(404);
  });
});

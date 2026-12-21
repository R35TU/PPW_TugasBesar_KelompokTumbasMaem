import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Task 1 Auth, RBAC, Users & AuditLog (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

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
    await prisma.user.deleteMany({
      where: { username: { startsWith: 'e2e_' } },
    });
    await app.close();
  });

  it('should reject protected route with 401 and allow login -> /api/auth/me (200) -> RBAC checks (403/400/409)', async () => {
    // 1. No token -> 401
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);

    // 2. Login as seeded KONSULTAN -> 200
    const konsultanLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'konsultan', password: 'password123' })
      .expect(200);

    const konsultanToken = konsultanLogin.body.data.token;
    expect(konsultanToken).toBeDefined();
    expect(konsultanLogin.body.data.user.passwordHash).toBeUndefined();

    // 3. Access /api/auth/me with Bearer token -> 200
    const meRes = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(200);
    expect(meRes.body.data.username).toBe('konsultan');

    // 4. Non-ADMIN cannot access /api/users -> 403
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .expect(403);

    // 5. Non-ADMIN cannot escalate role via PATCH /api/auth/me -> 400 (forbidNonWhitelisted)
    await request(app.getHttpServer())
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${konsultanToken}`)
      .send({ role: 'ADMIN' })
      .expect(400);

    // 6. Login as ADMIN -> create user -> duplicate username returns 409
    const adminLogin = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'password123' })
      .expect(200);
    const adminToken = adminLogin.body.data.token;

    const uniqueUser = `e2e_user_${Date.now()}`;
    await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: uniqueUser,
        email: `${uniqueUser}@tatasaka.id`,
        password: 'Password123',
        fullName: 'E2E Test User',
        role: 'DINAS',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        username: uniqueUser,
        email: `${uniqueUser}@tatasaka.id`,
        password: 'Password123',
        fullName: 'Duplicate User',
        role: 'DINAS',
      })
      .expect(409);
  });
});

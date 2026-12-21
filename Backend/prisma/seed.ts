import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const defaultPasswordHash = await bcrypt.hash('password123', 10);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      email: 'admin@tatasakaconsultant.id',
      passwordHash: defaultPasswordHash,
      fullName: 'Administrator SAKA-REP',
      phone: '081200000001',
      companyOrAgency: 'CV. Tata Saka Consultant',
      role: 'ADMIN',
      isActive: true,
    },
  });

  const konsultan = await prisma.user.upsert({
    where: { username: 'konsultan' },
    update: {},
    create: {
      username: 'konsultan',
      email: 'konsultan@tatasakaconsultant.id',
      passwordHash: defaultPasswordHash,
      fullName: 'CV. Tata Saka Consultant',
      phone: '081200000002',
      companyOrAgency: 'CV. Tata Saka Consultant',
      role: 'KONSULTAN',
      isActive: true,
    },
  });

  const dinas = await prisma.user.upsert({
    where: { username: 'dinas' },
    update: {},
    create: {
      username: 'dinas',
      email: 'dinas@dpupr.go.id',
      passwordHash: defaultPasswordHash,
      fullName: 'Dinas PUPR Kabupaten',
      phone: '081200000003',
      companyOrAgency: 'DPUPR Kab. Purbalingga',
      role: 'DINAS',
      isActive: true,
    },
  });

  const existingLogs = await prisma.auditLog.count();
  if (existingLogs === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          actorId: admin.id,
          actorName: admin.fullName,
          actorRole: admin.role,
          action: 'REGISTER',
          entityType: 'USER',
          entityId: konsultan.id,
          title: 'Registrasi Akun Konsultan',
          description: 'Admin mendaftarkan akun konsultan pengawas awal.',
          changesJson: JSON.stringify([
            { parameter: 'role', oldValue: '-', newValue: 'KONSULTAN' },
          ]),
        },
        {
          actorId: admin.id,
          actorName: admin.fullName,
          actorRole: admin.role,
          action: 'REGISTER',
          entityType: 'USER',
          entityId: dinas.id,
          title: 'Registrasi Akun Dinas',
          description: 'Admin mendaftarkan akun instansi DPUPR.',
          changesJson: JSON.stringify([
            { parameter: 'role', oldValue: '-', newValue: 'DINAS' },
          ]),
        },
        {
          actorId: konsultan.id,
          actorName: konsultan.fullName,
          actorRole: konsultan.role,
          action: 'LOGIN',
          entityType: 'AUTH',
          entityId: konsultan.id,
          title: 'Login Berhasil',
          description: 'Konsultan masuk ke portal pengawasan SAKA-REP.',
        },
        {
          actorId: dinas.id,
          actorName: dinas.fullName,
          actorRole: dinas.role,
          action: 'LOGIN',
          entityType: 'AUTH',
          entityId: dinas.id,
          title: 'Login Berhasil',
          description: 'Akun Dinas memantau progres kontrak instansi.',
        },
      ],
    });
  }

  console.log('Seed completed: admin, konsultan, dinas (password: password123)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

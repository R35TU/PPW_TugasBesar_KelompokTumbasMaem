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

  const sampleContracts = [
    {
      name: 'PEMELIHARAAN BERKALA JL. MT HARYONO',
      activityType: 'Pengawasan Teknis',
      spkNumber: '000.3.3/1128/KONST/BM/X/2026',
      spmkNumber: '000.3.3/1128/KONST/BM/X/2026',
      startDate: new Date('2026-10-20'),
      endDate: new Date('2027-01-18'),
      contractValue: 2450000000,
      fundingSource: 'APBD Kab. Purbalingga',
      description:
        'Pengawasan teknis pemeliharaan berkala Jl. MT Haryono (3 ruas jalan).',
      status: 'ACTIVE',
    },
    {
      name: 'PENINGKATAN JALAN RUAS KALIMANAH - KUTASARI',
      activityType: 'Manajemen Konstruksi',
      spkNumber: '000.3.3/1129/KONST/BM/X/2026',
      spmkNumber: '000.3.3/1129/KONST/BM/X/2026',
      startDate: new Date('2026-10-20'),
      endDate: new Date('2026-12-31'),
      contractValue: 1850000000,
      fundingSource: 'DAK Kab. Purbalingga',
      description: 'Manajemen konstruksi peningkatan jalan ruas Kalimanah - Kutasari.',
      status: 'COMPLETED',
    },
  ];

  for (const contract of sampleContracts) {
    await prisma.contract.upsert({
      where: { spkNumber: contract.spkNumber },
      update: {},
      create: {
        ...contract,
        dinasId: dinas.id,
        createdById: konsultan.id,
      },
    });
  }

  console.log(
    'Seed completed: admin, konsultan, dinas (password: password123) + 2 contoh kontrak',
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

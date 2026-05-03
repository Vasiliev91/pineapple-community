/**
 * Помечает истёкшие заявки InviteConfirmation и отклоняет связанных пользователей в статусе PENDING.
 * Запуск: npm run clean-expired-invites (по cron или при деплое).
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function cleanExpiredInvites() {
  const now = new Date();

  const stale = await prisma.inviteConfirmation.findMany({
    where: {
      status: 'PENDING',
      expiresAt: { lt: now },
    },
    select: { id: true, newUserId: true },
  });

  if (!stale.length) {
    console.log('Expired invites: 0');
    await prisma.$disconnect();
    return;
  }

  const ids = stale.map((s) => s.id);
  const userIds = [...new Set(stale.map((s) => s.newUserId))];

  await prisma.$transaction([
    prisma.inviteConfirmation.updateMany({
      where: { id: { in: ids } },
      data: { status: 'EXPIRED' },
    }),
    prisma.user.updateMany({
      where: { id: { in: userIds }, status: 'PENDING' },
      data: { status: 'REJECTED' },
    }),
  ]);

  console.log(`Expired invites: ${stale.length}`);
}

cleanExpiredInvites()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

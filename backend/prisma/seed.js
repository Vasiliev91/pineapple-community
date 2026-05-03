/**
 * Начальное заполнение БД для локальной разработки.
 *
 * Запуск: npx prisma db seed
 *
 * После выполнения (если записей ещё не было):
 * - SUPER_ADMIN: admin@pineapple.local / SuperAdmin123!
 * - MODERATOR:   moderator@pineapple.local / Moderator123!
 *
 * Регистрация через API по-прежнему создаёт только MEMBER со статусом PENDING.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

import { assignUniqueInviteCode } from '../src/utils/inviteCode.js';

const prisma = new PrismaClient();

async function hash(password) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

async function main() {
  console.log('🌱 Запуск seed…');

  const superPassword = await hash('SuperAdmin123!');
  const modPassword = await hash('Moderator123!');

  const existingSuper = await prisma.user.findFirst({
    where: { role: 'SUPER_ADMIN' },
  });

  if (!existingSuper) {
    const invite = await assignUniqueInviteCode(prisma);
    await prisma.user.create({
      data: {
        email: 'admin@pineapple.local',
        name: 'Super Admin',
        passwordHash: superPassword,
        role: 'SUPER_ADMIN',
        status: 'APPROVED',
        inviteCode: invite,
        profile: {
          create: {
            interests: [],
            customFields: {},
          },
        },
      },
    });
    console.log('✅ SUPER_ADMIN создан (admin@pineapple.local / SuperAdmin123!)');
  } else {
    console.log('ℹ️  SUPER_ADMIN уже есть в базе — пропуск создания');
  }

  const existingMod = await prisma.user.findFirst({
    where: { role: 'MODERATOR' },
  });

  if (!existingMod) {
    const invite = await assignUniqueInviteCode(prisma);
    await prisma.user.create({
      data: {
        email: 'moderator@pineapple.local',
        name: 'Test Moderator',
        passwordHash: modPassword,
        role: 'MODERATOR',
        status: 'APPROVED',
        inviteCode: invite,
        profile: {
          create: {
            bio: 'Тестовый модератор из seed',
            interests: ['модерация'],
            customFields: {},
          },
        },
      },
    });
    console.log('✅ MODERATOR создан (moderator@pineapple.local / Moderator123!)');
  } else {
    console.log('ℹ️  MODERATOR уже есть — пропуск создания');
  }

  /* На случай старых строк без кода — назначаем уникальный inviteCode */
  const usersMissingCode = await prisma.user.findMany({
    where: { inviteCode: null },
    select: { id: true },
  });
  for (const u of usersMissingCode) {
    const code = await assignUniqueInviteCode(prisma);
    await prisma.user.update({
      where: { id: u.id },
      data: { inviteCode: code },
    });
  }

  const defaultRules = [
    'Уважительное отношение к участникам и модераторам. Оскорбления, дискриминация и травля не допускаются.',
    'Конфиденциальность: не публикуйте и не пересылайте персональные данные других людей без их согласия.',
    'Контент в группах и новостях должен соответствовать тематике сообщества и законодательству.',
    'Одна учётная запись на человека. Ложные данные при регистрации могут привести к отклонению заявки.',
    'Решения модераторов по заявкам, публикациям и участию в группах окончательны.',
    'Нарушение правил может привести к предупреждению, исключению из группы или блокировке аккаунта.',
    'Новые участники регистрируются только по коду приглашения одобренного участника (MEMBER / MODERATOR / SUPER_ADMIN) и после подтверждения заявки.',
  ].join('\n');

  const existingRule = await prisma.rule.findFirst();
  if (!existingRule) {
    await prisma.rule.create({ data: { content: defaultRules } });
    console.log('✅ Правила сообщества добавлены');
  }

  console.log('🌱 Seed завершён');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

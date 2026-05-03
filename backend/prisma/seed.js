/**
 * Начальное заполнение БД для локальной разработки.
 * Запуск: npx prisma db seed  (или вместе с migrate dev при настроенном prisma.seed в package.json)
 *
 * Учётные записи после сидирования:
 * - super@admin.com / Super123!
 * - moderator@community.com / Moderator123!
 * - pending@user.com / Pending123!  (статус PENDING — вход по правилам API может быть запрещён)
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function hash(password) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

async function main() {
  const superPassword = await hash('Super123!');
  const modPassword = await hash('Moderator123!');

  // 1. Супер-администратор
  const superAdmin = await prisma.user.upsert({
    where: { email: 'super@admin.com' },
    update: {
      name: 'Главный Администратор',
      passwordHash: superPassword,
      role: 'SUPER_ADMIN',
      status: 'APPROVED',
    },
    create: {
      email: 'super@admin.com',
      name: 'Главный Администратор',
      passwordHash: superPassword,
      role: 'SUPER_ADMIN',
      status: 'APPROVED',
      profile: {
        create: {
          interests: [],
          customFields: {},
        },
      },
    },
    include: { profile: true },
  });

  // 2. Обычный модератор (одобрен)
  const moderator = await prisma.user.upsert({
    where: { email: 'moderator@community.com' },
    update: {
      role: 'MODERATOR',
      status: 'APPROVED',
      passwordHash: modPassword,
    },
    create: {
      email: 'moderator@community.com',
      name: 'Модератор Тестовый',
      passwordHash: modPassword,
      role: 'MODERATOR',
      status: 'APPROVED',
      profile: {
        create: {
          bio: 'Аккаунт модератора из seed',
          interests: ['модерация'],
          customFields: {},
        },
      },
    },
  });

  // 3. Обычный пользователь в ожидании
  const pendingHash = await hash('Pending123!');
  await prisma.user.upsert({
    where: { email: 'pending@user.com' },
    update: {
      status: 'PENDING',
      role: 'MEMBER',
      passwordHash: pendingHash,
    },
    create: {
      email: 'pending@user.com',
      name: 'Пользователь В Ожидании',
      passwordHash: pendingHash,
      role: 'MEMBER',
      status: 'PENDING',
      profile: {
        create: {
          interests: [],
          customFields: {},
        },
      },
    },
  });

  const defaultRules = [
    'Уважительное отношение к участникам и модераторам. Оскорбления, дискриминация и травля не допускаются.',
    'Конфиденальность: не публикуйте и не пересылайте персональные данные других людей без их согласия.',
    'Контент в группах и новостях должен соответствовать тематике сообщества и законодательству.',
    'Одна учётная запись на человека. Ложные данные при регистрации могут привести к отклонению заявки.',
    'Решения модераторов по заявкам, публикациям и участию в группах окончательны; споры решаются через модерацию, а не публичные конфликты.',
    'Нарушение правил может привести к предупреждению, исключению из группы или блокировке аккаунта.',
  ].join('\n');

  const existingRule = await prisma.rule.findFirst();
  if (!existingRule) {
    await prisma.rule.create({ data: { content: defaultRules } });
  }

  console.log('Seed OK:', {
    superAdminId: superAdmin.id,
    moderatorId: moderator.id,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

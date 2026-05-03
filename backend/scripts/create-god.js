#!/usr/bin/env node
/**
 * Одноразовое создание учётной записи GOD с случайным паролем (режим «бог»).
 * Учётные данные выводятся в консоль и дублируются в .god-credentials.txt в каталоге backend.
 * Запуск: npm run create:god
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

import { assignUniqueInviteCode } from '../src/utils/inviteCode.js';

const prisma = new PrismaClient();

async function main() {
  console.log('\n=== СОЗДАНИЕ РЕЖИМА БОГ (GOD) ===\n');

  const existing = await prisma.user.findFirst({ where: { role: 'GOD' } });
  if (existing) {
    console.log('⚠️  Учётная запись GOD уже существует');
    console.log(`   ID: ${existing.id}`);
    console.log(`   Email: ${existing.email}`);
    await prisma.$disconnect();
    process.exit(0);
  }

  const suffix = crypto.randomBytes(8).toString('hex');
  const email = `god_${suffix}@pineapple.local`;
  const password = crypto.randomBytes(24).toString('hex');
  const name = 'System God';

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);
  const inviteCode = await assignUniqueInviteCode(prisma);

  const god = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: 'GOD',
      status: 'APPROVED',
      isGodMode: true,
      inviteCode,
    },
  });

  const credPath = path.join(process.cwd(), '.god-credentials.txt');
  const credBody = [
    'God Mode Credentials',
    `Created: ${new Date().toISOString()}`,
    `Login (email): ${email}`,
    `Password: ${password}`,
    `ID: ${god.id}`,
    '',
  ].join('\n');

  fs.writeFileSync(credPath, credBody, 'utf8');

  console.log('\n✅ РЕЖИМ БОГ СОЗДАН');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`   Логин (email): ${email}`);
  console.log(`   Пароль: ${password}`);
  console.log(`   ID: ${god.id}`);
  console.log('═══════════════════════════════════════════════════════');
  console.log('\n⚠️  СОХРАНИТЕ ЭТИ ДАННЫЕ В НАДЁЖНОМ МЕСТЕ.');
  console.log(`   Копия записана в: ${credPath}\n`);
  console.log('   Вход в приложение: POST /api/god-mode/login с телом { "login", "password" }\n');

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});

#!/usr/bin/env node
/**
 * Интерактивное создание первого (или дополнительного) SUPER_ADMIN в базе.
 * Запуск из каталога backend: npm run create:superadmin
 */
import readline from 'readline';
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

import { assignUniqueInviteCode } from '../src/utils/inviteCode.js';

const prisma = new PrismaClient();

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function question(query) {
  return new Promise((resolve) => {
    rl.question(query, resolve);
  });
}

async function main() {
  console.log('\n=== СОЗДАНИЕ SUPER_ADMIN ===\n');

  const email = String(await question('Email: ')).trim();
  const name = String(await question('Имя: ')).trim();
  const password = await question('Пароль: ');

  if (!email || !name || !password) {
    console.error('❌ Заполните все поля');
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.error('❌ Пользователь с таким email уже существует');
    process.exit(1);
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);
  const inviteCode = await assignUniqueInviteCode(prisma);

  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: 'SUPER_ADMIN',
      status: 'APPROVED',
      inviteCode,
      profile: {
        create: {
          interests: [],
          customFields: {},
        },
      },
    },
  });

  console.log('\n✅ SUPER_ADMIN создан:');
  console.log(`   ID: ${user.id}`);
  console.log(`   Email: ${user.email}`);
  console.log(`   Имя: ${user.name}`);
  console.log(`   Роль: ${user.role}\n`);

  rl.close();
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  rl.close();
  await prisma.$disconnect();
  process.exit(1);
});

/**
 * Единый экземпляр Prisma Client для всего приложения.
 * В режиме разработки с перезапуском сервера избегаем накопления соединений,
 * переиспользуя клиент через глобальный объект (паттерн из документации Prisma).
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis;

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

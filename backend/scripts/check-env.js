/**
 * Проверка обязательных переменных перед `npm start` (prestart).
 * Загружает .env через dotenv/config (если файл есть).
 */
import 'dotenv/config';

const vars = ['DATABASE_URL', 'JWT_SECRET'];

for (const v of vars) {
  const val = process.env[v];
  if (val == null || String(val).trim() === '') {
    console.error(`Missing ${v}`);
    process.exit(1);
  }
}

console.log('OK');

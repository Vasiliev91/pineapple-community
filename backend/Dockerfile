# API закрытого сообщества (Node.js + Express + Prisma)
FROM node:20-alpine

RUN apk add --no-cache openssl libc6-compat

WORKDIR /app

COPY package.json package-lock.json* ./
COPY prisma ./prisma

RUN npm ci

RUN npx prisma generate

COPY . .

ENV NODE_ENV=production
EXPOSE 3000

# Перед стартом применяем миграции к БД из DATABASE_URL
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]

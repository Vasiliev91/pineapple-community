-- Private chats + God mode (Role GOD, audit extensions, User flags)

-- CreateEnum
CREATE TYPE "PrivateChatType" AS ENUM ('DIRECT', 'GROUP');

CREATE TYPE "PrivateChatRole" AS ENUM ('OWNER', 'MEMBER');

-- AlterEnum: append GOD (PostgreSQL adds at end of enum; порядок не влияет на Prisma Client)
ALTER TYPE "Role" ADD VALUE 'GOD';

ALTER TYPE "AuditAction" ADD VALUE 'PRIVATE_CHAT_CREATE';
ALTER TYPE "AuditAction" ADD VALUE 'PRIVATE_CHAT_ADD_MEMBER';
ALTER TYPE "AuditAction" ADD VALUE 'PRIVATE_CHAT_REMOVE_MEMBER';
ALTER TYPE "AuditAction" ADD VALUE 'PRIVATE_MESSAGE_SEND';
ALTER TYPE "AuditAction" ADD VALUE 'GOD_MODE_ENABLED';
ALTER TYPE "AuditAction" ADD VALUE 'GOD_MODE_DISABLED';

ALTER TYPE "AuditEntity" ADD VALUE 'PRIVATE_CHAT';
ALTER TYPE "AuditEntity" ADD VALUE 'PRIVATE_MESSAGE';

-- AlterTable User
ALTER TABLE "User" ADD COLUMN "isGodMode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "godModeToken" TEXT;

CREATE UNIQUE INDEX "User_godModeToken_key" ON "User"("godModeToken");

-- CreateTable
CREATE TABLE "PrivateChat" (
    "id" SERIAL NOT NULL,
    "type" "PrivateChatType" NOT NULL DEFAULT 'DIRECT',
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PrivateChat_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrivateChatMember" (
    "id" SERIAL NOT NULL,
    "chatId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "role" "PrivateChatRole" NOT NULL DEFAULT 'MEMBER',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateChatMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PrivateMessage" (
    "id" SERIAL NOT NULL,
    "chatId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "text" TEXT,
    "media" JSONB,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "replyToId" INTEGER,
    "isEdited" BOOLEAN NOT NULL DEFAULT false,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateMessage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PrivateChatMember_chatId_userId_key" ON "PrivateChatMember"("chatId", "userId");

CREATE INDEX "PrivateChatMember_chatId_idx" ON "PrivateChatMember"("chatId");

CREATE INDEX "PrivateChatMember_userId_idx" ON "PrivateChatMember"("userId");

CREATE INDEX "PrivateMessage_chatId_createdAt_idx" ON "PrivateMessage"("chatId", "createdAt");

CREATE INDEX "PrivateChat_isActive_idx" ON "PrivateChat"("isActive");

CREATE INDEX "PrivateChat_type_idx" ON "PrivateChat"("type");

ALTER TABLE "PrivateChat" ADD CONSTRAINT "PrivateChat_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivateChatMember" ADD CONSTRAINT "PrivateChatMember_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "PrivateChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PrivateChatMember" ADD CONSTRAINT "PrivateChatMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivateMessage" ADD CONSTRAINT "PrivateMessage_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "PrivateChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PrivateMessage" ADD CONSTRAINT "PrivateMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PrivateMessage" ADD CONSTRAINT "PrivateMessage_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "PrivateMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

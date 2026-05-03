-- Анонимный рейтинг профилей и комментарии к анкетам
CREATE TYPE "RatingType" AS ENUM ('HELPFUL', 'UNHELPFUL');

ALTER TABLE "Profile" ADD COLUMN     "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "ratingCount" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "ProfileComment" (
    "id" SERIAL NOT NULL,
    "profileId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "isEdited" BOOLEAN NOT NULL DEFAULT false,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "helpfulCount" INTEGER NOT NULL DEFAULT 0,
    "unhelpfulCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProfileComment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfileCommentReply" (
    "id" SERIAL NOT NULL,
    "commentId" INTEGER NOT NULL,
    "authorId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "isEdited" BOOLEAN NOT NULL DEFAULT false,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileCommentReply_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfileRating" (
    "id" SERIAL NOT NULL,
    "profileId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileRating_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfileCommentRating" (
    "id" SERIAL NOT NULL,
    "commentId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "type" "RatingType" NOT NULL DEFAULT 'HELPFUL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileCommentRating_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProfileComment_profileId_createdAt_idx" ON "ProfileComment"("profileId", "createdAt");
CREATE INDEX "ProfileCommentReply_commentId_createdAt_idx" ON "ProfileCommentReply"("commentId", "createdAt");
CREATE INDEX "ProfileRating_profileId_idx" ON "ProfileRating"("profileId");

CREATE UNIQUE INDEX "ProfileRating_profileId_userId_key" ON "ProfileRating"("profileId", "userId");
CREATE UNIQUE INDEX "ProfileCommentRating_commentId_userId_key" ON "ProfileCommentRating"("commentId", "userId");

ALTER TABLE "ProfileComment" ADD CONSTRAINT "ProfileComment_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfileComment" ADD CONSTRAINT "ProfileComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProfileCommentReply" ADD CONSTRAINT "ProfileCommentReply_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "ProfileComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfileCommentReply" ADD CONSTRAINT "ProfileCommentReply_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProfileRating" ADD CONSTRAINT "ProfileRating_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfileRating" ADD CONSTRAINT "ProfileRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ProfileCommentRating" ADD CONSTRAINT "ProfileCommentRating_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "ProfileComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfileCommentRating" ADD CONSTRAINT "ProfileCommentRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

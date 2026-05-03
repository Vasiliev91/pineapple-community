/**
 * Загрузка файлов (multer): аватары и медиа к новостям.
 */
import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import multer from 'multer';

export const UPLOAD_ROOT = path.join(process.cwd(), 'uploads');

export function ensureUploadDirs() {
  for (const sub of ['avatars', 'news']) {
    const dir = path.join(UPLOAD_ROOT, sub);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function safeName(originalname) {
  const ext = path.extname(originalname || '').slice(0, 12) || '';
  return `${Date.now()}-${randomBytes(8).toString('hex')}${ext}`;
}

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(UPLOAD_ROOT, 'avatars')),
  filename: (_req, file, cb) => cb(null, safeName(file.originalname)),
});

const avatarMulter = multer({
  storage: avatarStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|gif|webp)$/i.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Допустимы только изображения: jpeg, png, gif, webp'));
    }
  },
});

const newsStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, path.join(UPLOAD_ROOT, 'news')),
  filename: (_req, file, cb) => cb(null, safeName(file.originalname)),
});

const newsMulter = multer({
  storage: newsStorage,
  limits: { fileSize: 80 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\//i.test(file.mimetype) || /^video\//i.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Допустимы только изображения или видео'));
    }
  },
});

/**
 * Оборачивает multer middleware: отдаёт 400 с текстом вместо необработанной ошибки.
 */
export function withMulter(multerMiddleware) {
  return (req, res, next) => {
    multerMiddleware(req, res, (err) => {
      if (err) {
        return res.status(400).json({ message: err.message || 'Ошибка загрузки файла' });
      }
      next();
    });
  };
}

/** Поле формы: avatar */
export const uploadAvatar = withMulter(avatarMulter.single('avatar'));

/** Поле формы: file */
export const uploadNewsFile = withMulter(newsMulter.single('file'));

/** Публичный путь URL файла в БД (отдаётся клиенту только через GET /api/media/:id). */
export function publicUploadUrl(subdir, filename) {
  return `/uploads/${subdir}/${filename}`;
}

/** Тип медиа для Prisma по mimetype. */
export function mediaTypeFromMimetype(mimetype) {
  if (/^video\//i.test(mimetype || '')) return 'VIDEO';
  return 'IMAGE';
}

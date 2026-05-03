import path from 'path';

/** MIME по расширению имени файла (используется для GET /api/media/:id). */
export const getContentType = (filename) => {
  const ext = path.extname(filename).toLowerCase();
  const types = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
  };
  return types[ext] || 'application/octet-stream';
};

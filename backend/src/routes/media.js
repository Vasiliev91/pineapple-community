/**
 * GET /api/media/:id — потоковая отдача загруженных файлов с проверкой JWT и прав доступа.
 * Вспомогательная функция типа контента: ../utils/getContentType.js (реэкспорт ниже).
 */
import { Router } from 'express';

import { getMediaFile } from '../controllers/mediaController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();

const authChain = [verifyToken, isNotBanned, isApproved];

router.get('/:id', ...authChain, getMediaFile);

export default router;

export { getContentType } from '../utils/getContentType.js';

/**
 * Новости: список по groupId (query), CRUD и загрузка медиа.
 */
import { Router } from 'express';
import * as newsController from '../controllers/newsController.js';
import { uploadNewsFile } from '../middlewares/upload.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { checkGroupMembership } from '../middlewares/groupMembership.js';

const router = Router();

const auth = [verifyToken, isNotBanned, isApproved];

router.get('/', auth, checkGroupMembership, newsController.getNewsForGroup);
router.post('/', auth, checkGroupMembership, newsController.createNews);
router.post('/:id/media', auth, uploadNewsFile, newsController.uploadNewsMedia);

router.get('/:id', auth, newsController.getNewsById);
router.put('/:id', auth, newsController.updateNews);
router.delete('/:id', auth, newsController.deleteNews);

export default router;

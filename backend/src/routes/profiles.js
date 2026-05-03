/**
 * Профили: по группе, свой профиль, обновление и аватар.
 * Общего списка всех анкет нет (утечка в закрытом сообществе).
 */
import { Router } from 'express';
import * as profileController from '../controllers/profileController.js';
import { uploadAvatar } from '../middlewares/upload.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { checkGroupMembership } from '../middlewares/groupMembership.js';

const router = Router();

const auth = [verifyToken, isNotBanned, isApproved];

router.get('/group/:groupId', auth, checkGroupMembership, profileController.getAllProfilesByGroup);
router.get('/me', auth, profileController.getMyProfile);
router.patch('/me', auth, profileController.updateMyProfile);
router.post('/me/avatar', auth, uploadAvatar, profileController.uploadAvatar);
/* Глобальный GET / удалён: список анкет только в контексте группы — GET /group/:groupId */

export default router;

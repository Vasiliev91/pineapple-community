/**
 * Админ-эндпоинты: только MODERATOR и SUPER_ADMIN (после verifyToken, бана, одобрения аккаунта).
 */
import { Router } from 'express';
import * as adminController from '../controllers/adminController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isModeratorOrAbove } from '../middlewares/roles.js';

const router = Router();

const moderatorChain = [verifyToken, isNotBanned, isApproved, isModeratorOrAbove];

router.get('/pending-users', moderatorChain, adminController.getPendingUsers);
router.post('/approve', moderatorChain, adminController.approveUser);
router.get('/stats', moderatorChain, adminController.getStats);

export default router;

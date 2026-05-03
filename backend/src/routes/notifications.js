/**
 * Уведомления пользователя.
 */
import { Router } from 'express';
import * as notificationController from '../controllers/notificationController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();

const chain = [verifyToken, isNotBanned, isApproved];

router.get('/unread-count', chain, notificationController.getUnreadCount);
router.post('/mark-all-read', chain, notificationController.markAllAsRead);
router.patch('/:id/read', chain, notificationController.markAsRead);
router.get('/', chain, notificationController.getNotifications);

export default router;

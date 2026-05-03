/**
 * API супер-администратора. Цепочка: авторизация, не в бане, одобрен, роль SUPER_ADMIN.
 */
import { Router } from 'express';
import * as superAdminController from '../controllers/superAdminController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isSuperAdmin } from '../middlewares/roles.js';

const router = Router();

const chain = [verifyToken, isNotBanned, isApproved, isSuperAdmin];

// Статичный путь до параметрического :id
router.get('/users/banned', chain, superAdminController.getBannedUsers);

router.get('/users', chain, superAdminController.getAllUsers);
router.post('/users', chain, superAdminController.createUser);
router.get('/users/:id', chain, superAdminController.getUserById);
router.patch('/users/:id/role', chain, superAdminController.changeUserRole);
router.delete('/users/:id', chain, superAdminController.deleteUser);
router.post('/users/:id/ban', chain, superAdminController.banUser);
router.post('/users/:id/unban', chain, superAdminController.unbanUser);

export default router;

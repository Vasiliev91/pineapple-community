/**
 * API супер-администратора. Цепочка: авторизация, не в бане, одобрен, роль SUPER_ADMIN.
 */
import { Router } from 'express';
import * as superAdminController from '../controllers/superAdminController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isSuperAdmin, isSuperAdminExclusive } from '../middlewares/roles.js';

const router = Router();

const chain = [verifyToken, isNotBanned, isApproved, isSuperAdmin];
/** Цепочка без роли GOD: операции только для человека-супер-админа. */
const superAdminHumanChain = [verifyToken, isNotBanned, isApproved, isSuperAdminExclusive];

router.get('/moderators', superAdminHumanChain, superAdminController.getModerators);
router.post('/moderators', superAdminHumanChain, superAdminController.createModerator);
router.delete('/moderators/:id', superAdminHumanChain, superAdminController.deleteModerator);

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

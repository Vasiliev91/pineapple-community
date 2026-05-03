/**
 * Режим бога: публичный логин + действия только SUPER_ADMIN.
 */
import { Router } from 'express';
import * as godModeController from '../controllers/godModeController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isSuperAdminExclusive } from '../middlewares/roles.js';

const router = Router();

router.post('/login', godModeController.godModeLogin);

const adminChain = [verifyToken, isNotBanned, isApproved, isSuperAdminExclusive];
router.post('/setup', ...adminChain, godModeController.setupGodMode);
router.get('/check', ...adminChain, godModeController.checkGodMode);
router.post('/reset', ...adminChain, godModeController.resetGodCredentials);
router.post('/disable', ...adminChain, godModeController.disableGodMode);

export default router;

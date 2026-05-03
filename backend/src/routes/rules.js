/**
 * Правила сообщества.
 */
import { Router } from 'express';
import * as rulesController from '../controllers/rulesController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isSuperAdmin } from '../middlewares/roles.js';

const router = Router();

const auth = [verifyToken, isNotBanned, isApproved];
const superOnly = [...auth, isSuperAdmin];

router.get('/', auth, rulesController.getRules);
router.put('/', superOnly, rulesController.updateRules);

export default router;

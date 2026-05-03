/**
 * Журнал аудита (SUPER_ADMIN).
 */
import { Router } from 'express';
import * as auditLogController from '../controllers/auditLogController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isSuperAdmin } from '../middlewares/roles.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved, isSuperAdmin];

router.get('/stats', chain, auditLogController.getAuditStats);
router.get('/', chain, auditLogController.getAuditLogs);

export default router;

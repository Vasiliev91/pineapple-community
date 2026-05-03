/**
 * Рефералы: код приглашения, список заявок, подтверждение / отклонение.
 */
import { Router } from 'express';
import * as inviteController from '../controllers/inviteController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();

const chain = [verifyToken, isNotBanned, isApproved];

router.get('/my-code', chain, inviteController.getMyInviteCode);
router.get('/my-invites', chain, inviteController.getMyInvites);
router.post('/confirm/:inviteId', chain, inviteController.confirmInvite);
router.post('/reject/:inviteId', chain, inviteController.rejectInvite);

export default router;

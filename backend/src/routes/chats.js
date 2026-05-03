/**
 * REST: комнаты чата.
 */
import { Router } from 'express';
import * as chatController from '../controllers/chatController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.get('/', chain, chatController.getAllChats);
router.post('/', chain, chatController.createChat);
router.get('/:id', chain, chatController.getChatById);
router.post('/:id/join', chain, chatController.joinChat);
router.post('/:id/leave', chain, chatController.leaveChat);
router.get('/:id/members', chain, chatController.getChatMembers);
router.patch('/:id/members/:userId/role', chain, chatController.updateMemberRole);

export default router;

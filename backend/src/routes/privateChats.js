/**
 * Приватные чаты (REST).
 */
import { Router } from 'express';
import * as privateChatController from '../controllers/privateChatController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.get('/my', chain, privateChatController.getMyPrivateChats);
router.post('/direct/:targetUserId', chain, privateChatController.createOrGetDirectChat);
router.post('/group', chain, privateChatController.createGroupChat);

router.get('/:id/messages', chain, privateChatController.getPrivateMessages);
router.post('/:id/messages', chain, privateChatController.sendPrivateMessage);
router.put('/:id/messages/:messageId', chain, privateChatController.updatePrivateMessage);
router.delete('/:id/messages/:messageId', chain, privateChatController.deletePrivateMessage);
router.post('/:id/members', chain, privateChatController.addMemberToPrivateChat);
router.delete('/:id/members/:userId', chain, privateChatController.removeMemberFromPrivateChat);
router.delete('/:id/leave', chain, privateChatController.leavePrivateChat);

export default router;

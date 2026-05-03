/**
 * REST: сообщения (пути /chat/:chatRoomId и /msg/:messageId).
 */
import { Router } from 'express';
import * as messageController from '../controllers/messageController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.get('/chat/:chatRoomId', chain, messageController.getMessages);
router.post('/chat/:chatRoomId', chain, messageController.sendMessage);
router.put('/msg/:messageId', chain, messageController.updateMessage);
router.delete('/msg/:messageId', chain, messageController.deleteMessage);
router.post('/msg/:messageId/reactions', chain, messageController.addReaction);
router.delete('/msg/:messageId/reactions', chain, messageController.removeReaction);

export default router;

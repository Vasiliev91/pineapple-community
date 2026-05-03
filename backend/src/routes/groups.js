/**
 * Маршруты /api/groups
 */
import { Router } from 'express';
import * as groupController from '../controllers/groupController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isModeratorOrAbove } from '../middlewares/roles.js';

const router = Router();

const auth = [verifyToken, isNotBanned, isApproved];

router.post('/', auth, isModeratorOrAbove, groupController.createGroup);
router.get('/member', auth, groupController.getGroupsForMember);
router.get('/', auth, groupController.getAllGroups);
router.get('/:id/permissions', auth, groupController.getGroupPermissions);
router.get('/:id', auth, groupController.getGroupById);
router.patch('/:id', auth, groupController.updateGroup);
router.delete('/:id', auth, groupController.deleteGroup);

router.post('/:id/members', auth, groupController.addMemberToGroup);
router.delete('/:id/members/:userId', auth, groupController.removeMemberFromGroup);
router.patch('/:id/members/:userId/role', auth, groupController.assignModeratorInGroup);

export default router;

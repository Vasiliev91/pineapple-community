/**
 * Разделы: /group/:groupId и операции по id раздела.
 */
import { Router } from 'express';
import * as sectionController from '../controllers/sectionController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { checkGroupMembership } from '../middlewares/groupMembership.js';

const router = Router();

const auth = [verifyToken, isNotBanned, isApproved];

router.put('/group/:groupId/reorder', auth, checkGroupMembership, sectionController.reorderSections);
router.get('/group/:groupId', auth, checkGroupMembership, sectionController.getSectionsByGroup);
router.post('/group/:groupId', auth, checkGroupMembership, sectionController.createSection);

router.get('/:id', auth, sectionController.getSectionById);
router.put('/:id', auth, sectionController.updateSection);
router.delete('/:id', auth, sectionController.deleteSection);

export default router;

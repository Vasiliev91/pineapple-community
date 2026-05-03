/**
 * Маршруты комментариев к анкетам под префиксом /api/profiles.
 * Специфичные пути объявляем раньше параметрических (:profileId).
 */
import { Router } from 'express';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import * as profileCommentController from '../controllers/profileCommentController.js';
import * as profileCommentRatingController from '../controllers/profileCommentRatingController.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.put('/comments/:id', chain, profileCommentController.updateComment);
router.delete('/comments/:id', chain, profileCommentController.deleteComment);
router.post('/comments/:id/replies', chain, profileCommentController.addReply);
router.post('/comments/:id/rate', chain, profileCommentRatingController.rateComment);
router.delete('/comments/:id/rate', chain, profileCommentRatingController.removeRating);

router.get('/:profileId/comments', chain, profileCommentController.getComments);
router.post('/:profileId/comments', chain, profileCommentController.addComment);

export default router;

/**
 * Анонимный рейтинг профиля: /api/profiles/:userId/rating и т.д.
 */
import { Router } from 'express';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isGod } from '../middlewares/roles.js';
import * as profileRatingController from '../controllers/profileRatingController.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.get('/rating-details/:userId', chain, isGod, profileRatingController.getRatingDetails);
router.get('/:userId/rating', chain, profileRatingController.getProfileRating);
router.post('/:userId/rate', chain, profileRatingController.rateProfile);

export default router;

/**
 * REST: опросы.
 */
import { Router } from 'express';
import * as pollController from '../controllers/pollController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.post('/', chain, pollController.createPoll);
router.get('/:id', chain, pollController.getPoll);
router.post('/:id/vote', chain, pollController.vote);
router.get('/:id/results', chain, pollController.getPollResults);
router.patch('/:id/close', chain, pollController.closePoll);

export default router;

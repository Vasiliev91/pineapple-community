/**
 * Мероприятия API.
 */
import { Router } from 'express';
import * as eventController from '../controllers/eventController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isModeratorOrAbove } from '../middlewares/roles.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.get('/', chain, eventController.getEvents);
router.post('/', chain, isModeratorOrAbove, eventController.createEvent);
router.get('/:id', chain, eventController.getEventById);
router.put('/:id', chain, eventController.updateEvent);
router.delete('/:id', chain, eventController.deleteEvent);
router.post('/:id/register', chain, eventController.registerForEvent);
router.delete('/:id/cancel', chain, eventController.cancelRegistration);

export default router;

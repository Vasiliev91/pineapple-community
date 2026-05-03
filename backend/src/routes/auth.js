/**
 * Маршруты /api/auth — публично: POST /register, POST /login;
 * GET /me — JWT, не в бане, статус APPROVED.
 */
import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';

const router = Router();

router.post('/register', authController.register);
router.post('/login', authController.login);

router.get('/me', verifyToken, isNotBanned, isApproved, authController.getMe);

export default router;

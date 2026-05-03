/**
 * Города API.
 */
import { Router } from 'express';
import * as cityController from '../controllers/cityController.js';
import { verifyToken, isApproved } from '../middlewares/auth.js';
import { isNotBanned } from '../middlewares/banCheck.js';
import { isModeratorOrAbove, isSuperAdmin } from '../middlewares/roles.js';

const router = Router();
const chain = [verifyToken, isNotBanned, isApproved];

router.get('/', chain, cityController.getAllCities);
router.post('/switch', chain, cityController.switchCity);
router.get('/id/:id', chain, cityController.getCityByNumericId);
router.post('/', chain, isModeratorOrAbove, cityController.createCity);
router.patch('/:id', chain, isSuperAdmin, cityController.updateCity);
router.delete('/:id', chain, isSuperAdmin, cityController.deleteCity);
router.get('/:slug', chain, cityController.getCityBySlug);

export default router;

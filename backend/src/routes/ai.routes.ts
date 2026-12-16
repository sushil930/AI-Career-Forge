import { Router } from 'express';
import { verifyKeyController } from '../controllers/ai.controller';
import { aiVerifyLimiter } from '../middleware/rateLimit.middleware';

const router = Router();

// POST /api/ai/verify - Test user-supplied provider key, model quota, and JSON analysis compatibility
router.post('/verify', aiVerifyLimiter, verifyKeyController);

export default router;

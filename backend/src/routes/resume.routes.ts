import { Router } from 'express';
import { authenticateToken, optionalAuthenticateToken } from '../middleware/auth.middleware';
import {
    resumeAnalyzeLimiter,
    resumeReadLimiter,
    resumeUploadByokLimiter,
    resumeUploadLimiter,
} from '../middleware/rateLimit.middleware';
// Import controller and multer config
import { uploadResume, analyzeResume, getUploadedResumes, getAnalyzeLimitStatus } from '../controllers/resume.controller';
import upload from '../config/multer.config'; // Import the configured multer instance

const router = Router();

// GET /api/resumes - Get list of uploaded resumes for the user
router.get(
    '/', // Root path relative to /api/resumes
    authenticateToken,
    resumeReadLimiter,
    getUploadedResumes
);

// GET /api/resumes/analyze-limit - Read remaining analysis quota without consuming it
router.get(
    '/analyze-limit',
    resumeReadLimiter,
    getAnalyzeLimitStatus
);

// POST /api/resumes/upload - Upload and parse a resume (rate-limited; attaches user when signed in)
router.post(
    '/upload',
    resumeUploadLimiter,
    resumeUploadByokLimiter,
    optionalAuthenticateToken,
    upload.single('resumeFile'), // Handle single file upload named 'resumeFile'
    uploadResume // Process the uploaded file
);

// POST /api/resumes/:resumeId/analyze - Analyze a specific resume (rate-limited; verifies ownership)
router.post(
    '/:resumeId/analyze',
    resumeAnalyzeLimiter,
    optionalAuthenticateToken,
    analyzeResume // Call the analysis controller function
);

export default router;

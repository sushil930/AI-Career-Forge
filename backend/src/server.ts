import express, { Express, NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import multer from 'multer';
// Firebase admin import might not be needed here anymore if init is handled elsewhere
// import admin from 'firebase-admin'; 

// Import routes
import authRoutes from './routes/auth.routes';
import resumeRoutes from './routes/resume.routes'; // Import resume routes
import builderRoutes from './routes/builder.routes'; // Import builder routes
import matchRoutes from './routes/match.routes'; // Import match routes
import tipsRoutes from './routes/tips.routes'; // Import tips routes
import coverLetterRoutes from './routes/coverLetter.routes'; // Import the new routes
import activityRoutes from './routes/activity.routes'; // Import activity routes
import aiRoutes from './routes/ai.routes'; // Import BYOK verification routes

dotenv.config(); // Load environment variables from .env file

// --- Firebase Admin SDK Initialization REMOVED (handled in config/firebase.config.ts) ---
// try { ... } catch { ... } block removed
// ------------------------------------------------------------------------------------

const app: Express = express();
const port = process.env.PORT || 3001; // Default to 3001 if PORT not in .env

// Trust first proxy hop (e.g., Vercel edge) so rate limiting uses the real client IP
app.set('trust proxy', 1);

const allowedOrigins = new Set(
    [
        ...(process.env.FRONTEND_URL
            ? process.env.FRONTEND_URL.split(',').map((origin) => origin.trim()).filter(Boolean)
            : []),
        ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
        ...(process.env.VERCEL_BRANCH_URL ? [`https://${process.env.VERCEL_BRANCH_URL}`] : []),
        ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
            : []),
    ]
);

// Middleware
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.size === 0 || allowedOrigins.has(origin)) {
            callback(null, true);
            return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true, // Optional: If you need to send cookies or authorization headers
    exposedHeaders: ['RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After'],
}));
app.use(express.json()); // Parse JSON request bodies
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded request bodies

// API Routes
app.use('/api/auth', authRoutes); // Use auth routes under /api/auth
app.use('/api/resumes', resumeRoutes); // Use resume routes under /api/resumes
app.use('/api/builder', builderRoutes); // Use builder routes under /api/builder
app.use('/api/match', matchRoutes); // Use match routes under /api/match
app.use('/api/tips', tipsRoutes); // Use tips routes under /api/tips
app.use('/api/cover-letter', coverLetterRoutes); // Use the new routes
app.use('/api/activity', activityRoutes); // Use activity routes
app.use('/api/ai', aiRoutes); // Use BYOK AI verification routes

// Basic route
app.get('/', (req: Request, res: Response) => {
    res.send('AI Resume Pro Backend is running!');
});

// Handle upload validation, CORS, and unexpected errors with JSON responses
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError || err.message.includes('Invalid file type')) {
        res.status(400).json({ message: err.message });
        return;
    }
    if (err.message.includes('not allowed by CORS')) {
        res.status(403).json({ message: err.message });
        return;
    }
    console.error('[server]: Unhandled error:', err.message);
    res.status(500).json({ message: 'Internal server error' });
});

// Start the server only if running directly (not imported as a module)
if (require.main === module) {
    app.listen(port, () => {
        console.log(`[server]: Server is running at http://localhost:${port}`);
    });
}

export default app; // Export the app instance for testing 
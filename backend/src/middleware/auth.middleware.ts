import { Request as ExpressRequest, Response, NextFunction } from 'express';
import admin from 'firebase-admin';

// Extend Express Request interface to include 'user' property
export interface CustomRequest extends ExpressRequest {
    user?: admin.auth.DecodedIdToken;
}

const verifyBearerToken = async (req: CustomRequest, res: Response, token: string): Promise<boolean> => {
    try {
        const decodedToken = await admin.auth().verifyIdToken(token);
        req.user = decodedToken;
        console.log(`[auth]: User authenticated: ${decodedToken.uid}`);
        return true;
    } catch (error: unknown) {
        if (error instanceof Error) {
            console.error("[auth]: Token verification failed:", error.message);
            const err = error as { code?: string; message: string };
            if (err.code === 'auth/id-token-expired') {
                res.status(401).json({ message: 'Unauthorized: Token expired' });
            } else {
                res.status(401).json({ message: 'Unauthorized: Token verification failed', error: err.message });
            }
        }
        return false;
    }
};

export const authenticateToken = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.split(' ')[1]; // Expecting "Bearer <token>"

    if (!token) {
        res.status(401).json({ message: 'Unauthorized: No token provided' });
        return;
    }

    if (await verifyBearerToken(req, res, token)) {
        next();
    }
};

/**
 * Verifies a Firebase Bearer token when present while allowing anonymous access when omitted.
 * Rejects malformed or expired tokens with 401 so authenticated clients fail loudly.
 */
export const optionalAuthenticateToken = async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
        next();
        return;
    }

    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
        res.status(401).json({ message: 'Unauthorized: Invalid authorization header format' });
        return;
    }

    if (await verifyBearerToken(req, res, token)) {
        next();
    }
};

// Export authenticateToken as requireAuth for consistency across the codebase
export const requireAuth = authenticateToken;

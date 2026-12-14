import { Request } from 'express';
import { ipKeyGenerator, rateLimit, RateLimitRequestHandler } from 'express-rate-limit';
import { CustomRequest } from './auth.middleware';

interface LimiterOptions {
    windowMs: number;
    limit: number;
    message: string;
}

const getClientKey = (req: Request): string => {
    const userId = (req as CustomRequest).user?.uid;
    if (userId) {
        return `uid:${userId}`;
    }
    return `ip:${ipKeyGenerator(req.ip || req.socket.remoteAddress || '127.0.0.1')}`;
};

/**
 * Creates a rate-limiting middleware keyed by authenticated user ID or normalized client IP.
 */
const createLimiter = ({ windowMs, limit, message }: LimiterOptions): RateLimitRequestHandler =>
    rateLimit({
        windowMs,
        limit,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: getClientKey,
        message: { message },
    });

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export const resumeUploadLimiter = createLimiter({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: 15,
    message: 'Too many resume uploads. Please wait a few minutes before trying again.',
});

export const resumeAnalyzeLimiter = createLimiter({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: 10,
    message: 'Too many resume analysis requests. Please wait a few minutes before trying again.',
});

export const resumeReadLimiter = createLimiter({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: 60,
    message: 'Too many requests. Please wait a few minutes before trying again.',
});

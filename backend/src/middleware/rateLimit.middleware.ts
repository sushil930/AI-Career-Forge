import { Request } from 'express';
import { ipKeyGenerator, rateLimit, RateLimitRequestHandler } from 'express-rate-limit';
import { CustomRequest } from './auth.middleware';

interface LimiterOptions {
    windowMs: number;
    limit: number;
    message: string;
}

export interface RateLimitStatus {
    limit: number;
    remaining: number;
    used: number;
    resetSeconds: number | null;
    resetAt: string | null;
}

const getIpKey = (req: Request): string =>
    `ip:${ipKeyGenerator(req.ip || req.socket.remoteAddress || '127.0.0.1')}`;

const getClientKey = (req: Request): string => {
    const userId = (req as CustomRequest).user?.uid;
    if (userId) {
        return `uid:${userId}`;
    }
    return getIpKey(req);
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
export const RESUME_ANALYZE_LIMIT = 10;

export const resumeUploadLimiter = createLimiter({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: 15,
    message: 'Too many resume uploads. Please wait a few minutes before trying again.',
});

export const resumeAnalyzeLimiter = createLimiter({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: RESUME_ANALYZE_LIMIT,
    message: 'Too many resume analysis requests. Please wait a few minutes before trying again.',
});

export const resumeReadLimiter = createLimiter({
    windowMs: FIFTEEN_MINUTES_MS,
    limit: 60,
    message: 'Too many requests. Please wait a few minutes before trying again.',
});

/**
 * Reads the caller's current resume-analysis rate limit status without incrementing the counter.
 */
export const getResumeAnalyzeRateStatus = async (req: Request): Promise<RateLimitStatus> => {
    // resumeAnalyzeLimiter runs before optionalAuthenticateToken, so its store key is always IP-based
    const info = await resumeAnalyzeLimiter.getKey(getIpKey(req));
    const used = info?.totalHits ?? 0;
    const remaining = Math.max(0, RESUME_ANALYZE_LIMIT - used);
    const resetTime = info?.resetTime;
    const resetSeconds = resetTime
        ? Math.max(0, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
        : null;

    return {
        limit: RESUME_ANALYZE_LIMIT,
        remaining,
        used,
        resetSeconds,
        resetAt: resetTime ? resetTime.toISOString() : null,
    };
};

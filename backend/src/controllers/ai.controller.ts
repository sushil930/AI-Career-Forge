import { Request, Response } from 'express';
import { ByokConfig, LlmRequestError } from '../config/aiProviders';
import {
    extractByokConfig,
    verifyByokConfig,
    VerifyByokResponse,
} from '../services/llm.service';

const buildFailedChecks = (
    error: LlmRequestError
): VerifyByokResponse['checks'] => {
    if (error.code === 'INVALID_BYOK_CONFIG') {
        return {
            auth: { passed: false, message: error.message },
            modelAndQuota: { passed: false, message: 'Skipped until configuration is valid.' },
            jsonAnalysis: { passed: false, message: 'Skipped until configuration is valid.' },
        };
    }

    if (error.code === 'INVALID_API_KEY') {
        return {
            auth: { passed: false, message: error.message },
            modelAndQuota: { passed: false, message: 'Could not verify model access without valid auth.' },
            jsonAnalysis: { passed: false, message: 'Could not verify JSON output without valid auth.' },
        };
    }

    return {
        auth: { passed: true, message: 'API key accepted.' },
        modelAndQuota: { passed: false, message: error.message },
        jsonAnalysis: { passed: false, message: 'Could not verify JSON output because the model request failed.' },
    };
};

/**
 * Verifies a user-supplied AI provider key, model access/quota, and structured JSON output.
 */
export const verifyKeyController = async (req: Request, res: Response): Promise<void> => {
    try {
        const body = req.body && typeof req.body === 'object' ? (req.body as Partial<ByokConfig>) : undefined;
        const byokConfig = await extractByokConfig(req, body);

        if (!byokConfig) {
            throw new LlmRequestError(
                400,
                'INVALID_BYOK_CONFIG',
                'Provide an API key and provider to verify.'
            );
        }

        const result = await verifyByokConfig(byokConfig);
        res.status(200).json(result);
    } catch (error: unknown) {
        if (error instanceof LlmRequestError) {
            console.error(
                `[ai-verify]: Verification failed [${error.code}] (${error.provider ?? 'unknown'}): ${error.message}`
            );
            res.status(error.status).json({
                ok: false,
                code: error.code,
                ...(error.provider ? { provider: error.provider } : {}),
                jsonMode: 'failed',
                latencyMs: 0,
                checks: buildFailedChecks(error),
                message: error.message,
            });
            return;
        }

        console.error('[ai-verify]: Unexpected verification error:', error instanceof Error ? error.message : error);
        res.status(500).json({
            ok: false,
            code: 'PROVIDER_ERROR',
            jsonMode: 'failed',
            latencyMs: 0,
            checks: {
                auth: { passed: false, message: 'Verification failed unexpectedly.' },
                modelAndQuota: { passed: false, message: 'Verification failed unexpectedly.' },
                jsonAnalysis: { passed: false, message: 'Verification failed unexpectedly.' },
            },
            message: 'Unexpected error while verifying API key.',
        });
    }
};

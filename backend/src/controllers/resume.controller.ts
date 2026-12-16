import { Request, Response } from 'express';
import { AxiosError } from 'axios';

interface ApiError extends Error {
    code?: string;
    status?: string | number;
    response?: {
        status?: string | number;
        data?: { message?: string; };
    };
}

interface ResumeAnalysisResult {
    skills?: string[];
    experience?: string[];
    education?: string[];
    summary?: string;
    // Add other properties as they become clear from AI response structure
}
// import admin from 'firebase-admin'; // Keep for FieldValue type
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { Resume } from '../models/resume.model';
import { isInvalidGeminiKeyError } from '../services/gemini.service';
import {
    extractByokConfig,
    generateText,
    handleLlmControllerError,
    parseAiJson,
} from '../services/llm.service';
import { getResumeAnalyzeRateStatus } from '../middleware/rateLimit.middleware';
// Import initialized db from config
import { db } from '../config/firebase.config';
import admin from 'firebase-admin'; // Still needed for admin.firestore.FieldValue

interface CustomRequest extends Request {
    user?: admin.auth.DecodedIdToken;
}

// const db = admin.firestore(); // Removed: Use imported db

// Placeholder for uploadResume function
export const uploadResume = async (req: CustomRequest, res: Response): Promise<void> => {
    try {
        // If user is not authenticated, assign a generic or null userId
        const userId = req.user ? req.user.uid : 'anonymous';

        // Check if a file was uploaded by multer
        if (!req.file) {
            res.status(400).json({ message: 'Bad Request: No file uploaded' });
            return;
        }

        const file = req.file;
        let parsedText = '';

        console.log(`[upload]: Processing file: ${file.originalname}, Type: ${file.mimetype}, Size: ${file.size} bytes`);

        // Parse based on mimetype
        if (file.mimetype === 'application/pdf') {
            const data = await pdfParse(file.buffer);
            parsedText = data.text;
            console.log(`[upload]: PDF parsed successfully.`);
        } else if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
            const { value } = await mammoth.extractRawText({ buffer: file.buffer });
            parsedText = value;
            console.log(`[upload]: DOCX parsed successfully.`);
        } else {
            // This case should ideally be prevented by multer's fileFilter, but handle defensively
            res.status(400).json({ message: 'Unsupported file type' });
            return;
        }

        // Create Resume data object
        const resumeData: Omit<Resume, 'id'> = {
            userId: userId,
            originalFilename: file.originalname,
            parsedText: parsedText,
            uploadTimestamp: admin.firestore.FieldValue.serverTimestamp() as admin.firestore.Timestamp,
            // analysis field will be added later in Phase 3
        };

        // Use imported db service
        const resumeRef = await db.collection('resumes').add(resumeData);
        console.log(`[upload]: Resume data saved to Firestore with ID: ${resumeRef.id}`);

        // Respond with the ID of the newly created resume document
        res.status(201).json({ message: 'Resume uploaded and parsed successfully', resumeId: resumeRef.id });

    } catch (error: unknown) {
        if (error instanceof Error) {
            console.error("[upload]: Resume upload/parsing error:", error.message);
            res.status(500).json({ message: 'Internal server error during resume processing', error: error.message });
        }
    }
};

// --- Analyze Resume Function ---
export const analyzeResume = async (req: CustomRequest, res: Response): Promise<void> => {
    try {
        const userId = req.user ? req.user.uid : 'anonymous';
        const { resumeId } = req.params;

        if (!resumeId) {
            res.status(400).json({ message: 'Bad Request: Missing resumeId parameter' });
            return;
        }

        // Use imported db service
        const resumeRef = db.collection('resumes').doc(resumeId);
        const resumeDoc = await resumeRef.get();

        if (!resumeDoc.exists) {
            res.status(404).json({ message: 'Resume not found' });
            return;
        }

        const resumeData = resumeDoc.data() as Resume;

        // Verify ownership, allowing anonymous users to analyze anonymously uploaded resumes
        if (resumeData.userId !== userId && !(resumeData.userId === 'anonymous' && userId === 'anonymous')) {
            res.status(403).json({ message: 'Forbidden: You do not own this resume' });
            return;
        }

        if (!resumeData.parsedText || resumeData.parsedText.trim() === '') {
            res.status(400).json({ message: 'Cannot analyze empty resume text' });
            return;
        }

        console.log(`[analyze]: Starting analysis for resume: ${resumeId}, User: ${userId}`);

        // --- Prepare Prompt for Gemini --- (Aligned with frontend ResumeAnalysis interface)
        const prompt = `
          Analyze the following resume text and provide feedback. Structure your response as a JSON object adhering STRICTLY to the following format:
          {
            "overallScore": <integer score 0-100>,
            "categoryScores": {
              "formatting": <integer score 0-100 for layout, readability, consistency>,
              "content": <integer score 0-100 for clarity, conciseness, grammar, spelling>,
              "keywords": <integer score 0-100 for relevance of skills and terms to common job descriptions>,
              "impact": <integer score 0-100 for showcasing achievements and quantifiable results>
            },
            "suggestions": [<array of specific, actionable suggestion strings>],
            "strengths": [<array of specific strength strings>]
          }

          Resume Text:
          --- START RESUME ---
          ${resumeData.parsedText}
          --- END RESUME ---

          Ensure your entire response is ONLY the JSON object requested, without any introductory text, code block markers (\`\`\`), or explanations.

          JSON Response:
        `;

        // --- Call AI Provider ---
        const byokConfig = await extractByokConfig(req);
        const aiTextResponse = await generateText(prompt, {
            temperature: 0.2,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
        }, byokConfig);

        console.log(`[analyze]: Received raw response from AI provider (${byokConfig?.provider ?? 'server-gemini'}) for resume ${resumeId}.`);

        // --- Parse AI Response ---
        let analysisResult: ResumeAnalysisResult = {};
        try {
            analysisResult = parseAiJson<ResumeAnalysisResult>(
                aiTextResponse,
                'Failed to parse AI analysis response as JSON.'
            );
            console.log(`[analyze]: Successfully parsed JSON from AI response for resume ${resumeId}.`);

            // TODO: Add validation for the structure of analysisResult (ensure required keys exist)

        } catch (parseError: unknown) {
            if (parseError instanceof Error) {
                console.error(`[analyze]: Error parsing AI response for resume ${resumeId}:`, parseError.message);
                if (byokConfig) {
                    res.status(502).json({
                        message: 'Your selected model did not return valid JSON for resume analysis. Try another model or re-verify your key.',
                        code: 'INVALID_JSON_OUTPUT',
                        provider: byokConfig.provider,
                    });
                    return;
                }
                console.error(`[analyze]: Raw AI response: ${aiTextResponse}`);
                res.status(500).json({ message: 'Failed to parse AI analysis response', error: parseError.message });
                return;
            }
        }

        // --- Update Firestore --- 
        const analysisUpdateData = {
            analysis: {
                ...analysisResult, // Spread the parsed data
                analysisTimestamp: admin.firestore.FieldValue.serverTimestamp() // Keep admin namespace
            }
        };
        // Use resumeRef obtained earlier
        await resumeRef.update(analysisUpdateData);
        console.log(`[analyze]: Analysis results updated in Firestore for resume: ${resumeId}`);

        const rateLimit = await getResumeAnalyzeRateStatus(req);
        res.status(200).json({
            message: 'Resume analyzed successfully',
            analysis: analysisUpdateData.analysis,
            rateLimit,
        });

    } catch (error: unknown) {
        if (handleLlmControllerError(res, error, `[analyze:${req.params.resumeId}]`)) {
            return;
        }
        if (error instanceof Error) {
            console.error(`[analyze]: Error during resume analysis for resume ${req.params.resumeId}:`, error.message);
            if (isInvalidGeminiKeyError(error)) {
                res.status(500).json({ message: 'Internal Server Error: Invalid Gemini API Key configured.' });
            } else if ((error as ApiError).code === 'permission-denied' || (error as ApiError).status === 'PERMISSION_DENIED') {
                res.status(500).json({ message: 'Internal Server Error: Firebase permission issue.' });
            } else {
                res.status(500).json({ message: 'Internal server error during analysis', error: (error as ApiError).message });
            }
        }
    }
};

// --- Get Uploaded Resumes Function ---
export const getUploadedResumes = async (req: CustomRequest, res: Response): Promise<void> => {
    try {
        if (!req.user) {
            res.status(401).json({ message: 'Unauthorized: User not authenticated' });
            return;
        }
        const userId = req.user.uid;

        console.log(`[getResumes]: Fetching uploaded resumes for user ${userId}`);

        const resumesSnapshot = await db.collection('resumes')
            .where('userId', '==', userId)
            .orderBy('uploadTimestamp', 'desc') // Order by newest first
            .get();

        if (resumesSnapshot.empty) {
            console.log(`[getResumes]: No uploaded resumes found for user ${userId}`);
            res.status(200).json({ resumes: [] }); // Return empty array, not an error
            return;
        }

        const resumes = resumesSnapshot.docs.map(doc => {
            const data = doc.data() as Resume;
            // Return only necessary fields to the frontend
            return {
                id: doc.id,
                originalFilename: data.originalFilename,
                uploadTimestamp: data.uploadTimestamp,
                overallScore: data.analysis?.overallScore, // Include score if available
                analysisTimestamp: data.analysis?.analysisTimestamp
            };
        });

        console.log(`[getResumes]: Found ${resumes.length} uploaded resumes for user ${userId}`);
        res.status(200).json({ resumes });

    } catch (error: unknown) {
        if (error instanceof Error) {
            console.error(`[getResumes]: Error fetching uploaded resumes for user ${req.user?.uid}:`, error.message);
            if ((error as ApiError).code === 'permission-denied' || (error as ApiError).status === 'PERMISSION_DENIED') {
                res.status(500).json({ message: 'Internal Server Error: Firebase permission issue.' });
            } else {
                res.status(500).json({ message: 'Internal server error fetching uploaded resumes', error: error.message });
            }
        }
    }
};

/**
 * Returns the caller's remaining resume analysis quota for the current rate-limit window.
 */
export const getAnalyzeLimitStatus = async (req: CustomRequest, res: Response): Promise<void> => {
    try {
        const status = await getResumeAnalyzeRateStatus(req);
        res.status(200).json(status);
    } catch (error: unknown) {
        console.error('[analyze-limit]: Error fetching rate limit status:', error);
        res.status(500).json({ message: 'Failed to check analysis limit' });
    }
};
import admin from 'firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';
import dotenv from 'dotenv';
import path from 'path';

// Ensure env vars are loaded
dotenv.config();

let db: admin.firestore.Firestore;
let auth: admin.auth.Auth;

const loadServiceAccountCredential = (): admin.credential.Credential => {
    const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (inlineJson) {
        return admin.credential.cert(JSON.parse(inlineJson));
    }

    const base64Json = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim();
    if (base64Json) {
        const decoded = Buffer.from(base64Json, 'base64').toString('utf8');
        return admin.credential.cert(JSON.parse(decoded));
    }

    const serviceAccountValue = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
    if (!serviceAccountValue) {
        throw new Error(
            'Firebase credentials missing: set GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_SERVICE_ACCOUNT_JSON, or FIREBASE_SERVICE_ACCOUNT_BASE64.'
        );
    }

    if (serviceAccountValue.startsWith('{')) {
        return admin.credential.cert(JSON.parse(serviceAccountValue));
    }

    const resolvedPath = path.resolve(serviceAccountValue);
    return admin.credential.cert(resolvedPath);
};

try {
    console.log('[firebase-config]: Attempting Firebase Admin SDK initialization...');
    const credential = loadServiceAccountCredential();

    // Check if already initialized (useful for hot-reloading environments)
    if (admin.apps.length === 0) {
        admin.initializeApp({ credential });
        console.log('[firebase-config]: Firebase Admin SDK initialized successfully.');
    } else {
        console.log('[firebase-config]: Firebase Admin SDK already initialized.');
    }

    // Get the initialized services (use named Firestore database when configured)
    const firestoreDatabaseId = process.env.FIRESTORE_DATABASE_ID?.trim();
    db = firestoreDatabaseId && firestoreDatabaseId !== '(default)'
        ? getFirestore(firestoreDatabaseId)
        : admin.firestore();
    auth = admin.auth();

} catch (error) {
    console.error('[firebase-config]: FATAL Error initializing Firebase Admin SDK:', error);
    // Optional: Rethrow or exit to prevent the app from starting in a broken state
    throw error;
}

// Export the initialized services
export { db, auth };
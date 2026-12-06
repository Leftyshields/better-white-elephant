/**
 * Firebase Client Configuration
 */
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { initializeAnalytics, isSupported } from 'firebase/analytics';
import { resolveAuthDomain } from './authDomain.js';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: resolveAuthDomain(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize services
export const auth = getAuth(app);
export const db = getFirestore(app);

// Initialize Analytics (only in browser environment)
let analytics = null;
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) =>
      import('./analytics.js')
        .then((mod) => {
          mod.notifyFirebaseAnalyticsSupport(supported);
          if (!supported) {
            return undefined;
          }
          try {
            analytics = initializeAnalytics(app, {
              config: {
                send_page_view: false,
              },
            });
          } catch (error) {
            console.error('Firebase Analytics initializeAnalytics error:', error);
            mod.notifyFirebaseAnalyticsSupport(false);
            return undefined;
          }
          mod.syncAnalyticsPageContext(window.location.pathname || '/');
          return mod.flushPendingPageViews();
        })
        .catch((error) => {
          console.error('Firebase Analytics analytics module error:', error);
        }),
    )
    .catch((error) => {
      console.error('Firebase Analytics isSupported error:', error);
      void import('./analytics.js')
        .then((mod) => mod.notifyFirebaseAnalyticsSupport(false))
        .catch((importError) => {
          console.error('Firebase Analytics analytics module import error:', importError);
        });
    });
}

export { analytics };
export default app;
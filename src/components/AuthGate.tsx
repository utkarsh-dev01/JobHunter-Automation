import React, { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { Icon } from './Icon';

interface AuthGateProps {
  externalError?: string | null;
  onClearError?: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ externalError, onClearError }) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const displayedError = errorMsg || externalError || null;

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    onClearError?.();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      let tokenResult = await cred.user.getIdTokenResult();
      if (!cred.user.emailVerified || tokenResult.claims.email_verified !== true) {
        await cred.user.reload();
        tokenResult = await cred.user.getIdTokenResult(true);
      }

      if (!cred.user.emailVerified || tokenResult.claims.email_verified !== true) {
        const accountLabel = cred.user.email ? ` (${cred.user.email})` : '';
        await signOut(auth).catch(() => {});
        setErrorMsg(
          `Your Google account${accountLabel} does not have a verified email address. Please verify your email or sign in with a verified Google account to access JobHunter.`
        );
        setSigningIn(false);
        return;
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setErrorMsg(msg);
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy-ground text-on-surface flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-card-surface border border-outline-variant rounded-md p-7 flex flex-col gap-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded bg-primary flex items-center justify-center shrink-0">
            <Icon name="radar" className="text-on-primary text-[24px]" />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-headline-md text-on-surface leading-tight">
              JobHunter
            </span>
            <span className="font-label text-label-sm text-cyan-accent leading-tight">
              Automation Console
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="font-headline text-title-lg text-on-surface">
            Sign in to your Recruitment Ops workspace
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Connect with Google to sync your LinkedIn keyword monitors, recruiter directory, outreach queue, and activity logs in Firebase Firestore.
          </p>
        </div>

        {displayedError && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
          >
            {displayedError}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={signingIn}
          className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded bg-primary text-on-primary hover:bg-electric-blue transition-colors font-label text-label-lg cursor-pointer disabled:opacity-70"
        >
          <Icon
            name={signingIn ? 'progress_activity' : 'login'}
            className={`text-[20px] ${signingIn ? 'animate-spin' : ''}`}
          />
          <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
        </button>

        <p className="font-body text-body-sm text-on-surface-variant text-center">
          Each authenticated account receives an isolated, Firestore-persisted workspace.
        </p>
      </div>
    </div>
  );
};

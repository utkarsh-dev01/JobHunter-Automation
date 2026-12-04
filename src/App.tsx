import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { AuthGate } from './components/AuthGate';
import { Icon } from './components/Icon';
import { LayoutShell } from './components/LayoutShell';
import { ROUTE_META, useJobHunterStore } from './hooks/useJobHunterStore';
import { auth } from './lib/firebase';
import { JobPost, NavRoute } from './types';
import { ActivityLogView } from './views/ActivityLogView';
import { DashboardView } from './views/DashboardView';
import { EmailAutomationView } from './views/EmailAutomationView';
import { JobSearchView } from './views/JobSearchView';
import { RecruiterDatabaseView } from './views/RecruiterDatabaseView';
import { SettingsView } from './views/SettingsView';

const VALID_ROUTES: NavRoute[] = [
  'dashboard',
  'job-search',
  'recruiter-database',
  'email-automation',
  'activity-log',
  'settings',
];

function getRouteFromHash(): NavRoute {
  const hash = window.location.hash.replace(/^#\/?/, '') as NavRoute;
  return VALID_ROUTES.includes(hash) ? hash : 'dashboard';
}

function AuthenticatedWorkspace({
  user,
  onSignOut,
}: {
  user: User;
  onSignOut: () => Promise<void>;
}) {
  const store = useJobHunterStore(user);
  const [activeRoute, setActiveRoute] = useState<NavRoute>(getRouteFromHash);
  const [inspectedJob, setInspectedJob] = useState<JobPost | null>(null);

  useEffect(() => {
    const title = ROUTE_META[activeRoute].title;
    document.title = `${title} — JobHunter LinkedIn Job Automation System`;
    const targetHash = `#${activeRoute}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, [activeRoute]);

  useEffect(() => {
    const onHashChange = () => {
      setActiveRoute(getRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = (route: NavRoute) => {
    setActiveRoute(route);
    window.location.hash = route;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInspectJobFromDashboard = (job: JobPost) => {
    setInspectedJob(job);
    setActiveRoute('job-search');
    window.location.hash = 'job-search';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (store.loadingWorkspace) {
    return (
      <div className="min-h-screen bg-navy-ground text-on-surface flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Icon name="progress_activity" className="text-[32px] text-electric-blue animate-spin" />
          <p className="font-title text-title-md text-on-surface">
            Loading JobHunter Firestore workspace...
          </p>
        </div>
      </div>
    );
  }

  return (
    <LayoutShell
      activeRoute={activeRoute}
      onNavigate={handleNavigate}
      pendingEmailCount={store.pendingEmailCount}
      lastSyncedAgo={store.metrics.lastSyncedAgo}
      nextScanMinutes={store.nextScanMinutes}
      autoScanEnabled={store.settings.autoScanEnabled}
      notifications={store.notifications}
      unreadCount={store.unreadNotificationCount}
      onMarkNotificationRead={store.markNotificationRead}
      onMarkAllRead={store.markAllNotificationsRead}
      userDisplayName={user.displayName || 'Alex Rivera'}
      userEmail={user.email || ''}
      userPhotoUrl={user.photoURL}
      onSignOut={onSignOut}
    >
      {activeRoute === 'dashboard' && (
        <DashboardView
          store={store}
          onNavigate={handleNavigate}
          onInspectJob={handleInspectJobFromDashboard}
        />
      )}

      {activeRoute === 'job-search' && (
        <JobSearchView
          store={store}
          onNavigate={handleNavigate}
          selectedJob={inspectedJob}
          onSelectJob={setInspectedJob}
        />
      )}

      {activeRoute === 'recruiter-database' && (
        <RecruiterDatabaseView store={store} onNavigate={handleNavigate} />
      )}

      {activeRoute === 'email-automation' && <EmailAutomationView store={store} />}

      {activeRoute === 'activity-log' && (
        <ActivityLogView store={store} onNavigate={handleNavigate} />
      )}

      {activeRoute === 'settings' && <SettingsView store={store} />}
    </LayoutShell>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const wasSignedOutRef = useRef(false);
  const authCheckSeqRef = useRef(0);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      const seq = ++authCheckSeqRef.current;

      if (!firebaseUser) {
        wasSignedOutRef.current = true;
        setUser(null);
        setAuthReady(true);
        return;
      }

      void (async () => {
        try {
          let tokenResult = await firebaseUser.getIdTokenResult();
          if (!firebaseUser.emailVerified || tokenResult.claims.email_verified !== true) {
            await firebaseUser.reload();
            tokenResult = await firebaseUser.getIdTokenResult(true);
          }

          if (seq !== authCheckSeqRef.current) return;

          const isVerified = Boolean(
            firebaseUser.emailVerified && tokenResult.claims.email_verified === true
          );

          if (!isVerified) {
            const accountLabel = firebaseUser.email ? ` (${firebaseUser.email})` : '';
            setAuthError(
              `Your Google account${accountLabel} is not email-verified. JobHunter requires a verified email address before accessing or syncing your Firestore workspace.`
            );
            setUser(null);
            setAuthReady(true);
            await signOut(auth).catch(() => {});
            return;
          }

          setAuthError(null);
          if (wasSignedOutRef.current) {
            wasSignedOutRef.current = false;
            if (window.location.hash !== '#dashboard') {
              window.history.replaceState(
                null,
                '',
                `${window.location.pathname}${window.location.search}#dashboard`
              );
            }
          }
          setUser(firebaseUser);
          setAuthReady(true);
        } catch {
          if (seq !== authCheckSeqRef.current) return;
          setAuthError(
            'Unable to verify your Google account email status. Please sign in again with a verified account.'
          );
          setUser(null);
          setAuthReady(true);
          await signOut(auth).catch(() => {});
        }
      })();
    });
    return () => unsub();
  }, []);

  const handleSignOut = async () => {
    setAuthError(null);
    await signOut(auth);
    if (window.location.hash !== '#dashboard') {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}#dashboard`
      );
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-navy-ground text-on-surface flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Icon name="radar" className="text-[32px] text-electric-blue animate-pulse" />
          <p className="font-body text-body-sm text-on-surface-variant">
            Initializing authentication...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        externalError={authError}
        onClearError={() => setAuthError(null)}
      />
    );
  }

  return <AuthenticatedWorkspace key={user.uid} user={user} onSignOut={handleSignOut} />;
}

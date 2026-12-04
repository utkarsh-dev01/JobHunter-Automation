import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  INITIAL_ACTIVITIES,
  INITIAL_CHART_DATA,
  INITIAL_EMAILS,
  INITIAL_JOBS,
  INITIAL_METRICS,
  INITIAL_MONITORS,
  INITIAL_NOTIFICATIONS,
  INITIAL_RECRUITERS,
  INITIAL_SETTINGS,
  INITIAL_TEMPLATES,
} from '../data/initialData';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { LinkedInDemoPost } from '../data/linkedinDemoPosts';
import {
  CsvImportCommitResult,
  CsvImportPreview,
  isJobPostImported,
  normalizePostUrl,
} from '../lib/csvJobImport';
import {
  VALIDATION_LIMITS,
  validateCustomScanQuery,
  validateEmailDraftFields,
  validateEmailDraftPatch,
  validateEmailTemplateInput,
  validateImportedJobPost,
  validateMonitorInput,
  validateMonitorQuery,
  validateRecruiterFields,
  validateRecruiterPatch,
  validateRejectionReason,
  validateSettingsInput,
} from '../lib/validation';
import {
  ActivityEvent,
  AppNotification,
  AppSettings,
  ChartDayPoint,
  EmailMessage,
  EmailTemplate,
  JobPost,
  KeywordMonitor,
  NavRoute,
  PipelineMetrics,
  Recruiter,
} from '../types';

function cleanUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

const RELEVANT_MATCH_SCORE_THRESHOLD = 85;

function isJobRelevant(job: JobPost, settings: AppSettings): boolean {
  const score = Number(job.matchScore) || 0;
  if (score < RELEVANT_MATCH_SCORE_THRESHOLD) {
    return false;
  }
  if (
    settings.targetEngagements.length > 0 &&
    !settings.targetEngagements.includes(job.engagement)
  ) {
    return false;
  }
  if (settings.excludedKeywords.length > 0) {
    const searchable = `${job.title} ${job.postSnippet} ${(job.keywords || []).join(' ')}`.toLowerCase();
    const hasExcluded = settings.excludedKeywords.some((kw) => {
      const normalized = kw.trim().toLowerCase();
      return normalized !== '' && searchable.includes(normalized);
    });
    if (hasExcluded) {
      return false;
    }
  }
  return true;
}

export function useJobHunterStore(user: User | null) {
  const [lastSyncedAgo, setLastSyncedAgo] = useState<string>(INITIAL_METRICS.lastSyncedAgo);
  const [chartData, setChartData] = useState<ChartDayPoint[]>(INITIAL_CHART_DATA);
  const [monitors, setMonitors] = useState<KeywordMonitor[]>(INITIAL_MONITORS);
  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [recruiters, setRecruiters] = useState<Recruiter[]>([]);
  const [emails, setEmails] = useState<EmailMessage[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>(INITIAL_TEMPLATES);
  const [activities, setActivities] = useState<ActivityEvent[]>(INITIAL_ACTIVITIES);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);

  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(true);
  const [asyncError, setAsyncError] = useState<Error | null>(null);
  const [nextScanMinutes, setNextScanMinutes] = useState<number>(18);
  const [linkedinDemoConnected, setLinkedinDemoConnected] = useState<boolean>(false);
  const [linkedinDemoConnectedAt, setLinkedinDemoConnectedAt] = useState<string | null>(null);

  const debounceTimers = useRef<Map<string, number>>(new Map());
  const emailsRef = useRef<EmailMessage[]>(emails);
  const templatesRef = useRef<EmailTemplate[]>(templates);
  const recruitersRef = useRef<Recruiter[]>(recruiters);
  const settingsRef = useRef<AppSettings>(settings);
  const sendingEmailIdsRef = useRef<Set<string>>(new Set());

  emailsRef.current = emails;
  templatesRef.current = templates;
  recruitersRef.current = recruiters;
  settingsRef.current = settings;

  useEffect(() => {
    if (!user) {
      setLinkedinDemoConnected(false);
      setLinkedinDemoConnectedAt(null);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`jobhunter_linkedin_demo_${user.uid}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { connected?: boolean; connectedAt?: string | null };
        setLinkedinDemoConnected(Boolean(parsed.connected));
        setLinkedinDemoConnectedAt(
          typeof parsed.connectedAt === 'string' ? parsed.connectedAt : null
        );
      } else {
        setLinkedinDemoConnected(false);
        setLinkedinDemoConnectedAt(null);
      }
    } catch {
      setLinkedinDemoConnected(false);
      setLinkedinDemoConnectedAt(null);
    }
  }, [user]);

  if (asyncError) {
    throw asyncError;
  }

  const cancelDebouncedUpdate = useCallback((key: string) => {
    const existingTimer = debounceTimers.current.get(key);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      debounceTimers.current.delete(key);
    }
  }, []);

  const scheduleDebouncedUpdate = useCallback(
    (key: string, fn: () => Promise<void>, delayMs = 450) => {
      cancelDebouncedUpdate(key);
      const nextTimer = window.setTimeout(() => {
        debounceTimers.current.delete(key);
        fn().catch((err) => setAsyncError(err instanceof Error ? err : new Error(String(err))));
      }, delayMs);
      debounceTimers.current.set(key, nextTimer);
    },
    [cancelDebouncedUpdate]
  );

  const seedWorkspaceForUser = useCallback(async (uid: string, currentUser: User) => {
    const userRef = doc(db, 'users', uid);
    const batch = writeBatch(db);

    batch.set(
      doc(db, `users/${uid}/metrics`, 'summary'),
      cleanUndefined({
        ...INITIAL_METRICS,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    INITIAL_CHART_DATA.forEach((pt, index) => {
      batch.set(
        doc(db, `users/${uid}/chartDays`, `day-${index}`),
        cleanUndefined({
          ...pt,
          dayIndex: index,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    INITIAL_MONITORS.forEach((mon) => {
      const { id: _id, ...rest } = mon;
      batch.set(
        doc(db, `users/${uid}/monitors`, mon.id),
        cleanUndefined({
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    INITIAL_JOBS.forEach((job) => {
      const { id: _id, ...rest } = job;
      batch.set(
        doc(db, `users/${uid}/jobs`, job.id),
        cleanUndefined({
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    INITIAL_RECRUITERS.forEach((rec) => {
      const { id: _id, ...rest } = rec;
      batch.set(
        doc(db, `users/${uid}/recruiters`, rec.id),
        cleanUndefined({
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    INITIAL_EMAILS.forEach((mail) => {
      const { id: _id, ...rest } = mail;
      batch.set(
        doc(db, `users/${uid}/emails`, mail.id),
        cleanUndefined({
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    INITIAL_TEMPLATES.forEach((tpl) => {
      const { id: _id, ...rest } = tpl;
      batch.set(
        doc(db, `users/${uid}/templates`, tpl.id),
        cleanUndefined({
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    INITIAL_ACTIVITIES.forEach((act, idx) => {
      const { id: _id, ...rest } = act;
      batch.set(
        doc(db, `users/${uid}/activities`, act.id),
        cleanUndefined({
          ...rest,
          sortOrder: Date.now() - idx * 1000,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    INITIAL_NOTIFICATIONS.forEach((notif, idx) => {
      const { id: _id, ...rest } = notif;
      batch.set(
        doc(db, `users/${uid}/notifications`, notif.id),
        cleanUndefined({
          ...rest,
          sortOrder: Date.now() - idx * 1000,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    batch.set(
      doc(db, `users/${uid}/settings`, 'preferences'),
      cleanUndefined({
        ...INITIAL_SETTINGS,
        senderName: (currentUser.displayName || INITIAL_SETTINGS.senderName).slice(0, 120),
        senderEmail: (currentUser.email || INITIAL_SETTINGS.senderEmail).slice(0, 254),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    batch.update(userRef, {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setLoadingWorkspace(false);
      return;
    }

    let cancelled = false;
    const unsubs: Array<() => void> = [];
    const uid = user.uid;

    async function bootstrapWorkspace() {
      setLoadingWorkspace(true);
      const currentAuthUser = auth.currentUser;
      const authUid = currentAuthUser?.uid ?? null;
      const uidMatchesPath = Boolean(currentAuthUser && authUid === uid);

      console.info('[JobHunter Firebase Diagnostics]', {
        projectId: firebaseConfig.projectId,
        firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
        authCurrentUserExists: Boolean(currentAuthUser),
        authUid,
        pathUid: uid,
        uidMatchesPath,
        emailVerified: currentAuthUser?.emailVerified ?? false,
        templatesQueryPath: `users/${uid}/templates`,
      });

      if (!currentAuthUser || !uidMatchesPath || !currentAuthUser.emailVerified) {
        if (!cancelled) {
          setLoadingWorkspace(false);
          setAsyncError(
            new Error(
              !currentAuthUser || !uidMatchesPath
                ? `Authentication state mismatch before Firestore queries (auth.currentUser=${authUid ?? 'null'}, pathUid=${uid}).`
                : 'A verified Google account email is required to initialize the Firestore workspace.'
            )
          );
        }
        return;
      }

      const userPath = `users/${uid}`;
      const userRef = doc(db, 'users', uid);

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(
            userRef,
            cleanUndefined({
              uid,
              email: (currentAuthUser.email || 'operator@jobhunter.app').slice(0, 254),
              displayName: (currentAuthUser.displayName || 'Alex Rivera').slice(0, 120),
              photoURL: currentAuthUser.photoURL
                ? currentAuthUser.photoURL.slice(0, 500)
                : undefined,
              seeded: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
          await seedWorkspaceForUser(uid, currentAuthUser);
        } else {
          const data = snap.data();
          if (!data?.seeded) {
            await seedWorkspaceForUser(uid, currentAuthUser);
          }
        }
      } catch (error) {
        if (!cancelled) {
          try {
            handleFirestoreError(error, OperationType.WRITE, userPath);
          } catch (formatted) {
            setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
          }
        }
        return;
      }

      if (cancelled) return;

      const ready = {
        jobs: false,
        recruiters: false,
        emails: false,
        settings: false,
      };
      const markReady = (key: keyof typeof ready) => {
        ready[key] = true;
        if (!cancelled && ready.jobs && ready.recruiters && ready.emails && ready.settings) {
          setLoadingWorkspace(false);
        }
      };

      unsubs.push(
        onSnapshot(
          doc(db, `users/${uid}/metrics`, 'summary'),
          (docSnap) => {
            if (docSnap.exists()) {
              const d = docSnap.data();
              setLastSyncedAgo(d.lastSyncedAgo || INITIAL_METRICS.lastSyncedAgo);
            }
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.GET, `users/${uid}/metrics/summary`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/chartDays`), where('ownerId', '==', uid)),
          (snap) => {
            if (!snap.empty) {
              const sortedChart = snap.docs
                .map((d) => d.data())
                .sort((a, b) => (Number(a.dayIndex) || 0) - (Number(b.dayIndex) || 0))
                .map((data) => ({
                  date: data.date,
                  totalPosts: data.totalPosts,
                  relevantJobs: data.relevantJobs,
                }));
              setChartData(sortedChart);
            }
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/chartDays`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/monitors`), where('ownerId', '==', uid)),
          (snap) => {
            setMonitors(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  query: data.query,
                  region: data.region,
                  engagement: data.engagement,
                  active: data.active,
                  postsMatched24h: data.postsMatched24h,
                  lastScanAgo: data.lastScanAgo,
                };
              })
            );
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/monitors`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/jobs`), where('ownerId', '==', uid)),
          (snap) => {
            const sortedJobs = snap.docs
              .map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  title: data.title,
                  company: data.company,
                  location: data.location,
                  workMode: data.workMode,
                  engagement: data.engagement,
                  recruiterId: data.recruiterId ?? null,
                  recruiterName: data.recruiterName,
                  recruiterEmail: data.recruiterEmail,
                  postedAgo: data.postedAgo,
                  postedTimestamp: data.postedTimestamp,
                  status: data.status,
                  matchScore: data.matchScore,
                  keywords: data.keywords || [],
                  rateRange: data.rateRange,
                  linkedinUrl: data.linkedinUrl,
                  postSnippet: data.postSnippet,
                };
              })
              .sort((a, b) => (b.postedTimestamp || 0) - (a.postedTimestamp || 0));
            setJobs(sortedJobs);
            markReady('jobs');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/jobs`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/recruiters`), where('ownerId', '==', uid)),
          (snap) => {
            setRecruiters(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  name: data.name,
                  title: data.title,
                  company: data.company,
                  email: data.email,
                  linkedinUrl: data.linkedinUrl,
                  phone: data.phone,
                  location: data.location,
                  verification: data.verification,
                  outreachStatus: data.outreachStatus,
                  matchedJobsCount: data.matchedJobsCount,
                  specialty: data.specialty,
                  lastActivity: data.lastActivity,
                  notes: data.notes,
                };
              })
            );
            markReady('recruiters');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/recruiters`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/emails`), where('ownerId', '==', uid)),
          (snap) => {
            setEmails(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  recruiterId: data.recruiterId,
                  recruiterName: data.recruiterName,
                  recruiterEmail: data.recruiterEmail,
                  company: data.company,
                  jobId: data.jobId,
                  jobTitle: data.jobTitle,
                  subject: data.subject,
                  body: data.body,
                  templateName: data.templateName,
                  attachmentName: data.attachmentName,
                  status: data.status,
                  timestampLabel: data.timestampLabel,
                  opened: data.opened,
                  replied: data.replied,
                  bounceReason: data.bounceReason,
                  rejectionReason: data.rejectionReason,
                };
              })
            );
            markReady('emails');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/emails`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/templates`), where('ownerId', '==', uid)),
          (snap) => {
            setTemplates(
              snap.docs.map((d) => {
                const data = d.data();
                return {
                  id: d.id,
                  name: data.name,
                  category: data.category,
                  subject: data.subject,
                  body: data.body,
                };
              })
            );
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/templates`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/activities`), where('ownerId', '==', uid)),
          (snap) => {
            const sortedActivities = snap.docs
              .map((d) => ({ id: d.id, data: d.data() }))
              .sort((a, b) => (Number(b.data.sortOrder) || 0) - (Number(a.data.sortOrder) || 0))
              .map(({ id, data }) => ({
                id,
                title: data.title,
                description: data.description,
                category: data.category,
                worker: data.worker,
                timeAgo: data.timeAgo,
                timestamp: data.timestamp,
                itemsProcessed: data.itemsProcessed,
                status: data.status,
              }));
            setActivities(sortedActivities);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/activities`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, `users/${uid}/notifications`), where('ownerId', '==', uid)),
          (snap) => {
            const sortedNotifications = snap.docs
              .map((d) => ({ id: d.id, data: d.data() }))
              .sort((a, b) => (Number(b.data.sortOrder) || 0) - (Number(a.data.sortOrder) || 0))
              .map(({ id, data }) => ({
                id,
                message: data.message,
                timeAgo: data.timeAgo,
                read: data.read,
                targetRoute: data.targetRoute,
              }));
            setNotifications(sortedNotifications);
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.LIST, `users/${uid}/notifications`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, `users/${uid}/settings`, 'preferences'),
          (docSnap) => {
            if (docSnap.exists()) {
              const d = docSnap.data();
              setSettings({
                autoScanIntervalMinutes: d.autoScanIntervalMinutes,
                autoScanEnabled: d.autoScanEnabled,
                dailyEmailLimit: d.dailyEmailLimit,
                autoExtractRecruiters: d.autoExtractRecruiters,
                requireManualApproval: d.requireManualApproval,
                workingHoursStart: d.workingHoursStart,
                workingHoursEnd: d.workingHoursEnd,
                senderName: d.senderName,
                senderEmail: d.senderEmail,
                senderSignature: d.senderSignature,
                excludedKeywords: d.excludedKeywords || [],
                targetEngagements: d.targetEngagements || [],
                notifyOnHighMatch: d.notifyOnHighMatch,
                notifyOnBounce: d.notifyOnBounce,
                notifyOnReply: d.notifyOnReply,
              });
            }
            markReady('settings');
          },
          (error) => {
            try {
              handleFirestoreError(error, OperationType.GET, `users/${uid}/settings/preferences`);
            } catch (formatted) {
              setAsyncError(formatted instanceof Error ? formatted : new Error(String(formatted)));
            }
          }
        )
      );
    }

    bootstrapWorkspace();

    return () => {
      cancelled = true;
      unsubs.forEach((unsub) => unsub());
      debounceTimers.current.forEach((t) => window.clearTimeout(t));
      debounceTimers.current.clear();
    };
  }, [user, seedWorkspaceForUser]);

  useEffect(() => {
    if (!settings.autoScanEnabled) return;
    const timer = window.setInterval(() => {
      setNextScanMinutes((prev) => (prev <= 1 ? settings.autoScanIntervalMinutes : prev - 1));
    }, 60000);
    return () => window.clearInterval(timer);
  }, [settings.autoScanEnabled, settings.autoScanIntervalMinutes]);

  const metrics = useMemo<PipelineMetrics>(() => {
    const totalPostsFound = jobs.length;
    const newMatchesCount = jobs.filter((j) => j.status === 'New Match').length;
    const relevantJobsCount = jobs.filter((j) => isJobRelevant(j, settings)).length;
    const relevantMatchPct =
      totalPostsFound > 0
        ? `${((relevantJobsCount / totalPostsFound) * 100).toFixed(1)}% match`
        : '0.0% match';

    const recruitersExtracted = recruiters.length;
    const verifiedRecruitersCount = recruiters.filter(
      (r) => r.verification === 'Verified'
    ).length;
    const recruitersVerifiedPct =
      recruitersExtracted > 0
        ? `${Math.round((verifiedRecruitersCount / recruitersExtracted) * 100)}% verified`
        : '0% verified';

    const emailsSent = emails.filter((e) => e.status === 'Sent').length;
    const bouncedEmailsCount = emails.filter((e) => e.status === 'Bounced').length;
    const attemptedEmails = emailsSent + bouncedEmailsCount;
    const deliveryRatePct =
      attemptedEmails > 0
        ? `${((emailsSent / attemptedEmails) * 100).toFixed(1)}% demo delivery rate`
        : 'No emails dispatched yet';

    return {
      totalPostsFound,
      totalPostsDelta: `${newMatchesCount} new`,
      relevantJobs: relevantJobsCount,
      relevantMatchPct,
      recruitersExtracted,
      recruitersVerifiedPct,
      emailsSent,
      deliveryRatePct,
      lastSyncedAgo,
    };
  }, [jobs, recruiters, emails, settings, lastSyncedAgo]);

  const pendingEmailCount = emails.filter((e) => e.status === 'Pending').length;
  const unreadNotificationCount = notifications.filter((n) => !n.read).length;

  const syncMetrics = () => {
    if (!user) return;
    const uid = user.uid;
    const nowTime = new Date().toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const actId = `act-${Date.now()}`;
    const batch = writeBatch(db);
    batch.update(doc(db, `users/${uid}/metrics`, 'summary'), {
      lastSyncedAgo: 'Synced just now',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `users/${uid}/activities`, actId), {
      ownerId: uid,
      title: 'Pipeline Metrics Sync',
      description: 'Synchronized LinkedIn & Gmail worker telemetry',
      category: 'System',
      worker: 'Sync-Controller',
      timeAgo: 'Just now',
      timestamp: `2026-12-03 ${nowTime}`,
      itemsProcessed: `${monitors.filter((m) => m.active).length} monitors`,
      status: 'Success',
      sortOrder: Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/metrics/summary`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const runInstantScan = (customQuery?: string) => {
    const scanCheck = validateCustomScanQuery(customQuery);
    if (!scanCheck.valid) {
      throw new Error(scanCheck.error);
    }
    const queryLabel = customQuery?.trim() || 'Java Developer (C2C)';
    const now = Date.now();
    const newJobs: JobPost[] = [
      {
        id: `job-${now}-1`,
        title: `Senior ${queryLabel.split(' ')[0] || 'Java'} Backend Engineer (C2C)`,
        company: 'Crestline Cloud Partners',
        location: 'Austin, TX (Remote)',
        workMode: 'Remote',
        engagement: 'C2C',
        recruiterId: 'rec-1',
        recruiterName: 'Priya Nair',
        recruiterEmail: 'priya.nair@apexcloudsys.com',
        postedAgo: 'Just now',
        postedTimestamp: now,
        status: 'New Match',
        matchScore: 95,
        keywords: ['Java 17', 'Spring Boot', 'AWS', 'Kubernetes', 'C2C'],
        rateRange: '$82–$90/hr C2C',
        linkedinUrl: 'https://linkedin.com/jobs/view/41929901',
        postSnippet: `Immediate C2C opening discovered via "${queryLabel}" monitor. Looking for 9+ yrs Java + Spring Boot + AWS EKS. Email resumes directly.`,
      },
      {
        id: `job-${now}-2`,
        title: `Staff Microservices & Cloud Architect (W2)`,
        company: 'BlueRidge Financial Systems',
        location: 'Charlotte, NC (Hybrid)',
        workMode: 'Hybrid',
        engagement: 'W2',
        recruiterId: null,
        recruiterName: 'Pending Extraction',
        recruiterEmail: '',
        postedAgo: '3m ago',
        postedTimestamp: now - 180000,
        status: 'New Match',
        matchScore: 91,
        keywords: ['Java', 'Kubernetes', 'Microservices', 'W2'],
        rateRange: '$88–$96/hr W2',
        linkedinUrl: 'https://linkedin.com/jobs/view/41929902',
        postSnippet: `Direct client W2 role for a Staff Java Microservices Architect supporting core settlement APIs in Charlotte.`,
      },
    ];

    const discoveredTotal = newJobs.length;
    const matchedRelevant = newJobs.filter((job) => isJobRelevant(job, settings)).length;
    if (!user) return { discoveredTotal, matchedRelevant };

    const uid = user.uid;
    setNextScanMinutes(settings.autoScanIntervalMinutes);

    const batch = writeBatch(db);
    const lastDayIdx = Math.max(0, chartData.length - 1);
    const lastDay = chartData[lastDayIdx];
    if (lastDay) {
      batch.update(doc(db, `users/${uid}/chartDays`, `day-${lastDayIdx}`), {
        totalPosts: lastDay.totalPosts + discoveredTotal,
        relevantJobs: lastDay.relevantJobs + matchedRelevant,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, `users/${uid}/metrics`, 'summary'), {
      lastSyncedAgo: 'Synced just now',
      updatedAt: serverTimestamp(),
    });

    newJobs.forEach((job) => {
      const { id, ...rest } = job;
      batch.set(
        doc(db, `users/${uid}/jobs`, id),
        cleanUndefined({
          ...rest,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Demo LinkedIn Keyword Scan',
      description: `[DEMO] ${queryLabel} • ${discoveredTotal} sample posts (${matchedRelevant} relevant)`.slice(0, 400),
      category: 'LinkedIn Scan',
      worker: 'Demo-Scanner-01',
      timeAgo: 'Just now',
      timestamp: new Date(now).toISOString().replace('T', ' ').slice(0, 19),
      itemsProcessed: `${discoveredTotal} demo posts`,
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, `users/${uid}/notifications`, `notif-${now}`), {
      ownerId: uid,
      message: `Demo scan: ${matchedRelevant} sample posts matched for "${queryLabel}"`.slice(0, 300),
      timeAgo: 'Just now',
      read: false,
      targetRoute: 'job-search',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/jobs`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });

    return { discoveredTotal, matchedRelevant };
  };

  const toggleMonitor = (monitorId: string) => {
    if (!user) return;
    const mon = monitors.find((m) => m.id === monitorId);
    if (!mon) return;
    updateDoc(doc(db, `users/${user.uid}/monitors`, monitorId), {
      active: !mon.active,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/monitors/${monitorId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const updateMonitor = async (monitorId: string, nextQuery: string): Promise<void> => {
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid) {
      throw new Error('Authentication required to update a keyword monitor.');
    }
    const trimmed = nextQuery.trim();
    const check = validateMonitorQuery(trimmed);
    if (!check.valid) {
      throw new Error(check.error);
    }
    const uid = user.uid;
    try {
      await updateDoc(doc(db, `users/${uid}/monitors`, monitorId), {
        query: trimmed,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/monitors/${monitorId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  };

  const deleteMonitor = async (monitorId: string): Promise<void> => {
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid) {
      throw new Error('Authentication required to delete a keyword monitor.');
    }
    const uid = user.uid;
    try {
      await deleteDoc(doc(db, `users/${uid}/monitors`, monitorId));
      setMonitors((prev) => prev.filter((m) => m.id !== monitorId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/monitors/${monitorId}`);
    }
  };

  const addMonitor = (queryStr: string, region: string, engagement: KeywordMonitor['engagement']) => {
    const trimmedQuery = queryStr.trim();
    const trimmedRegion = region.trim();
    const check = validateMonitorInput({
      query: trimmedQuery,
      region: trimmedRegion,
      engagement,
    });
    if (!check.valid) {
      throw new Error(check.error);
    }
    if (!user) return;
    const uid = user.uid;
    const now = Date.now();
    const monId = `mon-${now}`;
    const batch = writeBatch(db);
    batch.set(doc(db, `users/${uid}/monitors`, monId), {
      ownerId: uid,
      query: trimmedQuery,
      region: trimmedRegion,
      engagement,
      active: true,
      postsMatched24h: 0,
      lastScanAgo: 'Just added',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Monitor Created',
      description: `Added "${trimmedQuery}" (${trimmedRegion})`,
      category: 'System',
      worker: 'Monitor-Config',
      timeAgo: 'Just now',
      timestamp: '2026-12-03 09:13:05',
      itemsProcessed: '1 monitor',
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/monitors/${monId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const importJobsFromCsv = async (
    preview: CsvImportPreview,
    fileName: string
  ): Promise<CsvImportCommitResult> => {
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid || !auth.currentUser.emailVerified) {
      throw new Error('Verified authentication is required to import job posts.');
    }
    if (!preview.headerValid) {
      throw new Error(preview.headerErrors[0] || 'CSV headers are invalid.');
    }

    const uid = user.uid;
    const now = Date.now();
    const existingUrlSet = new Set<string>();
    for (const existing of jobs) {
      if (!existing.linkedinUrl) continue;
      try {
        existingUrlSet.add(normalizePostUrl(existing.linkedinUrl));
      } catch {
        existingUrlSet.add(existing.linkedinUrl.trim().toLowerCase());
      }
    }

    const toImport = [];
    let runtimeDuplicates = 0;

    for (const row of preview.validRows) {
      if (existingUrlSet.has(row.normalizedUrl)) {
        runtimeDuplicates += 1;
        continue;
      }
      const check = validateImportedJobPost({
        title: row.title,
        company: row.company,
        location: row.location,
        workMode: row.workMode,
        engagement: row.engagement,
        recruiterName: row.recruiterName,
        recruiterEmail: row.recruiterEmail,
        postedAgo: row.postedAgo,
        postedTimestamp: row.postedTimestamp,
        matchScore: row.matchScore,
        keywords: row.keywords,
        rateRange: row.rateRange,
        linkedinUrl: row.postUrl,
        postSnippet: row.postText,
      });
      if (!check.valid) {
        throw new Error(`Row ${row.rowNumber} failed validation: ${check.error}`);
      }
      existingUrlSet.add(row.normalizedUrl);
      toImport.push(row);
    }

    if (toImport.length === 0) {
      return {
        importedCount: 0,
        importedRelevantCount: 0,
        skippedDuplicateCount: preview.duplicateRows.length + runtimeDuplicates,
        skippedFilteredCount: preview.filteredOutRows.length,
        skippedInvalidCount: preview.invalidRows.length,
      };
    }

    const importedRelevantCount = toImport.filter((row) =>
      isJobRelevant(
        {
          id: 'csv-check',
          title: row.title,
          company: row.company,
          location: row.location,
          workMode: row.workMode,
          engagement: row.engagement,
          recruiterId: null,
          recruiterName: row.recruiterName,
          recruiterEmail: row.recruiterEmail,
          postedAgo: row.postedAgo,
          postedTimestamp: row.postedTimestamp,
          status: 'New Match',
          matchScore: row.matchScore,
          keywords: row.keywords,
          rateRange: row.rateRange,
          linkedinUrl: row.postUrl,
          postSnippet: row.postText,
        },
        settings
      )
    ).length;

    const BATCH_LIMIT = 400;
    const chunks: Array<typeof toImport> = [];
    for (let i = 0; i < toImport.length; i += BATCH_LIMIT) {
      chunks.push(toImport.slice(i, i + BATCH_LIMIT));
    }

    try {
      for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx += 1) {
        const chunk = chunks[chunkIdx];
        const isFinalChunk = chunkIdx === chunks.length - 1;
        const batch = writeBatch(db);

        chunk.forEach((row, itemIdx) => {
          const globalIdx = chunkIdx * BATCH_LIMIT + itemIdx;
          const jobId = `csv-${now}-${globalIdx}`;
          batch.set(
            doc(db, `users/${uid}/jobs`, jobId),
            cleanUndefined({
              ownerId: uid,
              title: row.title,
              company: row.company,
              location: row.location,
              workMode: row.workMode,
              engagement: row.engagement,
              recruiterId: null,
              recruiterName: row.recruiterName,
              recruiterEmail: row.recruiterEmail,
              postedAgo: row.postedAgo,
              postedTimestamp: row.postedTimestamp,
              status: 'New Match',
              matchScore: row.matchScore,
              keywords: row.keywords,
              rateRange: row.rateRange,
              linkedinUrl: row.postUrl,
              postSnippet: row.postText,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        });

        if (isFinalChunk) {
          const lastDayIdx = Math.max(0, chartData.length - 1);
          const lastDay = chartData[lastDayIdx];
          if (lastDay) {
            batch.update(doc(db, `users/${uid}/chartDays`, `day-${lastDayIdx}`), {
              totalPosts: lastDay.totalPosts + toImport.length,
              relevantJobs: lastDay.relevantJobs + importedRelevantCount,
              updatedAt: serverTimestamp(),
            });
          }

          batch.update(doc(db, `users/${uid}/metrics`, 'summary'), {
            lastSyncedAgo: 'Imported just now',
            updatedAt: serverTimestamp(),
          });

          const totalDupes = preview.duplicateRows.length + runtimeDuplicates;
          const rawDesc = `Imported ${toImport.length} job post(s) from ${fileName} (${importedRelevantCount} relevant, ${totalDupes} duplicates skipped)`.slice(
            0,
            400
          );
          batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
            ownerId: uid,
            title: 'CSV Job Posts Imported',
            description: rawDesc,
            category: 'System',
            worker: 'CSV-Importer',
            timeAgo: 'Just now',
            timestamp: new Date(now).toISOString().replace('T', ' ').slice(0, 19),
            itemsProcessed: `${toImport.length} imported`.slice(0, 60),
            status: 'Success',
            sortOrder: now,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const rawNotif = `Imported ${toImport.length} real job post(s) from CSV (${importedRelevantCount} relevant).`.slice(
            0,
            300
          );
          batch.set(doc(db, `users/${uid}/notifications`, `notif-${now}`), {
            ownerId: uid,
            message: rawNotif,
            timeAgo: 'Just now',
            read: false,
            targetRoute: 'job-search',
            sortOrder: now,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/jobs`);
    }

    return {
      importedCount: toImport.length,
      importedRelevantCount,
      skippedDuplicateCount: preview.duplicateRows.length + runtimeDuplicates,
      skippedFilteredCount: preview.filteredOutRows.length,
      skippedInvalidCount: preview.invalidRows.length,
    };
  };

  const extractRecruiterFromJob = (jobId: string): { ok: boolean; error?: string } => {
    if (!user) return { ok: false, error: 'Authentication required.' };
    const uid = user.uid;
    const targetJob = jobs.find((j) => j.id === jobId);
    if (!targetJob) return { ok: false, error: 'Job post not found.' };

    const isImported = isJobPostImported(targetJob);
    const csvRecruiterName = targetJob.recruiterName.trim();
    const csvRecruiterEmail = targetJob.recruiterEmail.trim();

    if (isImported && (!csvRecruiterEmail || !csvRecruiterName)) {
      return {
        ok: false,
        error:
          'This imported job post does not include both recruiter name and email. JobHunter will not invent missing recruiter contact details — add the recruiter manually in Recruiter Database if you have them.',
      };
    }

    const now = Date.now();
    const generatedEmail = isImported
      ? csvRecruiterEmail
      : csvRecruiterEmail ||
        `talent@${targetJob.company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`;
    const generatedName = isImported
      ? csvRecruiterName
      : csvRecruiterName && csvRecruiterName !== 'Pending Extraction'
        ? csvRecruiterName
        : 'Jordan Patel';

    const existingRecruiterByEmail = recruitersRef.current.find(
      (r) => r.email.trim().toLowerCase() === generatedEmail.toLowerCase()
    );

    const batch = writeBatch(db);
    let recruiterId = targetJob.recruiterId || existingRecruiterByEmail?.id || null;

    if (!recruiterId) {
      recruiterId = `rec-${now}`;
      batch.set(doc(db, `users/${uid}/recruiters`, recruiterId), {
        ownerId: uid,
        name: generatedName.slice(0, VALIDATION_LIMITS.RECRUITER_NAME_MAX),
        title: 'Technical Recruiter',
        company: targetJob.company.slice(0, VALIDATION_LIMITS.RECRUITER_COMPANY_MAX),
        email: generatedEmail.slice(0, VALIDATION_LIMITS.RECRUITER_EMAIL_MAX),
        linkedinUrl: isImported ? '' : 'https://linkedin.com/in/jordan-patel-recruiting',
        location: targetJob.location.split(' (')[0].slice(0, VALIDATION_LIMITS.RECRUITER_LOCATION_MAX),
        verification: isImported ? 'Pending' : 'Verified',
        outreachStatus: 'Queued',
        matchedJobsCount: 1,
        specialty: targetJob.keywords.slice(0, 2).join(' / ').slice(0, VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX),
        lastActivity: 'Just now',
        notes: isImported
          ? `Imported from CSV job post "${targetJob.title}".`.slice(0, VALIDATION_LIMITS.RECRUITER_NOTES_MAX)
          : `Auto-extracted from "${targetJob.title}".`.slice(0, VALIDATION_LIMITS.RECRUITER_NOTES_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const draftExists = emails.some((e) => e.jobId === targetJob.id && e.status === 'Pending');
    if (!draftExists) {
      const rawSubject = `Candidate Submission: ${targetJob.title} — ${targetJob.company}`;
      const safeSubject =
        rawSubject.length <= VALIDATION_LIMITS.EMAIL_SUBJECT_MAX
          ? rawSubject
          : `Candidate Submission: ${targetJob.title}`.slice(0, VALIDATION_LIMITS.EMAIL_SUBJECT_MAX);
      batch.set(doc(db, `users/${uid}/emails`, `mail-${now}`), {
        ownerId: uid,
        recruiterId,
        recruiterName: generatedName.slice(0, VALIDATION_LIMITS.EMAIL_TEMPLATE_NAME_MAX),
        recruiterEmail: generatedEmail.slice(0, VALIDATION_LIMITS.EMAIL_RECIPIENT_MAX),
        company: targetJob.company.slice(0, VALIDATION_LIMITS.RECRUITER_COMPANY_MAX),
        jobId: targetJob.id,
        jobTitle: targetJob.title.slice(0, VALIDATION_LIMITS.JOB_TITLE_MAX),
        subject: safeSubject,
        body: `Hi ${generatedName},\n\nFollowing up on your post for ${targetJob.title} at ${targetJob.company}. We have an immediately available consultant matching ${targetJob.keywords.slice(0, 3).join(', ')}.\n\nAttached is their updated profile and rate confirmation.\n\nBest regards,\n${settings.senderName}`,
        templateName: 'Java C2C Consultant Pitch',
        attachmentName: 'Consultant_Profile_Java_2026.pdf',
        status: 'Pending',
        timestampLabel: 'Queued just now',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, `users/${uid}/jobs`, jobId), {
      recruiterId,
      recruiterName: generatedName.slice(0, VALIDATION_LIMITS.JOB_RECRUITER_NAME_MAX),
      recruiterEmail: generatedEmail.slice(0, VALIDATION_LIMITS.JOB_RECRUITER_EMAIL_MAX),
      status: 'Pending Email',
      updatedAt: serverTimestamp(),
    });

    const actDesc = `${generatedName} (${targetJob.company}) enriched & queued`.slice(0, 400);
    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: isImported ? 'Outreach Draft Queued (CSV)' : 'Recruiter Extraction',
      description: actDesc,
      category: 'Extraction',
      worker: isImported ? 'CSV-Outreach' : 'Enricher-01',
      timeAgo: 'Just now',
      timestamp: new Date(now).toISOString().replace('T', ' ').slice(0, 19),
      itemsProcessed: '1 contact',
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/jobs/${jobId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
    return { ok: true };
  };

  const addRecruiter = (recruiter: Omit<Recruiter, 'id' | 'lastActivity' | 'matchedJobsCount'>) => {
    const check = validateRecruiterFields(recruiter);
    if (!check.valid) {
      throw new Error(check.error);
    }
    if (!user) return;
    const uid = user.uid;
    const now = Date.now();
    const recId = `rec-${now}`;
    const trimmedPhone = recruiter.phone?.trim();
    const batch = writeBatch(db);
    batch.set(
      doc(db, `users/${uid}/recruiters`, recId),
      cleanUndefined({
        name: recruiter.name.trim(),
        title: recruiter.title.trim(),
        company: recruiter.company.trim(),
        email: recruiter.email.trim(),
        linkedinUrl: recruiter.linkedinUrl.trim(),
        phone: trimmedPhone || undefined,
        location: recruiter.location.trim(),
        verification: recruiter.verification,
        outreachStatus: recruiter.outreachStatus,
        specialty: recruiter.specialty.trim(),
        notes: recruiter.notes.trim(),
        ownerId: uid,
        matchedJobsCount: 0,
        lastActivity: 'Just added',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Recruiter Added',
      description: `${recruiter.name.trim()} (${recruiter.company.trim()})`,
      category: 'Extraction',
      worker: 'Manual-Entry',
      timeAgo: 'Just now',
      timestamp: '2026-12-03 09:13:05',
      itemsProcessed: '1 contact',
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/recruiters/${recId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const queueEmailForRecruiter = (recruiterId: string, customJobTitle?: string) => {
    if (!user) return;
    const uid = user.uid;
    const rec = recruiters.find((r) => r.id === recruiterId);
    if (!rec) return;

    const now = Date.now();
    const rawJobTitle = customJobTitle || `${rec.specialty} Consultant Opportunity`;
    const jobTitle =
      rawJobTitle.length <= 200 ? rawJobTitle : `${rec.specialty} Role`.slice(0, 200);
    const rawSubject = `Senior Consultant Available — ${jobTitle} (${rec.company})`;
    const subject =
      rawSubject.length <= VALIDATION_LIMITS.EMAIL_SUBJECT_MAX
        ? rawSubject
        : `Senior Consultant Available — ${jobTitle}`.slice(0, VALIDATION_LIMITS.EMAIL_SUBJECT_MAX);
    const batch = writeBatch(db);
    batch.set(doc(db, `users/${uid}/emails`, `mail-${now}`), {
      ownerId: uid,
      recruiterId: rec.id,
      recruiterName: rec.name,
      recruiterEmail: rec.email,
      company: rec.company,
      jobTitle,
      subject,
      body: `Hi ${rec.name},\n\nHope you are having a great week. Sharing an updated profile from our active bench aligned with your ${rec.specialty} hiring at ${rec.company}.\n\nPlease let me know if you'd like to coordinate a quick call.\n\nBest regards,\n${settings.senderName}`,
      templateName: 'Java C2C Consultant Pitch',
      attachmentName: 'Consultant_Profile_Java_2026.pdf',
      status: 'Pending',
      timestampLabel: 'Queued just now',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, `users/${uid}/recruiters`, recruiterId), {
      outreachStatus: 'Queued',
      lastActivity: 'Just now',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Outreach Draft Created',
      description: `Queued draft to ${rec.email}`,
      category: 'Outreach',
      worker: 'Mailer-Queue',
      timeAgo: 'Just now',
      timestamp: '2026-12-03 09:13:05',
      itemsProcessed: '1 draft',
      status: 'Pending',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/emails`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const verifyRecruiter = (recruiterId: string) => {
    if (!user) return;
    updateDoc(doc(db, `users/${user.uid}/recruiters`, recruiterId), {
      verification: 'Verified',
      lastActivity: 'Verified just now',
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/recruiters/${recruiterId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const removeRecruiter = async (recruiterId: string): Promise<void> => {
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid) {
      throw new Error('Authentication required to delete a recruiter.');
    }
    const uid = user.uid;
    const timerKey = `recruiter-${recruiterId}`;
    const pendingTimer = debounceTimers.current.get(timerKey);
    if (pendingTimer !== undefined) {
      window.clearTimeout(pendingTimer);
      debounceTimers.current.delete(timerKey);
    }

    try {
      await deleteDoc(doc(db, `users/${uid}/recruiters`, recruiterId));
      setRecruiters((prev) => prev.filter((r) => r.id !== recruiterId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/recruiters/${recruiterId}`);
    }
  };

  const updateRecruiter = (
    recruiterId: string,
    patch: Partial<Recruiter>
  ): { ok: boolean; error?: string } => {
    const check = validateRecruiterPatch(patch);
    setRecruiters((prev) => {
      const next = prev.map((r) =>
        r.id === recruiterId ? { ...r, ...patch, lastActivity: 'Updated just now' } : r
      );
      recruitersRef.current = next;
      return next;
    });
    if (!check.valid) {
      cancelDebouncedUpdate(`recruiter-${recruiterId}`);
      return { ok: false, error: check.error };
    }
    if (!user) return { ok: true };
    const uid = user.uid;
    scheduleDebouncedUpdate(`recruiter-${recruiterId}`, async () => {
      const latest = recruitersRef.current.find((r) => r.id === recruiterId);
      if (!latest) return;
      const fullCheck = validateRecruiterFields(latest);
      if (!fullCheck.valid) return;
      try {
        await updateDoc(
          doc(db, `users/${uid}/recruiters`, recruiterId),
          cleanUndefined({
            specialty: latest.specialty,
            notes: latest.notes,
            lastActivity: 'Updated just now',
            updatedAt: serverTimestamp(),
          })
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/recruiters/${recruiterId}`);
      }
    });
    return { ok: true };
  };

  const saveRecruiterDetails = async (
    recruiterId: string,
    updates: {
      name: string;
      email: string;
      company: string;
      title: string;
      location: string;
      linkedinUrl: string;
      phone?: string;
      specialty: string;
      notes: string;
      outreachStatus: Recruiter['outreachStatus'];
    }
  ): Promise<void> => {
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid) {
      throw new Error('Authentication required to update a recruiter profile.');
    }
    const existing = recruitersRef.current.find((r) => r.id === recruiterId);
    const check = validateRecruiterFields({
      ...updates,
      verification: existing?.verification,
    });
    if (!check.valid) {
      throw new Error(check.error);
    }

    const uid = user.uid;
    cancelDebouncedUpdate(`recruiter-${recruiterId}`);

    const trimmedPhone = updates.phone?.trim();
    const payload: Record<string, unknown> = {
      name: updates.name.trim(),
      email: updates.email.trim(),
      company: updates.company.trim(),
      title: updates.title.trim(),
      location: updates.location.trim(),
      linkedinUrl: updates.linkedinUrl.trim(),
      specialty: updates.specialty.trim(),
      notes: updates.notes.trim(),
      outreachStatus: updates.outreachStatus,
      lastActivity: 'Updated just now',
    };

    if (updates.phone !== undefined) {
      if (trimmedPhone) {
        payload.phone = trimmedPhone;
      } else if (existing?.phone !== undefined) {
        payload.phone = '';
      }
    }

    try {
      await updateDoc(doc(db, `users/${uid}/recruiters`, recruiterId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
      setRecruiters((prev) =>
        prev.map((r) =>
          r.id === recruiterId
            ? {
                ...r,
                name: updates.name.trim(),
                email: updates.email.trim(),
                company: updates.company.trim(),
                title: updates.title.trim(),
                location: updates.location.trim(),
                linkedinUrl: updates.linkedinUrl.trim(),
                phone:
                  updates.phone !== undefined
                    ? trimmedPhone || (existing?.phone !== undefined ? '' : undefined)
                    : r.phone,
                specialty: updates.specialty.trim(),
                notes: updates.notes.trim(),
                outreachStatus: updates.outreachStatus,
                lastActivity: 'Updated just now',
              }
            : r
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/recruiters/${recruiterId}`);
    }
  };

  const deduplicateRecruiters = () => {
    if (!user) return 0;
    const uid = user.uid;
    const seen = new Set<string>();
    const dupIds: string[] = [];
    for (const r of recruiters) {
      const key = r.email.trim().toLowerCase();
      if (seen.has(key)) {
        dupIds.push(r.id);
      } else {
        seen.add(key);
      }
    }
    const now = Date.now();
    const batch = writeBatch(db);
    dupIds.forEach((id) => batch.delete(doc(db, `users/${uid}/recruiters`, id)));
    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Duplicate Profile Sweep',
      description:
        dupIds.length > 0
          ? `Merged ${dupIds.length} duplicate recruiter record(s)`
          : `Verified ${seen.size} recruiter contacts — zero duplicates found`,
      category: 'System',
      worker: 'Dedupe-Worker',
      timeAgo: 'Just now',
      timestamp: '2026-12-03 09:20:00',
      itemsProcessed: `${recruiters.length} checked`,
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/recruiters`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
    return dupIds.length;
  };

  const updateEmailDraft = (
    emailId: string,
    patch: Partial<EmailMessage>
  ): { ok: boolean; error?: string } => {
    const target = emailsRef.current.find((e) => e.id === emailId);
    if (!target || target.status === 'Sent' || sendingEmailIdsRef.current.has(emailId)) {
      cancelDebouncedUpdate(`email-${emailId}`);
      return { ok: false, error: 'Sent emails cannot be modified.' };
    }

    const nextDraft = { ...target, ...patch };
    setEmails((prev) => {
      const next = prev.map((e) => (e.id === emailId ? { ...e, ...patch } : e));
      emailsRef.current = next;
      return next;
    });

    const patchCheck = validateEmailDraftPatch(patch);
    if (!patchCheck.valid) {
      cancelDebouncedUpdate(`email-${emailId}`);
      return { ok: false, error: patchCheck.error };
    }
    const fullCheck = validateEmailDraftFields({
      recruiterEmail: nextDraft.recruiterEmail,
      subject: nextDraft.subject,
      body: nextDraft.body,
      templateName: nextDraft.templateName,
    });
    if (!fullCheck.valid) {
      cancelDebouncedUpdate(`email-${emailId}`);
      return { ok: false, error: fullCheck.error };
    }

    if (!user) return { ok: true };
    const uid = user.uid;
    scheduleDebouncedUpdate(`email-${emailId}`, async () => {
      const latest = emailsRef.current.find((e) => e.id === emailId);
      if (!latest || latest.status === 'Sent' || sendingEmailIdsRef.current.has(emailId)) {
        return;
      }
      const latestCheck = validateEmailDraftFields({
        recruiterEmail: latest.recruiterEmail,
        subject: latest.subject,
        body: latest.body,
        templateName: latest.templateName,
      });
      if (!latestCheck.valid) return;
      try {
        await updateDoc(doc(db, `users/${uid}/emails`, emailId), {
          recruiterEmail: latest.recruiterEmail.trim(),
          subject: latest.subject,
          body: latest.body,
          templateName: latest.templateName,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/emails/${emailId}`);
      }
    });
    return { ok: true };
  };

  const approveAndSendEmail = (emailId: string): { ok: boolean; error?: string } => {
    if (!user) return { ok: false, error: 'Authentication required.' };
    const uid = user.uid;
    const target = emailsRef.current.find((e) => e.id === emailId);
    if (!target) return { ok: false, error: 'Email draft not found.' };
    if (target.status === 'Sent' || sendingEmailIdsRef.current.has(emailId)) {
      cancelDebouncedUpdate(`email-${emailId}`);
      return { ok: false, error: 'This email has already been sent.' };
    }

    const check = validateEmailDraftFields({
      recruiterEmail: target.recruiterEmail,
      subject: target.subject,
      body: target.body,
      templateName: target.templateName,
    });
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    cancelDebouncedUpdate(`email-${emailId}`);
    sendingEmailIdsRef.current.add(emailId);
    setEmails((prev) => {
      const next = prev.map((e) =>
        e.id === emailId
          ? {
              ...e,
              status: 'Sent' as const,
              timestampLabel: 'Sent just now',
              bounceReason: undefined,
              rejectionReason: undefined,
            }
          : e
      );
      emailsRef.current = next;
      return next;
    });

    const now = Date.now();
    const batch = writeBatch(db);
    batch.update(doc(db, `users/${uid}/emails`, emailId), {
      recruiterEmail: target.recruiterEmail.trim(),
      subject: target.subject,
      body: target.body,
      templateName: target.templateName,
      status: 'Sent',
      timestampLabel: 'Sent just now',
      bounceReason: null,
      rejectionReason: null,
      updatedAt: serverTimestamp(),
    });
    if (target.jobId && jobs.some((j) => j.id === target.jobId)) {
      batch.update(doc(db, `users/${uid}/jobs`, target.jobId), {
        status: 'Email Sent',
        updatedAt: serverTimestamp(),
      });
    }
    if (target.recruiterId && recruiters.some((r) => r.id === target.recruiterId)) {
      batch.update(doc(db, `users/${uid}/recruiters`, target.recruiterId), {
        outreachStatus: 'Contacted',
        verification: 'Verified',
        lastActivity: 'Sent just now',
        updatedAt: serverTimestamp(),
      });
    }
    const rawDesc = `Delivered to ${target.recruiterEmail.trim()} (${target.company})`;
    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Gmail Outreach Sent',
      description: rawDesc.length <= 400 ? rawDesc : `Delivered to ${target.recruiterEmail.trim()}`,
      category: 'Outreach',
      worker: 'Gmail-Relay',
      timeAgo: 'Just now',
      timestamp: '2026-12-03 09:13:05',
      itemsProcessed: '1 email',
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.commit().catch((err) => {
      sendingEmailIdsRef.current.delete(emailId);
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/emails/${emailId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
    return { ok: true };
  };

  const approveAllPendingEmails = (): { ok: boolean; error?: string } => {
    if (!user) return { ok: false, error: 'Authentication required.' };
    const uid = user.uid;
    const pendingList = emailsRef.current.filter(
      (e) => e.status === 'Pending' && !sendingEmailIdsRef.current.has(e.id)
    );
    if (pendingList.length === 0) return { ok: true };

    for (const mail of pendingList) {
      const check = validateEmailDraftFields({
        recruiterEmail: mail.recruiterEmail,
        subject: mail.subject,
        body: mail.body,
        templateName: mail.templateName,
      });
      if (!check.valid) {
        return {
          ok: false,
          error: `Draft for ${mail.recruiterName} (${mail.company}) is invalid: ${check.error}`,
        };
      }
    }

    const pendingIds = new Set(pendingList.map((m) => m.id));
    pendingList.forEach((mail) => {
      cancelDebouncedUpdate(`email-${mail.id}`);
      sendingEmailIdsRef.current.add(mail.id);
    });

    setEmails((prev) => {
      const next = prev.map((e) =>
        pendingIds.has(e.id)
          ? {
              ...e,
              status: 'Sent' as const,
              timestampLabel: 'Sent just now',
              bounceReason: undefined,
              rejectionReason: undefined,
            }
          : e
      );
      emailsRef.current = next;
      return next;
    });

    const now = Date.now();
    const batch = writeBatch(db);

    const jobIds = new Set<string>();
    const recIds = new Set<string>();

    pendingList.forEach((mail) => {
      batch.update(doc(db, `users/${uid}/emails`, mail.id), {
        recruiterEmail: mail.recruiterEmail.trim(),
        subject: mail.subject,
        body: mail.body,
        templateName: mail.templateName,
        status: 'Sent',
        timestampLabel: 'Sent just now',
        bounceReason: null,
        rejectionReason: null,
        updatedAt: serverTimestamp(),
      });
      if (mail.jobId && jobs.some((j) => j.id === mail.jobId)) jobIds.add(mail.jobId);
      if (mail.recruiterId && recruiters.some((r) => r.id === mail.recruiterId)) {
        recIds.add(mail.recruiterId);
      }
    });

    jobIds.forEach((jid) => {
      batch.update(doc(db, `users/${uid}/jobs`, jid), {
        status: 'Email Sent',
        updatedAt: serverTimestamp(),
      });
    });

    recIds.forEach((rid) => {
      batch.update(doc(db, `users/${uid}/recruiters`, rid), {
        outreachStatus: 'Contacted',
        lastActivity: 'Sent just now',
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Outreach Batch Approved',
      description: `${pendingList.length} outreach emails delivered via Gmail`,
      category: 'Outreach',
      worker: 'Gmail-Relay',
      timeAgo: 'Just now',
      timestamp: '2026-12-03 09:13:05',
      itemsProcessed: `${pendingList.length} emails`,
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.commit().catch((err) => {
      pendingList.forEach((mail) => sendingEmailIdsRef.current.delete(mail.id));
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/emails`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
    return { ok: true };
  };

  const rejectEmailDraft = (
    emailId: string,
    reason?: string
  ): { ok: boolean; error?: string } => {
    if (!user) return { ok: false, error: 'Authentication required.' };
    const uid = user.uid;
    const target = emailsRef.current.find((e) => e.id === emailId);
    if (!target || target.status === 'Sent' || sendingEmailIdsRef.current.has(emailId)) {
      return { ok: false, error: 'Sent emails cannot be rejected.' };
    }

    const reasonCheck = validateRejectionReason(reason);
    if (!reasonCheck.valid) {
      return { ok: false, error: reasonCheck.error };
    }

    cancelDebouncedUpdate(`email-${emailId}`);

    const now = Date.now();
    const batch = writeBatch(db);
    batch.update(doc(db, `users/${uid}/emails`, emailId), {
      status: 'Rejected',
      timestampLabel: 'Rejected just now',
      rejectionReason: reason?.trim() || 'Rejected during manual outreach review',
      updatedAt: serverTimestamp(),
    });
    const rawDesc = `Rejected draft to ${target.recruiterEmail} (${target.company})`;
    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Outreach Draft Rejected',
      description: rawDesc.length <= 400 ? rawDesc : `Rejected draft to ${target.recruiterEmail}`,
      category: 'Outreach',
      worker: 'Review-Queue',
      timeAgo: 'Just now',
      timestamp: '2026-12-03 09:20:00',
      itemsProcessed: '1 draft',
      status: 'Failed',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/emails/${emailId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
    return { ok: true };
  };

  const restoreEmailToPending = (emailId: string) => {
    if (!user) return;
    const target = emailsRef.current.find((e) => e.id === emailId);
    if (!target || target.status === 'Sent' || sendingEmailIdsRef.current.has(emailId)) return;
    cancelDebouncedUpdate(`email-${emailId}`);
    updateDoc(doc(db, `users/${user.uid}/emails`, emailId), {
      status: 'Pending',
      timestampLabel: 'Restored just now',
      rejectionReason: null,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/emails/${emailId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const discardEmailDraft = (emailId: string) => {
    if (!user) return;
    cancelDebouncedUpdate(`email-${emailId}`);
    sendingEmailIdsRef.current.delete(emailId);
    deleteDoc(doc(db, `users/${user.uid}/emails`, emailId)).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/emails/${emailId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const updateTemplate = (
    templateId: string,
    patch: Partial<EmailTemplate>
  ): { ok: boolean; error?: string } => {
    const existing = templatesRef.current.find((t) => t.id === templateId);
    if (!existing) return { ok: false, error: 'Template not found.' };

    const merged = { ...existing, ...patch };
    setTemplates((prev) => {
      const next = prev.map((t) => (t.id === templateId ? { ...t, ...patch } : t));
      templatesRef.current = next;
      return next;
    });

    const check = validateEmailTemplateInput(merged);
    if (!check.valid) {
      cancelDebouncedUpdate(`template-${templateId}`);
      return { ok: false, error: check.error };
    }

    if (!user) return { ok: true };
    const uid = user.uid;
    scheduleDebouncedUpdate(`template-${templateId}`, async () => {
      const latest = templatesRef.current.find((t) => t.id === templateId);
      if (!latest) return;
      const latestCheck = validateEmailTemplateInput(latest);
      if (!latestCheck.valid) return;
      try {
        await updateDoc(doc(db, `users/${uid}/templates`, templateId), {
          name: latest.name.trim(),
          category: latest.category.trim(),
          subject: latest.subject,
          body: latest.body,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/templates/${templateId}`);
      }
    });
    return { ok: true };
  };

  const createTemplate = (template: Omit<EmailTemplate, 'id'>) => {
    const check = validateEmailTemplateInput(template);
    if (!check.valid) {
      throw new Error(check.error);
    }
    const newTpl: EmailTemplate = {
      name: template.name.trim(),
      category: template.category.trim(),
      subject: template.subject,
      body: template.body,
      id: `tpl-${Date.now()}`,
    };
    if (!user) return newTpl;
    const uid = user.uid;
    setDoc(doc(db, `users/${uid}/templates`, newTpl.id), {
      ownerId: uid,
      name: newTpl.name,
      category: newTpl.category,
      subject: newTpl.subject,
      body: newTpl.body,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/templates/${newTpl.id}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
    return newTpl;
  };

  const markNotificationRead = (notifId: string) => {
    if (!user) return;
    updateDoc(doc(db, `users/${user.uid}/notifications`, notifId), {
      read: true,
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/notifications/${notifId}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const markAllNotificationsRead = () => {
    if (!user) return;
    const uid = user.uid;
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, `users/${uid}/notifications`, n.id), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    });
    batch.commit().catch((err) => {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/notifications`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const updateSettings = (patch: Partial<AppSettings>): { ok: boolean; error?: string } => {
    const nextSettings = { ...settingsRef.current, ...patch };
    settingsRef.current = nextSettings;
    setSettings(nextSettings);

    const check = validateSettingsInput(nextSettings);
    if (!check.valid) {
      cancelDebouncedUpdate('settings-preferences');
      return { ok: false, error: check.error };
    }

    if (!user) return { ok: true };
    const uid = user.uid;
    scheduleDebouncedUpdate('settings-preferences', async () => {
      const latest = settingsRef.current;
      const latestCheck = validateSettingsInput(latest);
      if (!latestCheck.valid) return;
      try {
        await updateDoc(doc(db, `users/${uid}/settings`, 'preferences'), {
          autoScanIntervalMinutes: latest.autoScanIntervalMinutes,
          autoScanEnabled: latest.autoScanEnabled,
          dailyEmailLimit: latest.dailyEmailLimit,
          autoExtractRecruiters: latest.autoExtractRecruiters,
          requireManualApproval: latest.requireManualApproval,
          workingHoursStart: latest.workingHoursStart,
          workingHoursEnd: latest.workingHoursEnd,
          senderName: latest.senderName.trim(),
          senderEmail: latest.senderEmail.trim(),
          senderSignature: latest.senderSignature,
          excludedKeywords: latest.excludedKeywords.map((kw) => kw.trim()),
          targetEngagements: latest.targetEngagements,
          notifyOnHighMatch: latest.notifyOnHighMatch,
          notifyOnBounce: latest.notifyOnBounce,
          notifyOnReply: latest.notifyOnReply,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/settings/preferences`);
      }
    }, 300);
    return { ok: true };
  };

  const resetDemoData = async () => {
    if (!user) return;
    const uid = user.uid;
    debounceTimers.current.forEach((t) => window.clearTimeout(t));
    debounceTimers.current.clear();
    const subcols = [
      'metrics',
      'settings',
      'monitors',
      'jobs',
      'recruiters',
      'emails',
      'templates',
      'activities',
      'notifications',
      'chartDays',
    ];
    try {
      await Promise.all(
        subcols.map(async (colName) => {
          const snap = await getDocs(
            query(collection(db, `users/${uid}/${colName}`), where('ownerId', '==', uid))
          );
          if (snap.empty) return;
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        })
      );
      await seedWorkspaceForUser(uid, user);
      setNextScanMinutes(INITIAL_SETTINGS.autoScanIntervalMinutes);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    }
  };

  const persistLinkedInDemoState = useCallback(
    (uid: string, connected: boolean, connectedAt: string | null) => {
      try {
        window.localStorage.setItem(
          `jobhunter_linkedin_demo_${uid}`,
          JSON.stringify({ connected, connectedAt })
        );
      } catch {
        // Ignore storage quota / private-mode restrictions
      }
    },
    []
  );

  const connectLinkedInDemo = () => {
    const connectedAt = new Date().toISOString();
    setLinkedinDemoConnected(true);
    setLinkedinDemoConnectedAt(connectedAt);
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid || !auth.currentUser.emailVerified) {
      return;
    }
    const uid = user.uid;
    persistLinkedInDemoState(uid, true, connectedAt);
    const now = Date.now();
    setDoc(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Demo Mode: LinkedIn Connected',
      description: 'Demo Mode: Enabled simulated LinkedIn connectivity (no credentials or live API used).',
      category: 'System',
      worker: 'Demo-Mode-Connector',
      timeAgo: 'Just now',
      timestamp: new Date(now).toISOString().replace('T', ' ').slice(0, 19),
      itemsProcessed: 'Demo Mode ON',
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/activities/act-${now}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const disconnectLinkedInDemo = () => {
    setLinkedinDemoConnected(false);
    setLinkedinDemoConnectedAt(null);
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid || !auth.currentUser.emailVerified) {
      return;
    }
    const uid = user.uid;
    persistLinkedInDemoState(uid, false, null);
    const now = Date.now();
    setDoc(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Demo Mode: LinkedIn Disconnected',
      description: 'Demo Mode: Disconnected simulated LinkedIn session.',
      category: 'System',
      worker: 'Demo-Mode-Connector',
      timeAgo: 'Just now',
      timestamp: new Date(now).toISOString().replace('T', ' ').slice(0, 19),
      itemsProcessed: 'Demo Mode OFF',
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/activities/act-${now}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const logLinkedInDemoSearchActivity = (params: {
    keyword: string;
    searchText: string;
    usOnly: boolean;
    last24HoursOnly: boolean;
    resultCount: number;
  }) => {
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid || !auth.currentUser.emailVerified) {
      return;
    }
    const uid = user.uid;
    const now = Date.now();
    const filterSummary = [
      params.keyword !== 'All' ? `keyword="${params.keyword}"` : 'all target keywords',
      params.searchText.trim() ? `text="${params.searchText.trim()}"` : '',
      params.usOnly ? 'US only' : 'all regions',
      params.last24HoursOnly ? 'last 24h' : 'any date',
    ]
      .filter(Boolean)
      .join(', ');

    setDoc(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Demo Mode: LinkedIn Job Search',
      description: `Demo Mode: Simulated LinkedIn search (${filterSummary}) returned ${params.resultCount} sample post(s).`.slice(
        0,
        400
      ),
      category: 'LinkedIn Scan',
      worker: 'Demo-Mode-Scanner',
      timeAgo: 'Just now',
      timestamp: new Date(now).toISOString().replace('T', ' ').slice(0, 19),
      itemsProcessed: `${params.resultCount} demo post(s)`.slice(0, 60),
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((err) => {
      try {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/activities/act-${now}`);
      } catch (e) {
        setAsyncError(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const addExtractedDemoRecruiter = async (
    post: LinkedInDemoPost
  ): Promise<{
    status: 'added' | 'duplicate' | 'missing-info';
    message: string;
    recruiterId?: string;
  }> => {
    if (!user || !auth.currentUser || auth.currentUser.uid !== user.uid || !auth.currentUser.emailVerified) {
      throw new Error('Verified authentication is required to save extracted recruiters.');
    }

    const extractedName = (post.recruiterName || '').trim();
    const extractedEmail = (post.recruiterEmail || '').trim();
    const extractedCompany = post.company.trim();
    const extractedPostUrl = post.postUrl.trim();

    if (!extractedName || !extractedEmail) {
      return {
        status: 'missing-info',
        message:
          'Recruiter name and email must both be explicitly present in the post. JobHunter will never invent missing contact details.',
      };
    }

    const normalizedEmail = extractedEmail.toLowerCase();
    const existingDuplicate = recruitersRef.current.find(
      (r) => r.email.trim().toLowerCase() === normalizedEmail
    );
    if (existingDuplicate) {
      return {
        status: 'duplicate',
        message: `${existingDuplicate.name} (${existingDuplicate.email}) is already in your Recruiter Database.`,
        recruiterId: existingDuplicate.id,
      };
    }

    const recruiterTitle = (post.recruiterTitle || 'Technical Recruiter')
      .trim()
      .slice(0, VALIDATION_LIMITS.RECRUITER_TITLE_MAX);
    const recruiterLinkedin = (post.recruiterProfileUrl || '').trim();
    const recruiterLocation = post.location
      .split(' (')[0]
      .trim()
      .slice(0, VALIDATION_LIMITS.RECRUITER_LOCATION_MAX);
    const specialty = (post.keywords.slice(0, 3).join(' / ') || post.engagement)
      .trim()
      .slice(0, VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX);
    const notes = `[Demo Mode] Extracted from sample LinkedIn post for ${post.title} (${extractedPostUrl})`.slice(
      0,
      VALIDATION_LIMITS.RECRUITER_NOTES_MAX
    );

    const validationCheck = validateRecruiterFields({
      name: extractedName,
      title: recruiterTitle,
      company: extractedCompany,
      email: extractedEmail,
      linkedinUrl: recruiterLinkedin,
      location: recruiterLocation,
      specialty,
      notes,
      verification: 'Pending',
      outreachStatus: 'Not Contacted',
    });

    if (!validationCheck.valid) {
      throw new Error(validationCheck.error);
    }

    const uid = user.uid;
    const now = Date.now();
    const recId = `rec-demo-${now}`;

    const newRecruiter: Recruiter = {
      id: recId,
      name: extractedName,
      title: recruiterTitle,
      company: extractedCompany,
      email: extractedEmail,
      linkedinUrl: recruiterLinkedin,
      location: recruiterLocation,
      verification: 'Pending',
      outreachStatus: 'Not Contacted',
      matchedJobsCount: 1,
      specialty,
      lastActivity: 'Demo extraction',
      notes,
    };

    // Update ref optimistically to prevent duplicate writes from rapid double-clicks
    recruitersRef.current = [...recruitersRef.current, newRecruiter];

    const batch = writeBatch(db);
    batch.set(doc(db, `users/${uid}/recruiters`, recId), {
      ownerId: uid,
      name: newRecruiter.name,
      title: newRecruiter.title,
      company: newRecruiter.company,
      email: newRecruiter.email,
      linkedinUrl: newRecruiter.linkedinUrl,
      location: newRecruiter.location,
      verification: newRecruiter.verification,
      outreachStatus: newRecruiter.outreachStatus,
      matchedJobsCount: newRecruiter.matchedJobsCount,
      specialty: newRecruiter.specialty,
      lastActivity: newRecruiter.lastActivity,
      notes: newRecruiter.notes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, `users/${uid}/activities`, `act-${now}`), {
      ownerId: uid,
      title: 'Demo Mode: Recruiter Extracted',
      description: `Demo Mode: Added ${extractedName} (${extractedEmail}, ${extractedCompany}) from demo post ${extractedPostUrl}`.slice(
        0,
        400
      ),
      category: 'Extraction',
      worker: 'Demo-Mode-Extractor',
      timeAgo: 'Just now',
      timestamp: new Date(now).toISOString().replace('T', ' ').slice(0, 19),
      itemsProcessed: '1 demo recruiter',
      status: 'Success',
      sortOrder: now,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setRecruiters((prev) =>
        prev.some((r) => r.id === recId) ? prev : [...prev, newRecruiter]
      );
      return {
        status: 'added',
        message: `Added ${extractedName} (${extractedEmail}) to Recruiter Database.`,
        recruiterId: recId,
      };
    } catch (err) {
      recruitersRef.current = recruitersRef.current.filter((r) => r.id !== recId);
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/recruiters/${recId}`);
      throw err;
    }
  };

  return {
    loadingWorkspace,
    metrics,
    chartData,
    monitors,
    jobs,
    recruiters,
    emails,
    templates,
    activities,
    notifications,
    settings,
    nextScanMinutes,
    pendingEmailCount,
    unreadNotificationCount,
    linkedinDemoConnected,
    linkedinDemoConnectedAt,
    connectLinkedInDemo,
    disconnectLinkedInDemo,
    logLinkedInDemoSearchActivity,
    addExtractedDemoRecruiter,
    syncMetrics,
    runInstantScan,
    toggleMonitor,
    updateMonitor,
    deleteMonitor,
    addMonitor,
    importJobsFromCsv,
    extractRecruiterFromJob,
    addRecruiter,
    queueEmailForRecruiter,
    verifyRecruiter,
    removeRecruiter,
    updateRecruiter,
    saveRecruiterDetails,
    deduplicateRecruiters,
    updateEmailDraft,
    approveAndSendEmail,
    approveAllPendingEmails,
    rejectEmailDraft,
    restoreEmailToPending,
    discardEmailDraft,
    updateTemplate,
    createTemplate,
    markNotificationRead,
    markAllNotificationsRead,
    updateSettings,
    resetDemoData,
  };
}

export type JobHunterStore = ReturnType<typeof useJobHunterStore>;

export const ROUTE_META: Record<NavRoute, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Overview of LinkedIn discovery, recruiter extraction, and email outreach',
  },
  'job-search': {
    title: 'Job Search',
    subtitle: 'Active LinkedIn keyword monitors, relevance scoring, and post inspection',
  },
  'recruiter-database': {
    title: 'Recruiter Database',
    subtitle: 'Verified staffing contacts, agency directories, and outreach status',
  },
  'email-automation': {
    title: 'Email Automation',
    subtitle: 'Pending outreach approval queue, Gmail delivery log, and templates',
  },
  'activity-log': {
    title: 'Activity Log',
    subtitle: 'Chronological audit trail of scans, extractions, and Gmail dispatches',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Automation cadence, daily outreach quotas, filters, and sender profile',
  },
};

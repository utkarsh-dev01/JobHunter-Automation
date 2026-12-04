import React, { useEffect, useMemo, useState } from 'react';
import {
  LINKEDIN_DEMO_KEYWORDS,
  LinkedInDemoKeyword,
  LinkedInDemoPost,
  filterLinkedInDemoPosts,
  getLinkedInDemoFeed,
} from '../data/linkedinDemoPosts';
import { JobHunterStore } from '../hooks/useJobHunterStore';
import { isValidHttpUrl } from '../lib/validation';
import { NavRoute } from '../types';
import { Icon } from './Icon';
import { LinkedInLogo } from './LinkedInLogo';
import { StatusBadge } from './StatusBadge';

interface LinkedInDemoSectionProps {
  store: JobHunterStore;
  onNavigate: (route: NavRoute) => void;
}

export const LinkedInDemoSection: React.FC<LinkedInDemoSectionProps> = ({
  store,
  onNavigate,
}) => {
  const [selectedKeyword, setSelectedKeyword] = useState<LinkedInDemoKeyword>('All');
  const [searchText, setSearchText] = useState('');
  const [usOnly, setUsOnly] = useState(true);
  const [last24HoursOnly, setLast24HoursOnly] = useState(true);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchSnapshotNow, setSearchSnapshotNow] = useState<number>(() => Date.now());
  const [inspectedPost, setInspectedPost] = useState<LinkedInDemoPost | null>(null);
  const [addingRecruiterId, setAddingRecruiterId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!store.linkedinDemoConnected) {
      setHasSearched(false);
      setInspectedPost(null);
      setSearching(false);
    }
  }, [store.linkedinDemoConnected]);

  const demoFeed = useMemo(() => getLinkedInDemoFeed(searchSnapshotNow), [searchSnapshotNow]);

  const matchingDemoPosts = useMemo(() => {
    if (!hasSearched || !store.linkedinDemoConnected) return [];
    return filterLinkedInDemoPosts(
      demoFeed,
      {
        keyword: selectedKeyword,
        searchText,
        usOnly,
        last24HoursOnly,
      },
      searchSnapshotNow
    );
  }, [
    hasSearched,
    store.linkedinDemoConnected,
    demoFeed,
    selectedKeyword,
    searchText,
    usOnly,
    last24HoursOnly,
    searchSnapshotNow,
  ]);

  useEffect(() => {
    if (!inspectedPost) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedPost(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [inspectedPost]);

  const handleRunDemoSearch = () => {
    if (!store.linkedinDemoConnected || searching) return;
    setFeedback(null);
    setSearching(true);
    const runTimestamp = Date.now();

    window.setTimeout(() => {
      const freshFeed = getLinkedInDemoFeed(runTimestamp);
      const matched = filterLinkedInDemoPosts(
        freshFeed,
        {
          keyword: selectedKeyword,
          searchText,
          usOnly,
          last24HoursOnly,
        },
        runTimestamp
      );

      setSearchSnapshotNow(runTimestamp);
      setHasSearched(true);
      setSearching(false);
      if (inspectedPost) {
        const refreshedInspected = matched.find((p) => p.id === inspectedPost.id) ?? null;
        setInspectedPost(refreshedInspected);
      }

      store.logLinkedInDemoSearchActivity({
        keyword: selectedKeyword,
        searchText,
        usOnly,
        last24HoursOnly,
        resultCount: matched.length,
      });
    }, 650);
  };

  const findExistingRecruiterByEmail = (email?: string) => {
    const normalized = (email || '').trim().toLowerCase();
    if (!normalized) return undefined;
    return store.recruiters.find((r) => r.email.trim().toLowerCase() === normalized);
  };

  const handleAddDemoRecruiter = async (post: LinkedInDemoPost) => {
    setFeedback(null);
    setAddingRecruiterId(post.id);
    try {
      const result = await store.addExtractedDemoRecruiter(post);
      if (result.status === 'added') {
        setFeedback({ tone: 'success', message: result.message });
      } else if (result.status === 'duplicate') {
        setFeedback({ tone: 'warning', message: result.message });
      } else {
        setFeedback({ tone: 'warning', message: result.message });
      }
    } catch (err) {
      setFeedback({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to save extracted recruiter to Recruiter Database.',
      });
    } finally {
      setAddingRecruiterId(null);
    }
  };

  const inspectedExistingRecruiter = inspectedPost
    ? findExistingRecruiterByEmail(inspectedPost.recruiterEmail)
    : undefined;
  const inspectedHasExplicitRecruiter = Boolean(
    inspectedPost?.recruiterName?.trim() && inspectedPost?.recruiterEmail?.trim()
  );

  return (
    <section
      aria-label="LinkedIn Job Search Demo"
      className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4"
    >
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-outline-variant">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-md bg-surface-container-low border border-outline-variant flex items-center justify-center shrink-0 mt-0.5">
            <LinkedInLogo className="w-6 h-6" />
          </div>
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-title text-title-lg text-on-surface">
                LinkedIn Job Search Demo
              </h3>
              <StatusBadge label="DEMO DATA" tone="warning" />
              <StatusBadge
                label={
                  store.linkedinDemoConnected
                    ? 'Demo Mode · Connected'
                    : 'Demo Mode · Disconnected'
                }
                tone={store.linkedinDemoConnected ? 'success' : 'neutral'}
              />
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              Simulated LinkedIn feed for keyword filtering, post inspection, and explicit-only recruiter extraction. Does not retrieve live LinkedIn data.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!store.linkedinDemoConnected && (
            <button
              type="button"
              onClick={() => store.connectLinkedInDemo()}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded bg-surface-container-high border border-outline text-cyan-accent hover:border-cyan-accent font-label text-label-lg cursor-pointer whitespace-nowrap"
            >
              <Icon name="link" className="text-[18px]" />
              <span>Connect Demo</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRunDemoSearch}
            disabled={!store.linkedinDemoConnected || searching}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Icon
              name={searching ? 'progress_activity' : 'manage_search'}
              className={`text-[18px] ${searching ? 'animate-spin' : ''}`}
            />
            <span>{searching ? 'Searching Demo Feed...' : 'Run Demo Search'}</span>
          </button>
        </div>
      </header>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-md border ${
            feedback.tone === 'success'
              ? 'bg-success-container border-success/40 text-on-success-container'
              : feedback.tone === 'warning'
                ? 'bg-warning-container border-warning/40 text-on-warning-container'
                : 'bg-error-container border-error/40 text-on-error-container'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Icon
              name={
                feedback.tone === 'success'
                  ? 'check_circle'
                  : feedback.tone === 'warning'
                    ? 'warning'
                    : 'error'
              }
              className="text-[18px] shrink-0"
            />
            <span className="font-body text-body-sm">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Disconnected State Callout */}
      {!store.linkedinDemoConnected && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-md bg-surface-container-low border border-outline-variant">
          <div className="flex items-start gap-2.5">
            <Icon name="link_off" className="text-[18px] text-on-surface-variant mt-0.5 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <span className="font-title text-title-md text-on-surface">
                LinkedIn Demo Mode is currently disconnected
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Connect Demo Mode in Settings (or click Connect Demo above) to run the simulated LinkedIn job search feed.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="settings" className="text-[15px]" />
            <span>Open Settings</span>
          </button>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-3 p-3.5 rounded-md bg-surface-container-low border border-outline-variant">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Icon
              name="search"
              className="text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter demo posts by title, company, skills, or recruiter..."
              aria-label="Filter demo LinkedIn posts"
              className="w-full pl-9 pr-3 py-2 rounded bg-surface-container-high border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUsOnly((v) => !v)}
              aria-pressed={usOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
                usOnly
                  ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                  : 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:text-on-surface'
              }`}
            >
              <Icon name="public" className="text-[15px]" />
              <span>US Location</span>
            </button>

            <button
              type="button"
              onClick={() => setLast24HoursOnly((v) => !v)}
              aria-pressed={last24HoursOnly}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
                last24HoursOnly
                  ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                  : 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:text-on-surface'
              }`}
            >
              <Icon name="schedule" className="text-[15px]" />
              <span>Last 24 hours</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant">
          <span className="font-label text-label-sm text-on-surface-variant mr-1">
            Demo Keywords:
          </span>
          <button
            type="button"
            onClick={() => setSelectedKeyword('All')}
            className={`px-3 py-1 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
              selectedKeyword === 'All'
                ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                : 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:text-on-surface'
            }`}
          >
            All
          </button>
          {LINKEDIN_DEMO_KEYWORDS.map((kw) => {
            const active = selectedKeyword === kw;
            return (
              <button
                key={kw}
                type="button"
                onClick={() => setSelectedKeyword(kw)}
                className={`px-3 py-1 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                    : 'bg-surface-container-high text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                {kw}
              </button>
            );
          })}

          {hasSearched && store.linkedinDemoConnected && !searching && (
            <span className="ml-auto font-label text-label-sm text-cyan-accent tabular-nums">
              {matchingDemoPosts.length} demo post{matchingDemoPosts.length === 1 ? '' : 's'} found (DEMO DATA)
            </span>
          )}
        </div>
      </div>

      {/* Loading State */}
      {searching && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3" aria-busy="true">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={`demo-skel-${idx}`}
              className="p-4 rounded-md bg-surface-container-low border border-outline-variant flex flex-col gap-3 animate-pulse"
            >
              <div className="h-4 bg-surface-container-high rounded w-2/3" />
              <div className="h-3 bg-surface-container-high rounded w-1/2" />
              <div className="h-12 bg-surface-container-high rounded w-full" />
            </div>
          ))}
        </div>
      )}

      {/* Results Grid */}
      {!searching && hasSearched && store.linkedinDemoConnected && (
        <>
          {matchingDemoPosts.length === 0 ? (
            <div className="p-8 rounded-md bg-surface-container-low border border-outline-variant text-center flex flex-col items-center gap-2">
              <Icon name="search_off" className="text-[28px] text-on-surface-variant" />
              <p className="font-title text-title-md text-on-surface">
                No demo LinkedIn posts match the active filters
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Try switching keyword filters or toggling US Location / Last 24 hours, then run Demo Search again.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {matchingDemoPosts.map((post) => {
                const isInspected = inspectedPost?.id === post.id;
                const duplicateRecruiter = findExistingRecruiterByEmail(post.recruiterEmail);
                const hasExplicitRecruiter = Boolean(
                  post.recruiterName?.trim() && post.recruiterEmail?.trim()
                );

                return (
                  <article
                    key={post.id}
                    className={`p-4 rounded-md bg-surface-container-low border transition-colors flex flex-col justify-between gap-3 ${
                      isInspected
                        ? 'border-electric-blue bg-primary-container/15'
                        : 'border-outline-variant hover:border-outline'
                    }`}
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge label="DEMO DATA" tone="warning" />
                          <StatusBadge label={post.engagement} tone="primary" />
                        </div>
                        <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          {post.postedAgo}
                        </span>
                      </div>

                      <div>
                        <h4 className="font-title text-title-md text-on-surface">
                          {post.title}
                        </h4>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {post.company} · {post.location}
                        </p>
                      </div>

                      <p className="font-body text-body-sm text-on-surface line-clamp-3 leading-relaxed">
                        {post.postText}
                      </p>

                      {isValidHttpUrl(post.postUrl) && (
                        <a
                          href={post.postUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-mono-sm text-cyan-accent hover:underline truncate"
                        >
                          <Icon name="open_in_new" className="text-[14px] shrink-0" />
                          <span className="truncate">{post.postUrl}</span>
                        </a>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-outline-variant flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {hasExplicitRecruiter ? (
                          <div className="flex flex-col">
                            <span className="font-label text-label-sm text-on-surface truncate">
                              {post.recruiterName}
                            </span>
                            <span className="font-mono text-mono-sm text-cyan-accent truncate">
                              {post.recruiterEmail}
                            </span>
                          </div>
                        ) : (
                          <span className="font-body text-body-sm text-on-surface-variant italic">
                            {post.recruiterName?.trim()
                              ? `${post.recruiterName} (email not provided in post)`
                              : 'Recruiter info not provided in post'}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {duplicateRecruiter && (
                          <StatusBadge label="In Database" tone="success" />
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectedPost(post)}
                          className="px-3 py-1.5 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-sm cursor-pointer whitespace-nowrap"
                        >
                          Inspect Post
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Post Inspection Modal */}
      {inspectedPost && (
        <div
          className="fixed inset-0 z-50 bg-navy-ground/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demo-post-inspect-title"
          onClick={() => setInspectedPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-card-surface border border-outline rounded-md shadow-2xl p-5 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label="DEMO DATA" tone="warning" />
                  <StatusBadge label={inspectedPost.engagement} tone="primary" />
                  <span className="font-label text-label-sm text-on-surface-variant">
                    {inspectedPost.workMode} · {inspectedPost.postedAgo}
                  </span>
                </div>
                <h4
                  id="demo-post-inspect-title"
                  className="font-headline text-title-lg text-on-surface mt-1"
                >
                  {inspectedPost.title}
                </h4>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {inspectedPost.company} · {inspectedPost.location}
                  {inspectedPost.rateRange ? ` · ${inspectedPost.rateRange}` : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setInspectedPost(null)}
                aria-label="Close demo post details"
                className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer shrink-0"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Sample Post Text (DEMO DATA)
              </span>
              <p className="font-body text-body-sm text-on-surface bg-surface-container-low border border-outline-variant rounded p-3 leading-relaxed">
                {inspectedPost.postText}
              </p>
              {isValidHttpUrl(inspectedPost.postUrl) && (
                <a
                  href={inspectedPost.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-cyan-accent hover:underline break-all"
                >
                  <Icon name="open_in_new" className="text-[14px] shrink-0" />
                  <span>{inspectedPost.postUrl}</span>
                </a>
              )}
            </div>

            <div className="p-4 rounded-md bg-surface-container-low border border-outline-variant flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-on-surface-variant uppercase">
                  Extracted Recruiter (From Post Only)
                </span>
                {inspectedExistingRecruiter && (
                  <StatusBadge label="Already in Recruiter Database" tone="success" />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-body-sm">
                <div>
                  <span className="font-label text-label-sm text-on-surface-variant block">
                    Recruiter Name
                  </span>
                  <span className="font-title text-title-md text-on-surface">
                    {inspectedPost.recruiterName?.trim() || 'Not provided in post'}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-on-surface-variant block">
                    Recruiter Email
                  </span>
                  <span className="font-mono text-mono-sm text-cyan-accent break-all">
                    {inspectedPost.recruiterEmail?.trim() || 'Not provided in post'}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-on-surface-variant block">
                    Company
                  </span>
                  <span className="font-body text-body-sm text-on-surface">
                    {inspectedPost.company}
                  </span>
                </div>
                <div>
                  <span className="font-label text-label-sm text-on-surface-variant block">
                    Source Post URL
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant break-all">
                    {inspectedPost.postUrl}
                  </span>
                </div>
              </div>

              {!inspectedHasExplicitRecruiter && (
                <p className="font-body text-body-sm text-on-surface-variant pt-1">
                  This sample post does not include both recruiter name and email. JobHunter never invents missing recruiter contact information.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setInspectedPost(null)}
                className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer"
              >
                Close
              </button>

              {inspectedExistingRecruiter ? (
                <button
                  type="button"
                  onClick={() => {
                    setInspectedPost(null);
                    onNavigate('recruiter-database');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-surface-container-high border border-cyan-accent/50 text-cyan-accent hover:border-cyan-accent font-label text-label-lg cursor-pointer"
                >
                  <Icon name="contacts" className="text-[18px]" />
                  <span>View in Recruiter Database</span>
                </button>
              ) : inspectedHasExplicitRecruiter ? (
                <button
                  type="button"
                  disabled={addingRecruiterId === inspectedPost.id}
                  onClick={() => handleAddDemoRecruiter(inspectedPost)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer disabled:opacity-60"
                >
                  <Icon
                    name={
                      addingRecruiterId === inspectedPost.id
                        ? 'progress_activity'
                        : 'person_add'
                    }
                    className={`text-[18px] ${
                      addingRecruiterId === inspectedPost.id ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {addingRecruiterId === inspectedPost.id
                      ? 'Saving Recruiter...'
                      : 'Add to Recruiter Database'}
                  </span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

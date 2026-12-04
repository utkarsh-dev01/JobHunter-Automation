import React, { useEffect, useMemo, useState } from 'react';
import { CsvImportModal } from '../components/CsvImportModal';
import { Icon } from '../components/Icon';
import { LinkedInDemoSection } from '../components/LinkedInDemoSection';
import { getJobStatusTone, StatusBadge } from '../components/StatusBadge';
import { JobHunterStore } from '../hooks/useJobHunterStore';
import {
  CsvImportCommitResult,
  evaluateKeywordAndSettingsRelevance,
  isJobPostImported,
  isUnitedStatesLocation,
  isWithinLast24Hours,
  matchesTargetKeywordTerm,
} from '../lib/csvJobImport';
import {
  VALIDATION_LIMITS,
  isValidHttpUrl,
  validateCustomScanQuery,
  validateMonitorInput,
  validateMonitorQuery,
} from '../lib/validation';
import { EngagementType, JobPost, JobStatus, KeywordMonitor, NavRoute, WorkMode } from '../types';

interface JobSearchViewProps {
  store: JobHunterStore;
  onNavigate: (route: NavRoute) => void;
  selectedJob: JobPost | null;
  onSelectJob: (job: JobPost | null) => void;
}

type SortKey = 'title' | 'company' | 'matchScore' | 'recruiterName' | 'postedTimestamp' | 'status';
type SortDir = 'asc' | 'desc';
type SourceFilter = 'All' | 'Imported' | 'Demo';

const KEYWORD_FILTERS = [
  'All',
  'Java Developer',
  'C2C',
  'Bench',
  'Sales',
  'W2',
  'Full-Time',
  'Hotlist',
  'Java',
  'Spring Boot',
  'Kafka',
  'AWS',
  'React',
  'Kubernetes',
];

export const JobSearchView: React.FC<JobSearchViewProps> = ({
  store,
  onNavigate,
  selectedJob,
  onSelectJob,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [keywordChip, setKeywordChip] = useState('All');
  const [engagementFilter, setEngagementFilter] = useState<EngagementType | 'All'>('All');
  const [workModeFilter, setWorkModeFilter] = useState<WorkMode | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'All'>('All');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('All');
  const [last24HoursOnly, setLast24HoursOnly] = useState(false);
  const [unitedStatesOnly, setUnitedStatesOnly] = useState(false);
  const [relevantOnly, setRelevantOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('postedTimestamp');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [scanning, setScanning] = useState(false);
  const [scanResultBanner, setScanResultBanner] = useState<string | null>(null);
  const [showCsvImportModal, setShowCsvImportModal] = useState(false);
  const [newQuery, setNewQuery] = useState('');
  const [newRegion, setNewRegion] = useState('United States');
  const [newEngagement, setNewEngagement] = useState<EngagementType | 'All'>('C2C');
  const [showAddMonitor, setShowAddMonitor] = useState(false);
  const [editingMonitor, setEditingMonitor] = useState<KeywordMonitor | null>(null);
  const [editMonitorQuery, setEditMonitorQuery] = useState('');
  const [savingMonitor, setSavingMonitor] = useState(false);
  const [deletingMonitor, setDeletingMonitor] = useState<KeywordMonitor | null>(null);
  const [isDeletingMonitor, setIsDeletingMonitor] = useState(false);
  const [monitorErrorBanner, setMonitorErrorBanner] = useState<string | null>(null);
  const [addMonitorError, setAddMonitorError] = useState<string | null>(null);
  const [editMonitorError, setEditMonitorError] = useState<string | null>(null);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    keywordChip !== 'All' ||
    engagementFilter !== 'All' ||
    workModeFilter !== 'All' ||
    statusFilter !== 'All' ||
    sourceFilter !== 'All' ||
    last24HoursOnly ||
    unitedStatesOnly ||
    relevantOnly;

  const resetAllFilters = () => {
    setSearchTerm('');
    setKeywordChip('All');
    setEngagementFilter('All');
    setWorkModeFilter('All');
    setStatusFilter('All');
    setSourceFilter('All');
    setLast24HoursOnly(false);
    setUnitedStatesOnly(false);
    setRelevantOnly(false);
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'matchScore' || key === 'postedTimestamp' ? 'desc' : 'asc');
    }
  };

  const filteredJobs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const now = Date.now();

    const filtered = store.jobs.filter((job) => {
      if (sourceFilter === 'Imported' && !isJobPostImported(job)) return false;
      if (sourceFilter === 'Demo' && isJobPostImported(job)) return false;
      if (engagementFilter !== 'All' && job.engagement !== engagementFilter) return false;
      if (workModeFilter !== 'All' && job.workMode !== workModeFilter) return false;
      if (statusFilter !== 'All' && job.status !== statusFilter) return false;
      if (last24HoursOnly && !isWithinLast24Hours(job.postedTimestamp, now)) return false;
      if (unitedStatesOnly && !isUnitedStatesLocation(job.location, job.postSnippet)) return false;
      if (relevantOnly) {
        const relevance = evaluateKeywordAndSettingsRelevance(
          {
            title: job.title,
            postText: job.postSnippet,
            engagement: job.engagement,
            keywords: job.keywords,
          },
          store.settings,
          store.monitors
        );
        if (!relevance.matchesRelevantKeywords || !relevance.engagementAllowedBySettings) {
          return false;
        }
      }
      if (keywordChip !== 'All') {
        const searchableLower = `${job.title} ${job.postSnippet} ${job.engagement} ${job.keywords.join(' ')}`.toLowerCase();
        if (!matchesTargetKeywordTerm(searchableLower, keywordChip)) return false;
      }
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        job.recruiterName.toLowerCase().includes(q) ||
        job.postSnippet.toLowerCase().includes(q) ||
        job.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'matchScore' || sortKey === 'postedTimestamp') {
        cmp = a[sortKey] - b[sortKey];
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    store.jobs,
    store.settings,
    store.monitors,
    searchTerm,
    keywordChip,
    engagementFilter,
    workModeFilter,
    statusFilter,
    sourceFilter,
    last24HoursOnly,
    unitedStatesOnly,
    relevantOnly,
    sortKey,
    sortDir,
  ]);

  const handleRunScan = (query?: string) => {
    const check = validateCustomScanQuery(query);
    if (!check.valid) {
      setMonitorErrorBanner(check.error);
      return;
    }
    setMonitorErrorBanner(null);
    setScanning(true);
    window.setTimeout(() => {
      try {
        const res = store.runInstantScan(query);
        setScanResultBanner(
          `Demo scan complete: ${res.discoveredTotal} sample LinkedIn posts evaluated, ${res.matchedRelevant} new relevant opportunities added.`
        );
      } catch (err) {
        setMonitorErrorBanner(
          err instanceof Error ? err.message : 'Unable to run scan. Please check your query.'
        );
      } finally {
        setScanning(false);
      }
    }, 600);
  };

  const handleCreateMonitor = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedQuery = newQuery.trim();
    const trimmedRegion = newRegion.trim();
    const check = validateMonitorInput({
      query: trimmedQuery,
      region: trimmedRegion,
      engagement: newEngagement,
    });
    if (!check.valid) {
      setAddMonitorError(check.error);
      return;
    }
    try {
      store.addMonitor(trimmedQuery, trimmedRegion, newEngagement);
      setAddMonitorError(null);
      setScanResultBanner(`Added keyword monitor "${trimmedQuery}".`);
      setNewQuery('');
      setShowAddMonitor(false);
    } catch (err) {
      setAddMonitorError(
        err instanceof Error ? err.message : 'Unable to add keyword monitor.'
      );
    }
  };

  const handleOpenEditMonitor = (mon: KeywordMonitor) => {
    setEditMonitorError(null);
    setEditingMonitor(mon);
    setEditMonitorQuery(mon.query);
  };

  const handleCloseEditMonitor = () => {
    if (savingMonitor) return;
    setEditingMonitor(null);
    setEditMonitorQuery('');
    setEditMonitorError(null);
  };

  const handleSaveEditMonitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMonitor) return;
    const trimmed = editMonitorQuery.trim();
    const check = validateMonitorQuery(trimmed);
    if (!check.valid) {
      setEditMonitorError(check.error);
      return;
    }
    setSavingMonitor(true);
    setEditMonitorError(null);
    try {
      await store.updateMonitor(editingMonitor.id, trimmed);
      setScanResultBanner(`Updated keyword monitor to "${trimmed}".`);
      setEditingMonitor(null);
      setEditMonitorQuery('');
    } catch (err) {
      setEditMonitorError(
        err instanceof Error ? err.message : 'Unable to update keyword monitor.'
      );
    } finally {
      setSavingMonitor(false);
    }
  };

  const handleOpenDeleteMonitor = (mon: KeywordMonitor) => {
    setMonitorErrorBanner(null);
    setDeletingMonitor(mon);
  };

  const handleCloseDeleteMonitor = () => {
    if (isDeletingMonitor) return;
    setDeletingMonitor(null);
  };

  const handleConfirmDeleteMonitor = async () => {
    if (!deletingMonitor) return;
    const target = deletingMonitor;
    setIsDeletingMonitor(true);
    setMonitorErrorBanner(null);
    try {
      await store.deleteMonitor(target.id);
      setDeletingMonitor(null);
      setScanResultBanner(`Deleted keyword monitor "${target.query}".`);
    } catch (err) {
      let msg = 'Failed to delete keyword monitor. Please try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setMonitorErrorBanner(msg);
      setDeletingMonitor(null);
    } finally {
      setIsDeletingMonitor(false);
    }
  };

  const activeInspection = useMemo(() => {
    if (!selectedJob) return null;
    return store.jobs.find((j) => j.id === selectedJob.id) ?? selectedJob;
  }, [selectedJob, store.jobs]);

  const handleImportSuccess = (summary: CsvImportCommitResult, importedFileName: string) => {
    setSourceFilter('Imported');
    setScanResultBanner(
      `CSV import complete (${importedFileName}): ${summary.importedCount} real job post(s) saved to Firestore (${summary.importedRelevantCount} relevant, ${summary.skippedDuplicateCount} duplicates skipped, ${summary.skippedFilteredCount} filtered out, ${summary.skippedInvalidCount} invalid).`
    );
  };

  const handleQueueOutreach = (job: JobPost) => {
    const res = store.extractRecruiterFromJob(job.id);
    if (!res.ok) {
      setMonitorErrorBanner(res.error || 'Unable to queue outreach for this job post.');
      return;
    }
    setMonitorErrorBanner(null);
    onSelectJob(job);
    setScanResultBanner(
      `Queued outreach draft for "${job.title}" (${job.company}).`
    );
  };

  useEffect(() => {
    if (!activeInspection || editingMonitor || deletingMonitor || showCsvImportModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSelectJob(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeInspection, editingMonitor, deletingMonitor, showCsvImportModal, onSelectJob]);

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <Icon name="unfold_more" className="text-[14px] opacity-50" />;
    }
    return (
      <Icon
        name={sortDir === 'asc' ? 'arrow_upward' : 'arrow_downward'}
        className="text-[14px] text-cyan-accent"
      />
    );
  };

  return (
    <>
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-on-surface">
            LinkedIn Discovery &amp; Keyword Monitors
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Manage keyword feeds, sort and filter matched posts, and extract recruiter contacts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowCsvImportModal(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-cyan-accent border border-cyan-accent/50 hover:border-cyan-accent transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="upload_file" className="text-[18px]" />
            <span className="font-label text-label-lg">Import Job Posts (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddMonitor((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-on-surface border border-outline hover:border-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="add" className="text-[18px]" />
            <span className="font-label text-label-lg">Add Monitor</span>
          </button>
          <button
            type="button"
            onClick={() => handleRunScan()}
            disabled={scanning}
            title="Adds sample demo job posts to test workflow"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
          >
            <Icon
              name={scanning ? 'progress_activity' : 'radar'}
              className={`text-[18px] ${scanning ? 'animate-spin' : ''}`}
            />
            <span className="font-label text-label-lg">
              {scanning ? 'Scanning Demo Feed...' : 'Run Demo Scan'}
            </span>
          </button>
        </div>
      </section>

      {scanResultBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-success-container border border-success/40 text-on-success-container">
          <div className="flex items-center gap-2.5">
            <Icon name="check_circle" className="text-[18px]" />
            <span className="font-body text-body-sm">{scanResultBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setScanResultBanner(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {monitorErrorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-error-container border border-error/40 text-on-error-container"
        >
          <div className="flex items-center gap-2.5">
            <Icon name="error" className="text-[18px]" />
            <span className="font-body text-body-sm">{monitorErrorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setMonitorErrorBanner(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <LinkedInDemoSection store={store} onNavigate={onNavigate} />

      {showAddMonitor && (
        <form
          onSubmit={handleCreateMonitor}
          noValidate
          className="bg-card-surface border border-outline rounded-md p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
        >
          {addMonitorError && (
            <div
              role="alert"
              className="md:col-span-4 px-3.5 py-2.5 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
            >
              {addMonitorError}
            </div>
          )}
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label className="font-label text-label-sm text-on-surface-variant">
              Search Query / Boolean Keywords
            </label>
            <input
              type="text"
              value={newQuery}
              onChange={(e) => {
                setNewQuery(e.target.value);
                if (addMonitorError) setAddMonitorError(null);
              }}
              maxLength={VALIDATION_LIMITS.MONITOR_QUERY_MAX}
              placeholder='e.g. "Spring Boot" AND "C2C" AND "AWS"'
              className="w-full px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="font-label text-label-sm text-on-surface-variant">
              Target Region &amp; Type
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newRegion}
                onChange={(e) => {
                  setNewRegion(e.target.value);
                  if (addMonitorError) setAddMonitorError(null);
                }}
                maxLength={VALIDATION_LIMITS.MONITOR_REGION_MAX}
                required
                className="w-full px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
              />
              <select
                value={newEngagement}
                onChange={(e) => setNewEngagement(e.target.value as EngagementType | 'All')}
                className="px-2.5 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
              >
                <option value="C2C">C2C</option>
                <option value="W2">W2</option>
                <option value="Hotlist">Hotlist</option>
                <option value="All">All</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
            >
              Save Monitor
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddMonitor(false);
                setAddMonitorError(null);
              }}
              className="px-3 py-2 rounded bg-surface-container-high text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Active Keyword Monitors Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {store.monitors.slice(0, 4).map((mon) => (
          <article
            key={mon.id}
            className="bg-card-surface border border-outline-variant rounded-md p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-title text-title-md text-on-surface truncate">
                  {mon.query}
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant truncate">
                  {mon.region} · {mon.engagement}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenEditMonitor(mon)}
                  aria-label={`Edit monitor ${mon.query}`}
                  title="Edit keyword monitor"
                  className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-cyan-accent hover:bg-surface-container-high transition-colors cursor-pointer"
                >
                  <Icon name="edit" className="text-[16px]" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenDeleteMonitor(mon)}
                  aria-label={`Delete monitor ${mon.query}`}
                  title="Delete keyword monitor"
                  className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:text-error hover:bg-surface-container-high transition-colors cursor-pointer"
                >
                  <Icon name="delete" className="text-[16px]" />
                </button>
                <button
                  type="button"
                  onClick={() => store.toggleMonitor(mon.id)}
                  className={`px-2 py-0.5 rounded-full font-label text-label-sm cursor-pointer shrink-0 ${
                    mon.active
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {mon.active ? 'Active' : 'Paused'}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
              <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                {mon.postsMatched24h} matched · {mon.lastScanAgo}
              </span>
              <button
                type="button"
                onClick={() => handleRunScan(mon.query)}
                title="Run demo scan for this monitor"
                className="font-label text-label-sm text-cyan-accent hover:underline cursor-pointer"
              >
                Demo Scan
              </button>
            </div>
          </article>
        ))}
      </section>

      {/* Edit Keyword Monitor Modal */}
      {editingMonitor && (
        <div
          className="fixed inset-0 z-50 bg-navy-ground/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-monitor-modal-title"
          onClick={handleCloseEditMonitor}
        >
            <form
              onSubmit={handleSaveEditMonitor}
              noValidate
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-card-surface border border-outline rounded-md shadow-xl p-5 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
                <div>
                  <h3
                    id="edit-monitor-modal-title"
                    className="font-headline text-title-lg text-on-surface"
                  >
                    Edit Keyword Monitor
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                    {editingMonitor.region} · {editingMonitor.engagement}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseEditMonitor}
                  disabled={savingMonitor}
                  aria-label="Close edit monitor modal"
                  className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-60"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>

              {editMonitorError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
                >
                  {editMonitorError}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-monitor-query-input"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Keyword / Search Query
                </label>
                <input
                  id="edit-monitor-query-input"
                  type="text"
                  value={editMonitorQuery}
                  onChange={(e) => {
                    setEditMonitorQuery(e.target.value);
                    if (editMonitorError) setEditMonitorError(null);
                  }}
                  maxLength={VALIDATION_LIMITS.MONITOR_QUERY_MAX}
                  autoFocus
                  required
                  placeholder="e.g. Java Developer C2C"
                  className="w-full px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                />
              </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={handleCloseEditMonitor}
                disabled={savingMonitor}
                className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingMonitor || !editMonitorQuery.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                {savingMonitor && (
                  <Icon name="progress_activity" className="text-[16px] animate-spin" />
                )}
                <span>{savingMonitor ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Keyword Monitor Confirmation Dialog */}
      {deletingMonitor && (
        <div
          className="fixed inset-0 z-50 bg-navy-ground/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-monitor-dialog-title"
          onClick={handleCloseDeleteMonitor}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-card-surface border border-outline rounded-md shadow-xl p-5 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded bg-error-container text-on-error-container flex items-center justify-center shrink-0">
                  <Icon name="delete" className="text-[20px]" />
                </div>
                <div>
                  <h3
                    id="delete-monitor-dialog-title"
                    className="font-headline text-title-lg text-on-surface"
                  >
                    Delete Keyword Monitor
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {deletingMonitor.region} · {deletingMonitor.engagement}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseDeleteMonitor}
                disabled={isDeletingMonitor}
                aria-label="Close delete confirmation"
                className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-60"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <p className="font-body text-body-md text-on-surface">
                Are you sure you want to delete this monitor?
              </p>
              <p className="font-mono text-mono-sm text-cyan-accent bg-surface-container-low border border-outline-variant rounded px-3 py-2 truncate">
                {deletingMonitor.query}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={handleCloseDeleteMonitor}
                disabled={isDeletingMonitor}
                className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteMonitor}
                disabled={isDeletingMonitor}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-error text-on-primary hover:opacity-90 font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                {isDeletingMonitor && (
                  <Icon name="progress_activity" className="text-[16px] animate-spin" />
                )}
                <span>{isDeletingMonitor ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search, Dropdowns & Keyword Filter Chips */}
      <section className="bg-card-surface border border-outline-variant rounded-md p-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0">
            <Icon
              name="search"
              className="text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter jobs by title, company, location, recruiter, or tech stack..."
              className="w-full pl-9 pr-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              aria-label="Filter by record source"
              className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
            >
              <option value="All">All Sources</option>
              <option value="Imported">Imported CSV</option>
              <option value="Demo">Demo Data</option>
            </select>

            <select
              value={engagementFilter}
              onChange={(e) => setEngagementFilter(e.target.value as EngagementType | 'All')}
              aria-label="Filter by engagement type"
              className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
            >
              <option value="All">All Types</option>
              <option value="C2C">C2C</option>
              <option value="W2">W2</option>
              <option value="Full-time">Full-Time</option>
              <option value="Hotlist">Hotlist</option>
            </select>

            <select
              value={workModeFilter}
              onChange={(e) => setWorkModeFilter(e.target.value as WorkMode | 'All')}
              aria-label="Filter by work mode"
              className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
            >
              <option value="All">All Modes</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as JobStatus | 'All')}
              aria-label="Filter by pipeline status"
              className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
            >
              <option value="All">All Statuses</option>
              <option value="New Match">New Match</option>
              <option value="Extracted">Extracted</option>
              <option value="Pending Email">Pending Email</option>
              <option value="Email Sent">Email Sent</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-3 py-2 rounded bg-surface-container-high border border-outline text-cyan-accent hover:text-on-surface font-label text-label-sm cursor-pointer whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Precision Quick Filters: 24h, United States, Relevant Keywords */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant">
          <span className="font-label text-label-sm text-on-surface-variant mr-1">
            Quick Filters:
          </span>
          <button
            type="button"
            onClick={() => setLast24HoursOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
              last24HoursOnly
                ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
            }`}
          >
            <Icon name="schedule" className="text-[14px]" />
            <span>Last 24 hours</span>
          </button>
          <button
            type="button"
            onClick={() => setUnitedStatesOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
              unitedStatesOnly
                ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
            }`}
          >
            <Icon name="public" className="text-[14px]" />
            <span>United States</span>
          </button>
          <button
            type="button"
            onClick={() => setRelevantOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
              relevantOnly
                ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
            }`}
          >
            <Icon name="verified" className="text-[14px]" />
            <span>Relevant keywords</span>
          </button>
        </div>

        {/* Interactive Keyword Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant">
          <span className="font-label text-label-sm text-on-surface-variant mr-1">
            Keywords:
          </span>
          {KEYWORD_FILTERS.map((kw) => {
            const active = keywordChip === kw;
            return (
              <button
                key={kw}
                type="button"
                onClick={() => setKeywordChip(kw)}
                className={`px-3 py-1 rounded font-label text-label-sm border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                    : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                }`}
              >
                {kw}
              </button>
            );
          })}
          <span className="ml-auto font-label text-label-sm text-on-surface-variant tabular-nums">
            Showing {filteredJobs.length} of {store.jobs.length} posts
          </span>
        </div>
      </section>

      {/* Split Master-Detail Area */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div
          className={`${
            activeInspection ? 'xl:col-span-2' : 'xl:col-span-3'
          } bg-card-surface border border-outline-variant rounded-md overflow-hidden`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => handleSort('title')}
                      className="inline-flex items-center gap-1 font-label text-label-sm uppercase hover:text-on-surface cursor-pointer"
                    >
                      Job Title {renderSortIcon('title')}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => handleSort('company')}
                      className="inline-flex items-center gap-1 font-label text-label-sm uppercase hover:text-on-surface cursor-pointer"
                    >
                      Company {renderSortIcon('company')}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => handleSort('matchScore')}
                      className="inline-flex items-center gap-1 font-label text-label-sm uppercase hover:text-on-surface cursor-pointer"
                    >
                      Match {renderSortIcon('matchScore')}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => handleSort('recruiterName')}
                      className="inline-flex items-center gap-1 font-label text-label-sm uppercase hover:text-on-surface cursor-pointer"
                    >
                      Recruiter {renderSortIcon('recruiterName')}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => handleSort('postedTimestamp')}
                      className="inline-flex items-center gap-1 font-label text-label-sm uppercase hover:text-on-surface cursor-pointer"
                    >
                      Posted {renderSortIcon('postedTimestamp')}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="inline-flex items-center gap-1 font-label text-label-sm uppercase hover:text-on-surface cursor-pointer"
                    >
                      Status {renderSortIcon('status')}
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-right text-on-surface-variant">
                    <span className="font-label text-label-sm uppercase">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {scanning ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <tr key={`skel-${idx}`}>
                      <td colSpan={7} className="px-4 py-4">
                        <div className="h-5 bg-surface-container-high rounded animate-pulse w-full" />
                      </td>
                    </tr>
                  ))
                ) : filteredJobs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center">
                      <Icon
                        name="search_off"
                        className="text-[32px] text-on-surface-variant mb-2"
                      />
                      <p className="font-title text-title-md text-on-surface">
                        No job posts match your current filters
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
                        Clear search filters or run a demo scan to discover more posts.
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="mt-4 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredJobs.map((job) => {
                    const isSelected = activeInspection?.id === job.id;
                    const isImported = isJobPostImported(job);
                    const hasCsvRecruiter =
                      Boolean(job.recruiterName.trim()) && Boolean(job.recruiterEmail.trim());
                    return (
                      <tr
                        key={job.id}
                        tabIndex={0}
                        aria-selected={isSelected}
                        onClick={() => onSelectJob(job)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectJob(job);
                          }
                        }}
                        className={`transition-colors duration-150 cursor-pointer focus:outline-none focus:bg-primary-container/20 ${
                          isSelected
                            ? 'bg-primary-container/25'
                            : 'hover:bg-surface-container-high'
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-title text-title-md text-on-surface">
                                {job.title}
                              </span>
                              <StatusBadge
                                label={isImported ? 'Imported CSV' : 'Demo Data'}
                                tone={isImported ? 'primary' : 'warning'}
                              />
                            </div>
                            <span className="font-body text-body-sm text-on-surface-variant">
                              {job.location}
                              {job.rateRange ? ` · ${job.rateRange}` : ''}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-on-surface-variant">
                          <span className="font-body text-body-sm">{job.company}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-mono-sm text-cyan-accent tabular-nums">
                            {job.matchScore}%
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-on-surface">
                          {job.recruiterName.trim() ? (
                            <span className="font-body text-body-sm">{job.recruiterName}</span>
                          ) : (
                            <span className="font-body text-body-sm text-on-surface-variant italic">
                              Not provided
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-on-surface-variant tabular-nums whitespace-nowrap">
                          <span className="font-body text-body-sm">{job.postedAgo}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            label={job.status}
                            tone={getJobStatusTone(job.status)}
                          />
                        </td>
                        <td
                          className="px-4 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {job.status === 'New Match' || job.status === 'Extracted' ? (
                            isImported && !hasCsvRecruiter ? (
                              <span
                                title="Recruiter name & email were not present in the CSV"
                                className="font-label text-label-sm text-on-surface-variant whitespace-nowrap"
                              >
                                No Recruiter Email
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleQueueOutreach(job)}
                                className="px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-sm cursor-pointer whitespace-nowrap"
                              >
                                Queue Outreach
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNavigate('email-automation')}
                              className="px-3 py-1.5 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-sm cursor-pointer whitespace-nowrap"
                            >
                              View Email
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Job Post Inspection Drawer */}
        {activeInspection && (
          <>
            <div
              className="fixed inset-0 z-40 bg-navy-ground/70 backdrop-blur-xs xl:hidden"
              onClick={() => onSelectJob(null)}
              aria-hidden="true"
            />
            <aside
              aria-label="Job post inspection drawer"
              className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-card-surface border-l border-outline shadow-2xl p-5 flex flex-col gap-4 overflow-y-auto xl:sticky xl:top-20 xl:bottom-auto xl:right-auto xl:z-auto xl:w-auto xl:max-w-none xl:border xl:border-outline-variant xl:rounded-md xl:shadow-none xl:max-h-[calc(100vh-6rem)]"
            >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-label text-label-sm text-cyan-accent">
                    {activeInspection.engagement} · {activeInspection.matchScore}% Match
                  </span>
                  <StatusBadge
                    label={isJobPostImported(activeInspection) ? 'Imported CSV' : 'Demo Data'}
                    tone={isJobPostImported(activeInspection) ? 'primary' : 'warning'}
                  />
                </div>
                <h3 className="font-headline text-title-lg text-on-surface mt-1">
                  {activeInspection.title}
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {activeInspection.company} · {activeInspection.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectJob(null)}
                aria-label="Close job inspection"
                className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer shrink-0"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Post Content
              </span>
              <p className="font-body text-body-sm text-on-surface bg-surface-container-low border border-outline-variant rounded p-3 leading-relaxed">
                {activeInspection.postSnippet}
              </p>
              {isValidHttpUrl(activeInspection.linkedinUrl) && (
                <a
                  href={activeInspection.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-cyan-accent hover:underline break-all"
                >
                  <Icon name="open_in_new" className="text-[14px] shrink-0" />
                  <span>{activeInspection.linkedinUrl}</span>
                </a>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-sm text-on-surface-variant uppercase">
                Matched Keywords &amp; Rate
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeInspection.keywords.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => setSearchTerm(kw)}
                    className="px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant font-mono text-mono-sm text-on-surface-variant hover:text-cyan-accent hover:border-cyan-accent cursor-pointer"
                  >
                    {kw}
                  </button>
                ))}
              </div>
              <p className="font-mono text-mono-sm text-on-surface mt-1">
                Target Rate: {activeInspection.rateRange || 'Not specified'}
              </p>
            </div>

            <div className="p-3 rounded bg-surface-container-low border border-outline-variant flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                {isJobPostImported(activeInspection) ? 'CSV Recruiter Contact' : 'Extracted Recruiter'}
              </span>
              <span className="font-title text-title-md text-on-surface">
                {activeInspection.recruiterName.trim() || 'Not provided in CSV'}
              </span>
              <span className="font-mono text-mono-sm text-cyan-accent">
                {activeInspection.recruiterEmail.trim() ||
                  (isJobPostImported(activeInspection)
                    ? 'Email not provided in CSV'
                    : 'Click Extract & Queue to enrich email')}
              </span>
            </div>

            <div className="flex items-center gap-2 pt-2">
              {activeInspection.status === 'New Match' ||
              activeInspection.status === 'Extracted' ? (
                isJobPostImported(activeInspection) &&
                (!activeInspection.recruiterEmail.trim() ||
                  !activeInspection.recruiterName.trim()) ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('recruiter-database')}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-lg cursor-pointer"
                  >
                    <Icon name="person_search" className="text-[18px]" />
                    Open Recruiter Database
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleQueueOutreach(activeInspection)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                  >
                    <Icon name="person_add" className="text-[18px]" />
                    Extract &amp; Queue Draft
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('email-automation')}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                >
                  <Icon name="mail" className="text-[18px]" />
                  Open in Email Automation
                </button>
              )}
            </div>
          </aside>
          </>
        )}
      </section>

      <CsvImportModal
        isOpen={showCsvImportModal}
        onClose={() => setShowCsvImportModal(false)}
        existingJobs={store.jobs}
        settings={store.settings}
        monitors={store.monitors}
        onImportCommit={store.importJobsFromCsv}
        onImportSuccess={handleImportSuccess}
      />
    </>
  );
};

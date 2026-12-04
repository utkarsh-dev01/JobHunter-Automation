import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import {
  getActivityStatusTone,
  getJobStatusTone,
  StatusBadge,
} from '../components/StatusBadge';
import { JobHunterStore } from '../hooks/useJobHunterStore';
import { isJobPostImported } from '../lib/csvJobImport';
import { JobPost, JobStatus, NavRoute } from '../types';

interface DashboardViewProps {
  store: JobHunterStore;
  onNavigate: (route: NavRoute) => void;
  onInspectJob: (job: JobPost) => void;
}

type SortField = 'title' | 'company' | 'location' | 'recruiterName' | 'postedTimestamp' | 'status';
type SortDirection = 'asc' | 'desc';

export const DashboardView: React.FC<DashboardViewProps> = ({
  store,
  onNavigate,
  onInspectJob,
}) => {
  const [syncBannerVisible, setSyncBannerVisible] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [tableSearch, setTableSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'All'>('All');
  const [sortField, setSortField] = useState<SortField>('postedTimestamp');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const activeMonitorsCount = store.monitors.filter((m) => m.active).length;

  const handleSync = () => {
    setSyncing(true);
    window.setTimeout(() => {
      store.syncMetrics();
      setSyncing(false);
      setSyncBannerVisible(true);
    }, 550);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'postedTimestamp' ? 'desc' : 'asc');
    }
  };

  const maxValue = Math.max(
    300,
    ...store.chartData.map((d) => Math.ceil(d.totalPosts / 75) * 75)
  );
  const yTicks = [maxValue, (maxValue * 3) / 4, maxValue / 2, maxValue / 4, 0];

  const recentActivities = store.activities.slice(0, 4);

  const recentJobs = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const base =
      q || statusFilter !== 'All' ? store.jobs : store.jobs.slice(0, 4);

    const filtered = base.filter((job) => {
      if (statusFilter !== 'All' && job.status !== statusFilter) return false;
      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        job.recruiterName.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'postedTimestamp') {
        cmp = a.postedTimestamp - b.postedTimestamp;
      } else {
        cmp = a[sortField].localeCompare(b[sortField]);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted.slice(0, 6);
  }, [store.jobs, tableSearch, statusFilter, sortField, sortDir]);

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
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
      {/* Quick Action & Status Header */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-on-surface">
            Recruitment Pipeline Overview
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Real-time metrics for December 3, 2026 across {activeMonitorsCount} active
            LinkedIn keyword monitors.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-on-surface border border-outline hover:border-electric-blue transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
          >
            <Icon
              name="refresh"
              className={`text-[18px] ${syncing ? 'animate-spin' : ''}`}
            />
            <span className="font-label text-label-lg">
              {syncing ? 'Syncing...' : 'Sync Metrics'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('job-search')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="rocket_launch" className="text-[18px]" />
            <span className="font-label text-label-lg">Start New Search</span>
          </button>
        </div>
      </section>

      {/* Success Feedback Banner */}
      {syncBannerVisible && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-success-container border border-success/40 text-on-success-container">
          <div className="flex items-center gap-2.5">
            <Icon name="check_circle" className="text-[18px]" />
            <span className="font-body text-body-sm">
              Pipeline metrics synchronized with LinkedIn &amp; Gmail workers.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSyncBannerVisible(false)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 KPI Statistics Cards */}
      <section
        aria-label="Key statistics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        <article className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-3">
            <h3 className="font-title text-title-md text-on-surface-variant">
              Total Posts Found
            </h3>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary-container text-on-primary-container shrink-0">
              <Icon name="article" className="text-[20px]" />
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-3">
            {syncing ? (
              <div className="h-9 w-24 rounded bg-surface-container-high animate-pulse" />
            ) : (
              <p className="font-display text-display-lg text-on-surface tabular-nums">
                {store.metrics.totalPostsFound.toLocaleString()}
              </p>
            )}
            <StatusBadge
              label={store.metrics.totalPostsDelta}
              tone="success"
              className="tabular-nums"
            />
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Total tracked job posts in Firestore
          </p>
        </article>

        <article className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-3">
            <h3 className="font-title text-title-md text-on-surface-variant">
              Relevant Jobs
            </h3>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-secondary-container text-on-secondary-container shrink-0">
              <Icon name="filter_alt" className="text-[20px]" />
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-3">
            {syncing ? (
              <div className="h-9 w-20 rounded bg-surface-container-high animate-pulse" />
            ) : (
              <p className="font-display text-display-lg text-on-surface tabular-nums">
                {store.metrics.relevantJobs.toLocaleString()}
              </p>
            )}
            <StatusBadge
              label={store.metrics.relevantMatchPct}
              tone="success"
              className="tabular-nums"
            />
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Filtered for C2C, W2, Java &amp; Bench
          </p>
        </article>

        <article className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-3">
            <h3 className="font-title text-title-md text-on-surface-variant">
              Recruiters Extracted
            </h3>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary-container text-on-primary-container shrink-0">
              <Icon name="person_search" className="text-[20px]" />
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-3">
            {syncing ? (
              <div className="h-9 w-20 rounded bg-surface-container-high animate-pulse" />
            ) : (
              <p className="font-display text-display-lg text-on-surface tabular-nums">
                {store.metrics.recruitersExtracted.toLocaleString()}
              </p>
            )}
            <StatusBadge
              label={store.metrics.recruitersVerifiedPct}
              tone="secondary"
              className="tabular-nums"
            />
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Public emails &amp; LinkedIn profiles
          </p>
        </article>

        <article className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col justify-between gap-3 h-full">
          <header className="flex items-center justify-between gap-3">
            <h3 className="font-title text-title-md text-on-surface-variant">
              Emails Sent
            </h3>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-success-container text-on-success-container shrink-0">
              <Icon name="send" className="text-[20px]" />
            </span>
          </header>
          <div className="flex items-baseline justify-between gap-3">
            {syncing ? (
              <div className="h-9 w-20 rounded bg-surface-container-high animate-pulse" />
            ) : (
              <p className="font-display text-display-lg text-on-surface tabular-nums">
                {store.metrics.emailsSent.toLocaleString()}
              </p>
            )}
            <button
              type="button"
              onClick={() => onNavigate('email-automation')}
              className="cursor-pointer"
              title="Open pending email approvals"
            >
              <StatusBadge
                label={`${store.pendingEmailCount} pending`}
                tone={store.pendingEmailCount > 0 ? 'warning' : 'success'}
                className="tabular-nums hover:opacity-90"
              />
            </button>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            {store.metrics.deliveryRatePct}
          </p>
        </article>
      </section>

      {/* Chart + Recent Automation Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <article className="lg:col-span-2 bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col justify-between gap-4 relative">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-title text-title-lg text-on-surface">
                Job Discovery Activity
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Posts discovered vs. relevant opportunities extracted (Last 7 days)
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-sm bg-electric-blue" aria-hidden="true" />
                Total Posts
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-variant">
                <span className="w-2.5 h-2.5 rounded-sm bg-cyan-accent" aria-hidden="true" />
                Relevant Jobs
              </span>
            </div>
          </header>

          <div className="w-full pt-2 relative">
            {hoveredDayIndex !== null && store.chartData[hoveredDayIndex] && (
              <div className="absolute right-4 top-0 z-10 bg-surface-container-low border border-outline rounded px-3 py-2 shadow-lg pointer-events-none">
                <div className="font-title text-title-md text-on-surface">
                  {store.chartData[hoveredDayIndex].date}
                </div>
                <div className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  Total:{' '}
                  <span className="text-electric-blue font-semibold">
                    {store.chartData[hoveredDayIndex].totalPosts}
                  </span>{' '}
                  · Relevant:{' '}
                  <span className="text-cyan-accent font-semibold">
                    {store.chartData[hoveredDayIndex].relevantJobs}
                  </span>
                </div>
              </div>
            )}

            <svg
              viewBox="0 0 680 230"
              className="w-full h-56 overflow-visible"
              role="img"
              aria-label="7-day Job Discovery Activity chart"
            >
              {yTicks.map((val, idx) => {
                const y = 20 + idx * 45;
                return (
                  <g key={val}>
                    <line
                      x1="40"
                      y1={y}
                      x2="660"
                      y2={y}
                      stroke={idx === yTicks.length - 1 ? '#334155' : '#1E293B'}
                      strokeWidth="1"
                    />
                    <text
                      x="30"
                      y={y + 4}
                      textAnchor="end"
                      fill="#94A3B8"
                      fontSize="11"
                      fontFamily="Inter, sans-serif"
                    >
                      {Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {store.chartData.map((day, i) => {
                const baseX = 72 + i * 88;
                const chartHeight = 180;
                const totalH = Math.max(4, Math.round((day.totalPosts / maxValue) * chartHeight));
                const relevantH = Math.max(
                  4,
                  Math.round((day.relevantJobs / maxValue) * chartHeight)
                );
                const totalY = 200 - totalH;
                const relevantY = 200 - relevantH;
                const isLast = i === store.chartData.length - 1;
                const isHovered = hoveredDayIndex === i;

                return (
                  <g
                    key={day.date}
                    onMouseEnter={() => setHoveredDayIndex(i)}
                    onMouseLeave={() => setHoveredDayIndex(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={baseX - 8}
                      y={16}
                      width="64"
                      height="184"
                      rx="4"
                      fill={isHovered ? 'rgba(59, 130, 246, 0.08)' : 'transparent'}
                    />
                    <rect
                      x={baseX}
                      y={totalY}
                      width="22"
                      height={totalH}
                      rx="4"
                      fill={isHovered ? '#60A5FA' : '#3B82F6'}
                    />
                    <rect
                      x={baseX + 26}
                      y={relevantY}
                      width="22"
                      height={relevantH}
                      rx="4"
                      fill={isHovered ? '#22D3EE' : '#06B6D4'}
                    />
                    <text
                      x={baseX + 24}
                      y="220"
                      textAnchor="middle"
                      fill={isLast || isHovered ? '#F8FAFC' : '#94A3B8'}
                      fontWeight={isLast || isHovered ? '600' : '400'}
                      fontSize="11"
                      fontFamily="Inter, sans-serif"
                    >
                      {day.date}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </article>

        <article className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col justify-between gap-4">
          <header className="flex items-center justify-between gap-2">
            <h3 className="font-title text-title-lg text-on-surface">
              Recent Automation Activity
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('activity-log')}
              className="font-label text-label-sm text-cyan-accent hover:underline shrink-0 cursor-pointer"
            >
              View all
            </button>
          </header>

          <ul className="flex flex-col gap-3">
            {recentActivities.map((act) => (
              <li
                key={act.id}
                className="p-3 rounded bg-surface-container-low border border-outline-variant flex items-start justify-between gap-3"
              >
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="font-title text-title-md text-on-surface truncate">
                    {act.title}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant truncate">
                    {act.description}
                  </span>
                  <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                    {act.timeAgo}
                  </span>
                </div>
                <StatusBadge label={act.status} tone={getActivityStatusTone(act.status)} />
              </li>
            ))}
          </ul>
        </article>
      </section>

      {/* Recent Job Posts Table with Filtering & Sorting */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="font-title text-title-lg text-on-surface">Recent Job Posts</h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Latest relevant opportunities matched from LinkedIn
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Icon
                name="search"
                className="text-[16px] text-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="text"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Quick filter jobs..."
                aria-label="Filter recent job posts"
                className="pl-8 pr-3 py-1.5 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue w-48"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as JobStatus | 'All')}
              aria-label="Filter recent job posts by status"
              className="px-2.5 py-1.5 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-sm focus:outline-none focus:border-electric-blue"
            >
              <option value="All">All Statuses</option>
              <option value="Extracted">Extracted</option>
              <option value="Pending Email">Pending Email</option>
              <option value="Email Sent">Email Sent</option>
              <option value="New Match">New Match</option>
            </select>
            <button
              type="button"
              onClick={() => onNavigate('job-search')}
              className="font-label text-label-lg text-electric-blue hover:underline cursor-pointer shrink-0 ml-1"
            >
              Open Job Search
            </button>
          </div>
        </div>

        <div className="bg-card-surface border border-outline-variant rounded-md overflow-hidden">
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
                      onClick={() => handleSort('location')}
                      className="inline-flex items-center gap-1 font-label text-label-sm uppercase hover:text-on-surface cursor-pointer"
                    >
                      Location {renderSortIcon('location')}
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
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {recentJobs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center">
                      <p className="font-title text-title-md text-on-surface">
                        No recent jobs match your filter
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTableSearch('');
                          setStatusFilter('All');
                        }}
                        className="mt-2 font-label text-label-sm text-cyan-accent underline cursor-pointer"
                      >
                        Reset table filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  recentJobs.map((job) => {
                    const isImported = isJobPostImported(job);
                    return (
                      <tr
                        key={job.id}
                        onClick={() => onInspectJob(job)}
                        className="hover:bg-surface-container-high transition-colors duration-150 cursor-pointer"
                      >
                        <td className="px-4 py-3.5 text-on-surface">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-title text-title-md">{job.title}</span>
                            <StatusBadge
                              label={isImported ? 'Imported CSV' : 'Demo Data'}
                              tone={isImported ? 'primary' : 'warning'}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-on-surface-variant">
                          <span className="font-body text-body-sm">{job.company}</span>
                        </td>
                        <td className="px-4 py-3.5 text-on-surface-variant">
                          <span className="font-body text-body-sm">{job.location}</span>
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
                        <td className="px-4 py-3.5 text-on-surface-variant tabular-nums">
                          <span className="font-body text-body-sm">{job.postedAgo}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge label={job.status} tone={getJobStatusTone(job.status)} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
};

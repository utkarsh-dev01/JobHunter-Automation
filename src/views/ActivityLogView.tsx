import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { getActivityStatusTone, StatusBadge } from '../components/StatusBadge';
import { JobHunterStore } from '../hooks/useJobHunterStore';
import { ActivityCategory, ActivityStatus, NavRoute } from '../types';

interface ActivityLogViewProps {
  store: JobHunterStore;
  onNavigate: (route: NavRoute) => void;
}

export const ActivityLogView: React.FC<ActivityLogViewProps> = ({
  store,
  onNavigate,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ActivityCategory | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<ActivityStatus | 'All'>('All');
  const [refreshing, setRefreshing] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const hasActiveFilters =
    searchTerm.trim() !== '' || categoryFilter !== 'All' || statusFilter !== 'All';

  const resetFilters = () => {
    setSearchTerm('');
    setCategoryFilter('All');
    setStatusFilter('All');
  };

  const filteredActivities = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return store.activities.filter((act) => {
      if (categoryFilter !== 'All' && act.category !== categoryFilter) return false;
      if (statusFilter !== 'All' && act.status !== statusFilter) return false;
      if (!q) return true;
      return (
        act.title.toLowerCase().includes(q) ||
        act.description.toLowerCase().includes(q) ||
        act.worker.toLowerCase().includes(q)
      );
    });
  }, [store.activities, searchTerm, categoryFilter, statusFilter]);

  const handleRefresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      setRefreshing(false);
      setBannerMsg('Activity log refreshed from local demo workers.');
    }, 450);
  };

  const handleExportLogs = () => {
    const header = [
      'Timestamp',
      'Event',
      'Category',
      'Worker',
      'Details',
      'Processed',
      'Status',
    ];
    const rows = filteredActivities.map((a) => [
      a.timestamp,
      a.title,
      a.category,
      a.worker,
      a.description,
      a.itemsProcessed,
      a.status,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'jobhunter_activity_log.csv';
    link.click();
    URL.revokeObjectURL(url);
    setBannerMsg(`Exported ${filteredActivities.length} activity log entries.`);
  };

  return (
    <>
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-on-surface">
            Automation Execution Log
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Complete audit history of LinkedIn keyword scans, recruiter enrichment, and outreach dispatches.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-on-surface border border-outline hover:border-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
          >
            <Icon
              name="refresh"
              className={`text-[18px] ${refreshing ? 'animate-spin' : ''}`}
            />
            <span className="font-label text-label-lg">
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportLogs}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-on-surface border border-outline hover:border-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="download" className="text-[18px]" />
            <span className="font-label text-label-lg">Export Logs</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('email-automation')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="mail" className="text-[18px]" />
            <span className="font-label text-label-lg">Review Pending Queue</span>
          </button>
        </div>
      </section>

      {bannerMsg && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-success-container border border-success/40 text-on-success-container">
          <div className="flex items-center gap-2.5">
            <Icon name="check_circle" className="text-[18px]" />
            <span className="font-body text-body-sm">{bannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <section className="bg-card-surface border border-outline-variant rounded-md p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Icon
            name="search"
            className="text-[18px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter logs by event, description, or worker..."
            className="w-full pl-9 pr-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ActivityCategory | 'All')}
            aria-label="Filter by category"
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
          >
            <option value="All">All Categories</option>
            <option value="LinkedIn Scan">LinkedIn Scan</option>
            <option value="Extraction">Extraction</option>
            <option value="Outreach">Outreach</option>
            <option value="System">System</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ActivityStatus | 'All')}
            aria-label="Filter by status"
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
          >
            <option value="All">All Statuses</option>
            <option value="Success">Success</option>
            <option value="Pending">Pending</option>
            <option value="Failed">Failed</option>
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-3 py-2 rounded bg-surface-container-high border border-outline text-cyan-accent hover:text-on-surface font-label text-label-sm cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </section>

      {/* Activity Table */}
      <section className="bg-card-surface border border-outline-variant rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-3 text-on-surface-variant">
                  <span className="font-label text-label-sm uppercase">Timestamp</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant">
                  <span className="font-label text-label-sm uppercase">Event</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant">
                  <span className="font-label text-label-sm uppercase">Category</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant">
                  <span className="font-label text-label-sm uppercase">Details</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant">
                  <span className="font-label text-label-sm uppercase">Processed</span>
                </th>
                <th scope="col" className="px-4 py-3 text-on-surface-variant">
                  <span className="font-label text-label-sm uppercase">Status</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {refreshing ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={`act-skel-${idx}`}>
                    <td colSpan={6} className="px-4 py-4">
                      <div className="h-5 bg-surface-container-high rounded animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredActivities.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <Icon
                      name="history_toggle_off"
                      className="text-[32px] text-on-surface-variant mb-2"
                    />
                    <p className="font-title text-title-md text-on-surface">
                      No activity entries match your filters
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">
                      Adjust your category or status filters to view execution events.
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-4 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredActivities.map((act) => (
                  <tr
                    key={act.id}
                    className="hover:bg-surface-container-high transition-colors duration-150"
                  >
                    <td className="px-4 py-3.5 font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                      {act.timestamp}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col">
                        <span className="font-title text-title-md text-on-surface">
                          {act.title}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface-variant">
                          {act.worker}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-on-surface-variant font-body text-body-sm whitespace-nowrap">
                      {act.category}
                    </td>
                    <td className="px-4 py-3.5 text-on-surface font-body text-body-sm">
                      {act.description}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-mono-sm text-cyan-accent tabular-nums whitespace-nowrap">
                      {act.itemsProcessed}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge
                        label={act.status}
                        tone={getActivityStatusTone(act.status)}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
};

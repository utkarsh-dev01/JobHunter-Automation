import React, { useState } from 'react';
import { Icon } from '../components/Icon';
import { LinkedInLogo } from '../components/LinkedInLogo';
import { StatusBadge } from '../components/StatusBadge';
import { JobHunterStore } from '../hooks/useJobHunterStore';
import {
  VALIDATION_LIMITS,
  validateExcludedKeyword,
  validateSettingsInput,
} from '../lib/validation';
import { AppSettings, EngagementType } from '../types';

interface SettingsViewProps {
  store: JobHunterStore;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ store }) => {
  const { settings } = store;
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [exclusionError, setExclusionError] = useState<string | null>(null);
  const [newExclusion, setNewExclusion] = useState('');
  const [resetting, setResetting] = useState(false);

  const applySettingsPatch = (patch: Partial<AppSettings>) => {
    const res = store.updateSettings(patch);
    if (!res.ok) {
      setSavedBanner(null);
      setErrorBanner(res.error ?? 'Invalid settings value.');
    } else {
      setErrorBanner(null);
    }
    return res.ok;
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await store.resetDemoData();
      setSavedBanner('Workspace reset to default seeded pipeline metrics.');
    } finally {
      setResetting(false);
    }
  };

  const handleToggleEngagement = (type: EngagementType) => {
    const exists = settings.targetEngagements.includes(type);
    const updated = exists
      ? settings.targetEngagements.filter((t) => t !== type)
      : [...settings.targetEngagements, type];
    applySettingsPatch({ targetEngagements: updated });
  };

  const handleAddExclusion = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateExcludedKeyword(newExclusion, settings.excludedKeywords);
    if (!check.valid) {
      setExclusionError(check.error);
      return;
    }
    const val = newExclusion.trim();
    setExclusionError(null);
    applySettingsPatch({
      excludedKeywords: [...settings.excludedKeywords, val],
    });
    setNewExclusion('');
  };

  const handleRemoveExclusion = (kw: string) => {
    setExclusionError(null);
    applySettingsPatch({
      excludedKeywords: settings.excludedKeywords.filter((item) => item !== kw),
    });
  };

  return (
    <>
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-on-surface">
            Automation &amp; Outreach Settings
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Configure LinkedIn scan cadence, Gmail outreach limits, exclusion rules, and sender profile.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={resetting}
            onClick={handleResetDemo}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-on-surface-variant border border-outline hover:text-on-surface transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
          >
            <Icon
              name={resetting ? 'progress_activity' : 'restart_alt'}
              className={`text-[18px] ${resetting ? 'animate-spin' : ''}`}
            />
            <span className="font-label text-label-lg">
              {resetting ? 'Resetting...' : 'Reset Demo Data'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              const check = validateSettingsInput(settings);
              if (!check.valid) {
                setSavedBanner(null);
                setErrorBanner(check.error);
                return;
              }
              setErrorBanner(null);
              setSavedBanner('All automation preferences saved.');
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="save" className="text-[18px]" />
            <span className="font-label text-label-lg">Save Settings</span>
          </button>
        </div>
      </section>

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-error-container border border-error/40 text-on-error-container"
        >
          <div className="flex items-center gap-2.5">
            <Icon name="error" className="text-[18px]" />
            <span className="font-body text-body-sm">{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {savedBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-success-container border border-success/40 text-on-success-container">
          <div className="flex items-center gap-2.5">
            <Icon name="check_circle" className="text-[18px]" />
            <span className="font-body text-body-sm">{savedBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedBanner(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Automation Schedule & Quotas */}
        <section className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4">
          <header className="pb-3 border-b border-outline-variant">
            <h3 className="font-title text-title-lg text-on-surface">
              Scanner Cadence &amp; Safety Quotas
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Control worker scan frequency and daily outreach throttling.
            </p>
          </header>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <span className="font-title text-title-md text-on-surface block">
                Enable Scheduled LinkedIn Scans
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Automatically poll active keyword monitors on schedule
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.autoScanEnabled}
              onChange={(e) => applySettingsPatch({ autoScanEnabled: e.target.checked })}
              className="w-5 h-5 rounded accent-primary cursor-pointer"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-on-surface-variant">
                Auto-Scan Interval
              </label>
              <select
                value={settings.autoScanIntervalMinutes}
                onChange={(e) =>
                  applySettingsPatch({
                    autoScanIntervalMinutes: Number(e.target.value),
                  })
                }
                className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
              >
                <option value={15}>Every 15 minutes</option>
                <option value={30}>Every 30 minutes</option>
                <option value={60}>Every 60 minutes</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-on-surface-variant">
                Daily Gmail Outreach Cap ({settings.dailyEmailLimit}/day)
              </label>
              <input
                type="range"
                min={20}
                max={250}
                step={10}
                value={settings.dailyEmailLimit}
                onChange={(e) =>
                  applySettingsPatch({ dailyEmailLimit: Number(e.target.value) })
                }
                className="w-full accent-primary cursor-pointer mt-2"
              />
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer pt-2 border-t border-outline-variant">
            <div>
              <span className="font-title text-title-md text-on-surface block">
                Auto-Extract Recruiter Contacts
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Enrich work emails &amp; LinkedIn URLs from newly matched posts
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.autoExtractRecruiters}
              onChange={(e) =>
                applySettingsPatch({ autoExtractRecruiters: e.target.checked })
              }
              className="w-5 h-5 rounded accent-primary cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <span className="font-title text-title-md text-on-surface block">
                Require Manual Approval Before Sending
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Hold generated pitches in Email Automation pending queue
              </span>
            </div>
            <input
              type="checkbox"
              checked={settings.requireManualApproval}
              onChange={(e) =>
                applySettingsPatch({ requireManualApproval: e.target.checked })
              }
              className="w-5 h-5 rounded accent-primary cursor-pointer"
            />
          </label>
        </section>

        {/* Sender Profile & Working Hours */}
        <section className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4">
          <header className="pb-3 border-b border-outline-variant">
            <h3 className="font-title text-title-lg text-on-surface">
              Sender Identity &amp; Dispatch Window
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Active Gmail account signature and business hours for outbound emails.
            </p>
          </header>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-on-surface-variant">
                Sender Display Name
              </label>
              <input
                type="text"
                value={settings.senderName}
                maxLength={VALIDATION_LIMITS.SETTINGS_SENDER_NAME_MAX}
                onChange={(e) => applySettingsPatch({ senderName: e.target.value })}
                className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-on-surface-variant">
                Connected Gmail Address
              </label>
              <input
                type="email"
                value={settings.senderEmail}
                maxLength={VALIDATION_LIMITS.SETTINGS_SENDER_EMAIL_MAX}
                onChange={(e) => applySettingsPatch({ senderEmail: e.target.value })}
                className="px-3 py-2 rounded bg-surface-container-low border border-outline font-mono text-mono-sm text-cyan-accent focus:outline-none focus:border-electric-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-on-surface-variant">
                Window Start (CST)
              </label>
              <input
                type="time"
                value={settings.workingHoursStart}
                onChange={(e) =>
                  applySettingsPatch({ workingHoursStart: e.target.value })
                }
                className="px-3 py-2 rounded bg-surface-container-low border border-outline font-mono text-mono-sm text-on-surface focus:outline-none focus:border-electric-blue"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="font-label text-label-sm text-on-surface-variant">
                Window End (CST)
              </label>
              <input
                type="time"
                value={settings.workingHoursEnd}
                onChange={(e) =>
                  applySettingsPatch({ workingHoursEnd: e.target.value })
                }
                className="px-3 py-2 rounded bg-surface-container-low border border-outline font-mono text-mono-sm text-on-surface focus:outline-none focus:border-electric-blue"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="font-label text-label-sm text-on-surface-variant">
              Default Email Signature
            </label>
            <textarea
              rows={4}
              value={settings.senderSignature}
              maxLength={VALIDATION_LIMITS.SETTINGS_SIGNATURE_MAX}
              onChange={(e) => applySettingsPatch({ senderSignature: e.target.value })}
              className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
            />
          </div>
        </section>

        {/* Target Contract Types & Exclusions */}
        <section className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4 lg:col-span-2">
          <header className="pb-3 border-b border-outline-variant">
            <h3 className="font-title text-title-lg text-on-surface">
              Relevance Filtering &amp; Exclusion Rules
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Specify eligible contract types and negative keywords excluded from Job Search matches.
            </p>
          </header>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-label text-label-lg text-on-surface-variant mr-2">
              Target Engagements:
            </span>
            {(['C2C', 'W2', 'Hotlist', 'Full-time'] as EngagementType[]).map((type) => {
              const active = settings.targetEngagements.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleToggleEngagement(type)}
                  className={`px-3 py-1.5 rounded font-label text-label-sm border transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                      : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <span className="font-label text-label-sm text-on-surface-variant">
              Excluded Post Keywords
            </span>
            <div className="flex flex-wrap gap-2">
              {settings.excludedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface"
                >
                  <span>{kw}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveExclusion(kw)}
                    aria-label={`Remove ${kw}`}
                    className="text-on-surface-variant hover:text-error cursor-pointer"
                  >
                    <Icon name="close" className="text-[14px]" />
                  </button>
                </span>
              ))}
            </div>
            <form onSubmit={handleAddExclusion} noValidate className="flex gap-2 max-w-md mt-2">
              <input
                type="text"
                value={newExclusion}
                maxLength={VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORD_LEN_MAX}
                onChange={(e) => {
                  setNewExclusion(e.target.value);
                  if (exclusionError) setExclusionError(null);
                }}
                placeholder="Add exclusion term (e.g. No C2C)"
                className="flex-1 px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-lg cursor-pointer"
              >
                Add Term
              </button>
            </form>
            {exclusionError && (
              <p role="alert" className="font-body text-body-sm text-error mt-1">
                {exclusionError}
              </p>
            )}
          </div>
        </section>

        {/* LinkedIn Integration (Demo Mode) */}
        <section className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4 lg:col-span-2">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-md bg-surface-container-low border border-outline-variant flex items-center justify-center shrink-0">
                <LinkedInLogo className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-title text-title-lg text-on-surface">
                    LinkedIn Integration
                  </h3>
                  <StatusBadge label="Demo Mode" tone="warning" />
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Simulated LinkedIn connectivity for testing job discovery and explicit recruiter extraction workflows.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <StatusBadge
                label={
                  store.linkedinDemoConnected
                    ? 'Demo Mode · Connected'
                    : 'Demo Mode · Disconnected'
                }
                tone={store.linkedinDemoConnected ? 'success' : 'neutral'}
              />
            </div>
          </header>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-md bg-surface-container-low border border-outline-variant">
            <div className="flex flex-col gap-1">
              <span className="font-title text-title-md text-on-surface">
                {store.linkedinDemoConnected
                  ? 'LinkedIn Demo Mode is active'
                  : 'LinkedIn Demo Mode is disconnected'}
              </span>
              <p className="font-body text-body-sm text-on-surface-variant">
                {store.linkedinDemoConnected
                  ? `Simulated demo feed enabled${
                      store.linkedinDemoConnectedAt
                        ? ` (${new Date(store.linkedinDemoConnectedAt).toLocaleString()})`
                        : ''
                    }. No real LinkedIn account is connected, and no passwords or scraping are used.`
                  : 'Connect Demo Mode to test the simulated LinkedIn Job Search feed in Job Search. No LinkedIn password or live account credentials are requested.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={store.linkedinDemoConnected}
                onClick={() => {
                  store.connectLinkedInDemo();
                  setErrorBanner(null);
                  setSavedBanner(
                    'LinkedIn Demo Mode connected. You can now run simulated searches on the Job Search page.'
                  );
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Icon name="link" className="text-[18px]" />
                <span>Connect Demo</span>
              </button>
              <button
                type="button"
                disabled={!store.linkedinDemoConnected}
                onClick={() => {
                  store.disconnectLinkedInDemo();
                  setErrorBanner(null);
                  setSavedBanner('LinkedIn Demo Mode disconnected.');
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface hover:border-error hover:text-error font-label text-label-lg cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Icon name="link_off" className="text-[18px]" />
                <span>Disconnect</span>
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded bg-surface-container-low/70 border border-outline-variant text-on-surface-variant">
            <Icon name="info" className="text-[16px] text-cyan-accent mt-0.5 shrink-0" />
            <p className="font-body text-body-sm">
              Demo Mode never collects LinkedIn passwords, never uses LinkedIn OAuth, and never accesses live LinkedIn data. For real job posts, use CSV Import on the Job Search page.
            </p>
          </div>
        </section>
      </div>
    </>
  );
};

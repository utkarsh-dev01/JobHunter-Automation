import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { StatusBadge } from '../components/StatusBadge';
import { JobHunterStore } from '../hooks/useJobHunterStore';
import {
  VALIDATION_LIMITS,
  validateEmailDraftFields,
  validateEmailTemplateInput,
  validateRejectionReason,
} from '../lib/validation';
import { EmailStatus } from '../types';

interface EmailAutomationViewProps {
  store: JobHunterStore;
}

type EmailTab = 'Pending' | 'Sent' | 'Bounced' | 'Rejected' | 'Templates';

export const EmailAutomationView: React.FC<EmailAutomationViewProps> = ({ store }) => {
  const [activeTab, setActiveTab] = useState<EmailTab>('Pending');
  const [selectedEmailId, setSelectedEmailId] = useState<string | null>(
    () => store.emails.find((e) => e.status === 'Pending')?.id ?? null
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    () => store.templates[0]?.id ?? ''
  );
  const [previewSampleIndex, setPreviewSampleIndex] = useState(0);
  const [dispatching, setDispatching] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [newTemplateError, setNewTemplateError] = useState<string | null>(null);
  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplCategory, setNewTplCategory] = useState('C2C Outreach');
  const [rejectReasonInput, setRejectReasonInput] = useState('');

  const pendingEmails = useMemo(
    () => store.emails.filter((e) => e.status === 'Pending'),
    [store.emails]
  );
  const sentEmails = useMemo(
    () => store.emails.filter((e) => e.status === 'Sent'),
    [store.emails]
  );
  const bouncedEmails = useMemo(
    () => store.emails.filter((e) => e.status === 'Bounced'),
    [store.emails]
  );
  const rejectedEmails = useMemo(
    () => store.emails.filter((e) => e.status === 'Rejected'),
    [store.emails]
  );

  const tabList: EmailStatus[] = ['Pending', 'Sent', 'Bounced', 'Rejected'];
  const currentEmails =
    activeTab === 'Pending'
      ? pendingEmails
      : activeTab === 'Sent'
      ? sentEmails
      : activeTab === 'Bounced'
      ? bouncedEmails
      : activeTab === 'Rejected'
      ? rejectedEmails
      : [];

  const activeDraft =
    currentEmails.find((e) => e.id === selectedEmailId) ?? currentEmails[0] ?? null;

  const activeTemplate =
    store.templates.find((t) => t.id === selectedTemplateId) ?? store.templates[0] ?? null;

  const samplePreviews = [
    {
      recruiterName: 'Priya Nair',
      company: 'Apex Cloud Systems',
      jobTitle: 'Senior Java Developer (C2C)',
      recruiterEmail: 'priya.nair@apexcloudsys.com',
    },
    {
      recruiterName: 'Marcus Vance',
      company: 'Meridian FinTech',
      jobTitle: 'Lead Java Microservices Engineer (W2)',
      recruiterEmail: 'mvance@meridianfintech.io',
    },
    {
      recruiterName: 'Elena Rostova',
      company: 'Vanguard Talent Group',
      jobTitle: 'Bench Sales Account Executive',
      recruiterEmail: 'elena@vanguardtalent.com',
    },
  ];
  const activeSample = samplePreviews[previewSampleIndex] ?? samplePreviews[0];

  const renderInterpolated = (text: string) =>
    text
      .replace(/\{\{recruiter_name\}\}/g, activeSample.recruiterName)
      .replace(/\{\{job_title\}\}/g, activeSample.jobTitle)
      .replace(/\{\{company\}\}/g, activeSample.company);

  const handleApplyTemplate = (templateId: string) => {
    if (!activeDraft) return;
    const tpl = store.templates.find((t) => t.id === templateId);
    if (!tpl) return;
    const subject = tpl.subject
      .replace(/\{\{recruiter_name\}\}/g, activeDraft.recruiterName)
      .replace(/\{\{job_title\}\}/g, activeDraft.jobTitle)
      .replace(/\{\{company\}\}/g, activeDraft.company);
    const body = tpl.body
      .replace(/\{\{recruiter_name\}\}/g, activeDraft.recruiterName)
      .replace(/\{\{job_title\}\}/g, activeDraft.jobTitle)
      .replace(/\{\{company\}\}/g, activeDraft.company);
    const res = store.updateEmailDraft(activeDraft.id, {
      templateName: tpl.name,
      subject,
      body,
    });
    if (!res.ok) {
      setDraftError(res.error ?? 'Applied template exceeds allowed email length.');
      return;
    }
    setDraftError(null);
    setStatusBanner(`Applied template "${tpl.name}" to draft.`);
  };

  const handleApproveSingle = (id: string, recipient: string) => {
    const target = store.emails.find((e) => e.id === id);
    if (target) {
      const check = validateEmailDraftFields({
        recruiterEmail: target.recruiterEmail,
        subject: target.subject,
        body: target.body,
        templateName: target.templateName,
      });
      if (!check.valid) {
        setSelectedEmailId(id);
        setDraftError(check.error);
        return;
      }
    }
    setDraftError(null);
    setDispatching(true);
    window.setTimeout(() => {
      const res = store.approveAndSendEmail(id);
      setDispatching(false);
      if (!res.ok) {
        setDraftError(res.error ?? 'Unable to approve email draft.');
        return;
      }
      setStatusBanner(`Email approved and queued in demo Sent History for ${recipient}.`);
      const nextPending = pendingEmails.find((e) => e.id !== id);
      setSelectedEmailId(nextPending?.id ?? null);
    }, 400);
  };

  const handleRejectSingle = (id: string, recipient: string) => {
    const reasonCheck = validateRejectionReason(rejectReasonInput);
    if (!reasonCheck.valid) {
      setDraftError(reasonCheck.error);
      return;
    }
    const res = store.rejectEmailDraft(id, rejectReasonInput);
    if (!res.ok) {
      setDraftError(res.error ?? 'Unable to reject email draft.');
      return;
    }
    setDraftError(null);
    setRejectReasonInput('');
    setStatusBanner(`Rejected outreach draft for ${recipient}.`);
    const nextPending = pendingEmails.find((e) => e.id !== id);
    setSelectedEmailId(nextPending?.id ?? null);
  };

  const handleApproveAll = () => {
    const count = pendingEmails.length;
    if (count === 0) return;
    for (const mail of pendingEmails) {
      const check = validateEmailDraftFields({
        recruiterEmail: mail.recruiterEmail,
        subject: mail.subject,
        body: mail.body,
        templateName: mail.templateName,
      });
      if (!check.valid) {
        setSelectedEmailId(mail.id);
        setDraftError(
          `Cannot send draft to ${mail.recruiterName} (${mail.company}): ${check.error}`
        );
        return;
      }
    }
    setDraftError(null);
    setDispatching(true);
    window.setTimeout(() => {
      const res = store.approveAllPendingEmails();
      setDispatching(false);
      if (!res.ok) {
        setDraftError(res.error ?? 'Unable to approve all pending emails.');
        return;
      }
      setStatusBanner(`${count} outreach emails approved and moved to Sent History.`);
      setSelectedEmailId(null);
    }, 550);
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const draftTemplate = {
      name: newTplName.trim(),
      category: newTplCategory.trim() || 'Custom',
      subject: 'Qualified Consultant for {{job_title}} — {{company}}',
      body: `Hi {{recruiter_name}},\n\nI noticed your opening for {{job_title}} at {{company}}. Let's connect to share a strong matching profile.\n\nBest regards,\n${store.settings.senderName}`,
    };
    const check = validateEmailTemplateInput(draftTemplate);
    if (!check.valid) {
      setNewTemplateError(check.error);
      return;
    }
    try {
      const created = store.createTemplate(draftTemplate);
      setNewTemplateError(null);
      setTemplateError(null);
      setSelectedTemplateId(created.id);
      setNewTplName('');
      setShowNewTemplate(false);
      setStatusBanner(`Created new email template "${created.name}".`);
    } catch (err) {
      setNewTemplateError(
        err instanceof Error ? err.message : 'Unable to create email template.'
      );
    }
  };

  const getTabCount = (tab: EmailStatus) => {
    if (tab === 'Pending') return pendingEmails.length;
    if (tab === 'Sent') return sentEmails.length;
    if (tab === 'Bounced') return bouncedEmails.length;
    return rejectedEmails.length;
  };

  return (
    <>
      {/* Header Row */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-on-surface">
            Outreach Queue &amp; Template Studio
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Approve or reject pending drafts, review delivery history, and edit live-previewed outreach templates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {pendingEmails.length > 0 && activeTab === 'Pending' && (
            <button
              type="button"
              onClick={handleApproveAll}
              disabled={dispatching}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
            >
              <Icon
                name={dispatching ? 'progress_activity' : 'send'}
                className={`text-[18px] ${dispatching ? 'animate-spin' : ''}`}
              />
              <span className="font-label text-label-lg tabular-nums">
                {dispatching
                  ? 'Dispatching...'
                  : `Approve & Send All (${pendingEmails.length})`}
              </span>
            </button>
          )}
        </div>
      </section>

      {statusBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-success-container border border-success/40 text-on-success-container">
          <div className="flex items-center gap-2.5">
            <Icon name="check_circle" className="text-[18px]" />
            <span className="font-body text-body-sm">{statusBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant pb-3">
        {tabList.map((tab) => {
          const count = getTabCount(tab);
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setActiveTab(tab);
                setSelectedEmailId(null);
                setDraftError(null);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded font-label text-label-lg transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-primary-container/60 text-on-primary-container border border-electric-blue/40'
                  : 'bg-surface-container-low text-on-surface-variant border border-outline-variant hover:text-on-surface'
              }`}
            >
              <span>
                {tab === 'Pending'
                  ? 'Pending Approval'
                  : tab === 'Sent'
                  ? 'Sent History'
                  : tab === 'Bounced'
                  ? 'Bounced / Retry'
                  : 'Rejected'}
              </span>
              <span className="font-mono text-mono-sm tabular-nums opacity-85">({count})</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setActiveTab('Templates');
            setDraftError(null);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded font-label text-label-lg transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'Templates'
              ? 'bg-primary-container/60 text-on-primary-container border border-electric-blue/40'
              : 'bg-surface-container-low text-on-surface-variant border border-outline-variant hover:text-on-surface'
          }`}
        >
          <span>Email Templates &amp; Preview</span>
          <span className="font-mono text-mono-sm tabular-nums opacity-85">
            ({store.templates.length})
          </span>
        </button>
      </div>

      {/* Queue / History / Bounced / Rejected Split View */}
      {activeTab !== 'Templates' ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Queue List */}
          <div className="lg:col-span-5 bg-card-surface border border-outline-variant rounded-md overflow-hidden">
            {currentEmails.length === 0 ? (
              <div className="p-10 text-center">
                <Icon
                  name={activeTab === 'Pending' ? 'mark_email_read' : 'inbox'}
                  className="text-[32px] text-on-surface-variant mb-2"
                />
                <p className="font-title text-title-md text-on-surface">
                  {activeTab === 'Pending'
                    ? 'Pending approval queue is empty'
                    : `No ${activeTab.toLowerCase()} emails`}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  Queue new outreach drafts from Job Search or Recruiter Database.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-outline-variant max-h-[640px] overflow-y-auto">
                {currentEmails.map((email) => {
                  const isSelected = activeDraft?.id === email.id;
                  return (
                    <li key={email.id}>
                      <div
                        onClick={() => {
                          setSelectedEmailId(email.id);
                          setDraftError(null);
                        }}
                        className={`p-4 flex flex-col gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-primary-container/25'
                            : 'hover:bg-surface-container-high'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title text-title-md text-on-surface truncate">
                            {email.recruiterName} · {email.company}
                          </span>
                          <StatusBadge
                            label={email.status}
                            tone={
                              email.status === 'Sent'
                                ? 'success'
                                : email.status === 'Pending'
                                ? 'warning'
                                : 'error'
                            }
                          />
                        </div>
                        <span className="font-body text-body-sm text-on-surface truncate">
                          {email.jobTitle}
                        </span>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-mono-sm text-cyan-accent truncate">
                            {email.recruiterEmail}
                          </span>
                          <span className="font-label text-label-sm text-on-surface-variant tabular-nums shrink-0">
                            {email.timestampLabel}
                          </span>
                        </div>

                        {email.status === 'Pending' && (
                          <div
                            className="flex items-center gap-2 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                handleApproveSingle(email.id, email.recruiterEmail)
                              }
                              className="px-2.5 py-1 rounded bg-success-container text-on-success-container hover:opacity-90 font-label text-label-sm cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleRejectSingle(email.id, email.recruiterEmail)
                              }
                              className="px-2.5 py-1 rounded bg-error-container text-on-error-container hover:opacity-90 font-label text-label-sm cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Right Compose / Detail Pane */}
          <div className="lg:col-span-7 bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4">
            {activeDraft ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-outline-variant">
                  <div>
                    <h3 className="font-headline text-title-lg text-on-surface">
                      {activeDraft.recruiterName} — {activeDraft.company}
                    </h3>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Role: {activeDraft.jobTitle}
                    </p>
                  </div>
                  {(activeDraft.status === 'Pending' || activeDraft.status === 'Bounced') && (
                    <select
                      aria-label="Apply template"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) handleApplyTemplate(e.target.value);
                      }}
                      className="px-3 py-1.5 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-sm focus:outline-none focus:border-electric-blue"
                    >
                      <option value="">Switch Template...</option>
                      {store.templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {draftError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
                  >
                    {draftError}
                  </div>
                )}

                {activeDraft.bounceReason && (
                  <div className="px-3.5 py-2.5 rounded bg-error-container/60 border border-error/40 text-on-error-container font-body text-body-sm">
                    <strong>Delivery Failure:</strong> {activeDraft.bounceReason}
                  </div>
                )}

                {activeDraft.rejectionReason && (
                  <div className="px-3.5 py-2.5 rounded bg-error-container/60 border border-error/40 text-on-error-container font-body text-body-sm">
                    <strong>Rejection Note:</strong> {activeDraft.rejectionReason}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Recipient Email
                    </label>
                    <input
                      type="email"
                      value={activeDraft.recruiterEmail}
                      maxLength={VALIDATION_LIMITS.EMAIL_RECIPIENT_MAX}
                      readOnly={
                        activeDraft.status === 'Sent' ||
                        activeDraft.status === 'Rejected' ||
                        dispatching
                      }
                      onChange={(e) => {
                        const res = store.updateEmailDraft(activeDraft.id, {
                          recruiterEmail: e.target.value,
                        });
                        setDraftError(res.ok ? null : res.error ?? 'Invalid recipient email.');
                      }}
                      className="px-3 py-2 rounded bg-surface-container-low border border-outline font-mono text-mono-sm text-on-surface focus:outline-none focus:border-electric-blue"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Attachment
                    </label>
                    <div className="px-3 py-2 rounded bg-surface-container-low border border-outline font-mono text-mono-sm text-cyan-accent flex items-center gap-2 truncate">
                      <Icon name="attach_file" className="text-[16px] shrink-0" />
                      <span className="truncate">{activeDraft.attachmentName}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Subject Line
                  </label>
                  <input
                    type="text"
                    value={activeDraft.subject}
                    maxLength={VALIDATION_LIMITS.EMAIL_SUBJECT_MAX}
                    readOnly={
                      activeDraft.status === 'Sent' ||
                      activeDraft.status === 'Rejected' ||
                      dispatching
                    }
                    onChange={(e) => {
                      const res = store.updateEmailDraft(activeDraft.id, {
                        subject: e.target.value,
                      });
                      setDraftError(res.ok ? null : res.error ?? 'Invalid subject line.');
                    }}
                    className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Email Body
                  </label>
                  <textarea
                    rows={8}
                    value={activeDraft.body}
                    maxLength={VALIDATION_LIMITS.EMAIL_BODY_MAX}
                    readOnly={
                      activeDraft.status === 'Sent' ||
                      activeDraft.status === 'Rejected' ||
                      dispatching
                    }
                    onChange={(e) => {
                      const res = store.updateEmailDraft(activeDraft.id, { body: e.target.value });
                      setDraftError(res.ok ? null : res.error ?? 'Invalid email body.');
                    }}
                    className="px-3 py-2.5 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface leading-relaxed focus:outline-none focus:border-electric-blue"
                  />
                </div>

                {activeDraft.status === 'Pending' || activeDraft.status === 'Bounced' ? (
                  <div className="flex flex-col gap-3 pt-2 border-t border-outline-variant">
                    {activeDraft.status === 'Pending' && (
                      <input
                        type="text"
                        value={rejectReasonInput}
                        maxLength={VALIDATION_LIMITS.EMAIL_REJECTION_REASON_MAX}
                        onChange={(e) => {
                          setRejectReasonInput(e.target.value);
                          const check = validateRejectionReason(e.target.value);
                          setDraftError(check.valid ? null : check.error);
                        }}
                        placeholder="Optional rejection reason (if rejecting this draft)..."
                        className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleRejectSingle(activeDraft.id, activeDraft.recruiterEmail)
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-error-container text-on-error-container hover:opacity-90 font-label text-label-lg cursor-pointer"
                        >
                          <Icon name="close" className="text-[18px]" />
                          Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            store.discardEmailDraft(activeDraft.id);
                            setSelectedEmailId(null);
                          }}
                          className="px-3 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={dispatching}
                        onClick={() =>
                          handleApproveSingle(activeDraft.id, activeDraft.recruiterEmail)
                        }
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer disabled:opacity-70"
                      >
                        <Icon
                          name={dispatching ? 'progress_activity' : 'send'}
                          className={`text-[18px] ${dispatching ? 'animate-spin' : ''}`}
                        />
                        {activeDraft.status === 'Bounced'
                          ? 'Retry & Approve'
                          : 'Approve & Send'}
                      </button>
                    </div>
                  </div>
                ) : activeDraft.status === 'Rejected' ? (
                  <div className="flex items-center justify-between pt-2 border-t border-outline-variant">
                    <button
                      type="button"
                      onClick={() => {
                        store.discardEmailDraft(activeDraft.id);
                        setSelectedEmailId(null);
                      }}
                      className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer"
                    >
                      Remove Permanently
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        store.restoreEmailToPending(activeDraft.id);
                        setActiveTab('Pending');
                        setSelectedEmailId(activeDraft.id);
                        setStatusBanner(`Restored draft for ${activeDraft.recruiterName} to Pending.`);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                    >
                      <Icon name="restore" className="text-[18px]" />
                      Restore to Pending
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-2 text-body-sm text-on-surface-variant">
                    <span>
                      Demo Sent History ·{' '}
                      {activeDraft.opened ? 'Opened by recipient' : 'Delivered'}
                      {activeDraft.replied ? ' · Reply received' : ''}
                    </span>
                    <span className="font-mono text-mono-sm text-success">
                      {activeDraft.timestampLabel}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="py-16 text-center text-on-surface-variant font-body text-body-sm">
                Select an email from the list to inspect, edit, approve, or reject.
              </div>
            )}
          </div>
        </section>
      ) : (
        /* Editable Email Template + Live Rendered Preview Studio */
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Template Selector & Editor (7 cols) */}
          <div className="lg:col-span-7 bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant">
              <div className="flex flex-wrap items-center gap-2">
                {store.templates.map((tpl) => {
                  const isSel = activeTemplate?.id === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        setSelectedTemplateId(tpl.id);
                        setTemplateError(null);
                      }}
                      className={`px-3 py-1.5 rounded font-label text-label-sm border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-primary-container/60 text-on-primary-container border-electric-blue/50'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      {tpl.name}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNewTemplate((v) => !v);
                  setNewTemplateError(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-sm cursor-pointer"
              >
                <Icon name="add" className="text-[16px]" />
                New Template
              </button>
            </div>

            {showNewTemplate && (
              <form
                onSubmit={handleCreateTemplate}
                noValidate
                className="p-3 rounded bg-surface-container-low border border-outline grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                {newTemplateError && (
                  <div
                    role="alert"
                    className="sm:col-span-3 px-3 py-2 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
                  >
                    {newTemplateError}
                  </div>
                )}
                <input
                  type="text"
                  value={newTplName}
                  onChange={(e) => {
                    setNewTplName(e.target.value);
                    if (newTemplateError) setNewTemplateError(null);
                  }}
                  maxLength={VALIDATION_LIMITS.TEMPLATE_NAME_MAX}
                  placeholder="Template Name *"
                  required
                  className="px-3 py-1.5 rounded bg-card-surface border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
                />
                <input
                  type="text"
                  value={newTplCategory}
                  onChange={(e) => {
                    setNewTplCategory(e.target.value);
                    if (newTemplateError) setNewTemplateError(null);
                  }}
                  maxLength={VALIDATION_LIMITS.TEMPLATE_CATEGORY_MAX}
                  placeholder="Category"
                  className="px-3 py-1.5 rounded bg-card-surface border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-sm cursor-pointer"
                >
                  Create Template
                </button>
              </form>
            )}

            {activeTemplate && (
              <>
                {templateError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
                  >
                    {templateError}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Template Name
                    </label>
                    <input
                      type="text"
                      value={activeTemplate.name}
                      maxLength={VALIDATION_LIMITS.TEMPLATE_NAME_MAX}
                      onChange={(e) => {
                        const res = store.updateTemplate(activeTemplate.id, {
                          name: e.target.value,
                        });
                        setTemplateError(res.ok ? null : res.error ?? 'Invalid template name.');
                      }}
                      className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Category
                    </label>
                    <input
                      type="text"
                      value={activeTemplate.category}
                      maxLength={VALIDATION_LIMITS.TEMPLATE_CATEGORY_MAX}
                      onChange={(e) => {
                        const res = store.updateTemplate(activeTemplate.id, {
                          category: e.target.value,
                        });
                        setTemplateError(res.ok ? null : res.error ?? 'Invalid category.');
                      }}
                      className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="font-label text-label-sm text-on-surface-variant">
                    Subject Template
                  </label>
                  <input
                    type="text"
                    value={activeTemplate.subject}
                    maxLength={VALIDATION_LIMITS.TEMPLATE_SUBJECT_MAX}
                    onChange={(e) => {
                      const res = store.updateTemplate(activeTemplate.id, {
                        subject: e.target.value,
                      });
                      setTemplateError(res.ok ? null : res.error ?? 'Invalid template subject.');
                    }}
                    className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label className="font-label text-label-sm text-on-surface-variant">
                      Body Template
                    </label>
                    <span className="font-mono text-mono-sm text-cyan-accent">
                      {'{{recruiter_name}} · {{job_title}} · {{company}}'}
                    </span>
                  </div>
                  <textarea
                    rows={10}
                    value={activeTemplate.body}
                    maxLength={VALIDATION_LIMITS.TEMPLATE_BODY_MAX}
                    onChange={(e) => {
                      const res = store.updateTemplate(activeTemplate.id, {
                        body: e.target.value,
                      });
                      setTemplateError(res.ok ? null : res.error ?? 'Invalid template body.');
                    }}
                    className="px-3 py-2.5 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface leading-relaxed focus:outline-none focus:border-electric-blue"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const check = validateEmailTemplateInput(activeTemplate);
                      if (!check.valid) {
                        setTemplateError(check.error);
                        return;
                      }
                      setTemplateError(null);
                      setStatusBanner(`Saved changes to template "${activeTemplate.name}".`);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                  >
                    <Icon name="save" className="text-[18px]" />
                    Save Template
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Live Rendered Preview (5 cols) */}
          <aside className="lg:col-span-5 bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
              <div>
                <h3 className="font-title text-title-lg text-on-surface">
                  Live Email Preview
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Rendered with sample recruiter variables
                </p>
              </div>
              <select
                aria-label="Select sample recipient for preview"
                value={previewSampleIndex}
                onChange={(e) => setPreviewSampleIndex(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-sm focus:outline-none focus:border-electric-blue"
              >
                {samplePreviews.map((s, idx) => (
                  <option key={s.recruiterEmail} value={idx}>
                    {s.recruiterName}
                  </option>
                ))}
              </select>
            </div>

            {activeTemplate ? (
              <div className="bg-surface-container-low border border-outline-variant rounded-md p-4 flex flex-col gap-3">
                <div className="flex flex-col gap-1 pb-3 border-b border-outline-variant text-body-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-on-surface-variant w-16 shrink-0">From:</span>
                    <span className="font-mono text-mono-sm text-on-surface truncate">
                      {store.settings.senderName} &lt;{store.settings.senderEmail}&gt;
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-on-surface-variant w-16 shrink-0">To:</span>
                    <span className="font-mono text-mono-sm text-cyan-accent truncate">
                      {activeSample.recruiterEmail}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 pt-1">
                    <span className="text-on-surface-variant w-16 shrink-0">Subject:</span>
                    <span className="font-title text-title-md text-on-surface">
                      {renderInterpolated(activeTemplate.subject)}
                    </span>
                  </div>
                </div>

                <div className="font-body text-body-sm text-on-surface whitespace-pre-wrap leading-relaxed min-h-[220px]">
                  {renderInterpolated(activeTemplate.body)}
                </div>

                <div className="pt-2 border-t border-outline-variant flex items-center gap-2 font-mono text-mono-sm text-on-surface-variant">
                  <Icon name="attach_file" className="text-[16px] text-cyan-accent" />
                  <span>Consultant_Profile_Java_2026.pdf</span>
                </div>
              </div>
            ) : (
              <p className="font-body text-body-sm text-on-surface-variant">
                Select or create a template to preview.
              </p>
            )}
          </aside>
        </section>
      )}
    </>
  );
};

import React, { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { StatusBadge } from '../components/StatusBadge';
import { JobHunterStore } from '../hooks/useJobHunterStore';
import { VALIDATION_LIMITS, validateRecruiterFields } from '../lib/validation';
import { NavRoute, OutreachStatus, Recruiter, VerificationStatus } from '../types';

interface RecruiterDatabaseViewProps {
  store: JobHunterStore;
  onNavigate: (route: NavRoute) => void;
}

export const RecruiterDatabaseView: React.FC<RecruiterDatabaseViewProps> = ({
  store,
  onNavigate,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [verificationFilter, setVerificationFilter] = useState<VerificationStatus | 'All'>('All');
  const [outreachFilter, setOutreachFilter] = useState<OutreachStatus | 'All'>('All');
  const [selectedRecruiter, setSelectedRecruiter] = useState<Recruiter | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState('Technical Recruiter');
  const [newCompany, setNewCompany] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newLocation, setNewLocation] = useState('Austin, TX');
  const [newSpecialty, setNewSpecialty] = useState('Java / Cloud C2C');
  const [newPhone, setNewPhone] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [editingRecruiter, setEditingRecruiter] = useState<Recruiter | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editCompany, setEditCompany] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editLinkedinUrl, setEditLinkedinUrl] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSpecialty, setEditSpecialty] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editOutreachStatus, setEditOutreachStatus] = useState<OutreachStatus>('Not Contacted');
  const [savingRecruiter, setSavingRecruiter] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [inlineEditError, setInlineEditError] = useState<string | null>(null);
  const [deletingRecruiter, setDeletingRecruiter] = useState<Recruiter | null>(null);
  const [isDeletingRecruiter, setIsDeletingRecruiter] = useState(false);
  const [deleteErrorBanner, setDeleteErrorBanner] = useState<string | null>(null);

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    verificationFilter !== 'All' ||
    outreachFilter !== 'All';

  const resetFilters = () => {
    setSearchTerm('');
    setVerificationFilter('All');
    setOutreachFilter('All');
  };

  const filteredRecruiters = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return store.recruiters.filter((rec) => {
      if (verificationFilter !== 'All' && rec.verification !== verificationFilter) return false;
      if (outreachFilter !== 'All' && rec.outreachStatus !== outreachFilter) return false;
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.company.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q) ||
        rec.specialty.toLowerCase().includes(q) ||
        rec.location.toLowerCase().includes(q)
      );
    });
  }, [store.recruiters, searchTerm, verificationFilter, outreachFilter]);

  const verifiedCount = store.recruiters.filter((r) => r.verification === 'Verified').length;
  const contactedCount = store.recruiters.filter(
    (r) => r.outreachStatus === 'Contacted' || r.outreachStatus === 'Replied'
  ).length;
  const bouncedCount = store.recruiters.filter((r) => r.verification === 'Bounced').length;

  const handleCopyEmail = (id: string, email: string) => {
    navigator.clipboard?.writeText(email).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const handleDeduplicate = () => {
    setCheckingDuplicates(true);
    window.setTimeout(() => {
      const merged = store.deduplicateRecruiters();
      setCheckingDuplicates(false);
      setFeedbackBanner(
        merged > 0
          ? `Merged ${merged} duplicate recruiter profile(s).`
          : `Checked ${store.recruiters.length} contacts — zero duplicate email addresses found.`
      );
    }, 500);
  };

  const handleVerifyWithDelay = (rec: Recruiter) => {
    setVerifyingId(rec.id);
    window.setTimeout(() => {
      store.verifyRecruiter(rec.id);
      setVerifyingId(null);
      setFeedbackBanner(`Verified email deliverability for ${rec.name} (${rec.email}).`);
    }, 450);
  };

  const handleExportCsv = () => {
    const header = [
      'Name',
      'Title',
      'Company',
      'Email',
      'Location',
      'Verification',
      'Outreach Status',
      'Specialty',
    ];
    const rows = filteredRecruiters.map((r) => [
      r.name,
      r.title,
      r.company,
      r.email,
      r.location,
      r.verification,
      r.outreachStatus,
      r.specialty,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'jobhunter_recruiters.csv';
    link.click();
    URL.revokeObjectURL(url);
    setFeedbackBanner(`Exported ${filteredRecruiters.length} recruiter contacts to CSV.`);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = {
      name: newName.trim(),
      title: newTitle.trim() || 'Technical Recruiter',
      company: newCompany.trim(),
      email: newEmail.trim(),
      linkedinUrl: 'https://linkedin.com',
      phone: newPhone.trim() || undefined,
      location: newLocation.trim() || 'United States',
      verification: 'Verified' as const,
      outreachStatus: 'Not Contacted' as const,
      specialty: newSpecialty.trim() || 'Java C2C',
      notes: 'Added manually via Recruiter Database.',
    };
    const check = validateRecruiterFields(candidate);
    if (!check.valid) {
      setAddError(check.error);
      return;
    }
    try {
      store.addRecruiter(candidate);
      setAddError(null);
      setFeedbackBanner(`Added ${candidate.name} (${candidate.company}) to Recruiter Database.`);
      setNewName('');
      setNewCompany('');
      setNewEmail('');
      setNewPhone('');
      setShowAddForm(false);
    } catch (err) {
      setAddError(
        err instanceof Error ? err.message : 'Unable to add recruiter. Please check your inputs.'
      );
    }
  };

  const handleOpenEditRecruiter = (rec: Recruiter) => {
    setEditingRecruiter(rec);
    setEditName(rec.name);
    setEditEmail(rec.email);
    setEditCompany(rec.company);
    setEditTitle(rec.title);
    setEditLocation(rec.location);
    setEditLinkedinUrl(rec.linkedinUrl);
    setEditPhone(rec.phone ?? '');
    setEditSpecialty(rec.specialty);
    setEditNotes(rec.notes);
    setEditOutreachStatus(rec.outreachStatus);
    setEditError(null);
  };

  const handleCloseEditRecruiter = () => {
    if (savingRecruiter) return;
    setEditingRecruiter(null);
    setEditError(null);
  };

  const handleSaveEditRecruiter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecruiter) return;
    const payload = {
      name: editName,
      email: editEmail,
      company: editCompany,
      title: editTitle,
      location: editLocation,
      linkedinUrl: editLinkedinUrl,
      phone: editPhone,
      specialty: editSpecialty,
      notes: editNotes,
      outreachStatus: editOutreachStatus,
    };
    const check = validateRecruiterFields({
      ...payload,
      verification: editingRecruiter.verification,
    });
    if (!check.valid) {
      setEditError(check.error);
      return;
    }

    setSavingRecruiter(true);
    setEditError(null);
    try {
      await store.saveRecruiterDetails(editingRecruiter.id, payload);
      setFeedbackBanner(`Updated recruiter details for ${editName.trim()}.`);
      setEditingRecruiter(null);
    } catch (err) {
      let msg = 'Unable to save recruiter changes. Please try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setEditError(msg);
    } finally {
      setSavingRecruiter(false);
    }
  };

  const handleOpenDeleteRecruiter = (rec: Recruiter) => {
    setDeleteErrorBanner(null);
    setDeletingRecruiter(rec);
  };

  const handleCloseDeleteRecruiter = () => {
    if (isDeletingRecruiter) return;
    setDeletingRecruiter(null);
  };

  const handleConfirmDeleteRecruiter = async () => {
    if (!deletingRecruiter) return;
    const target = deletingRecruiter;
    setIsDeletingRecruiter(true);
    setDeleteErrorBanner(null);
    try {
      await store.removeRecruiter(target.id);
      if (selectedRecruiter?.id === target.id) {
        setSelectedRecruiter(null);
      }
      setDeletingRecruiter(null);
      setFeedbackBanner(`Deleted ${target.name} from Recruiter Database.`);
    } catch (err) {
      let msg = 'Failed to delete recruiter. Please try again.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setFeedbackBanner(null);
      setDeleteErrorBanner(msg);
      setDeletingRecruiter(null);
    } finally {
      setIsDeletingRecruiter(false);
    }
  };

  const getVerificationTone = (status: VerificationStatus) => {
    if (status === 'Verified') return 'success';
    if (status === 'Pending') return 'warning';
    return 'error';
  };

  const getOutreachTone = (status: OutreachStatus) => {
    if (status === 'Replied') return 'secondary';
    if (status === 'Contacted') return 'success';
    if (status === 'Queued') return 'warning';
    return 'neutral';
  };

  const activeRecruiter =
    selectedRecruiter
      ? store.recruiters.find((r) => r.id === selectedRecruiter.id) ?? null
      : null;

  return (
    <>
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-headline text-headline-md text-on-surface">
            Recruiter &amp; Staffing Directory
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Enriched emails, domain verification status, and outreach history across US staffing desks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDeduplicate}
            disabled={checkingDuplicates}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-on-surface border border-outline hover:border-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-70"
          >
            <Icon
              name={checkingDuplicates ? 'progress_activity' : 'cleaning_services'}
              className={`text-[18px] ${checkingDuplicates ? 'animate-spin' : ''}`}
            />
            <span className="font-label text-label-lg">
              {checkingDuplicates ? 'Checking...' : 'Check Duplicates'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-high text-on-surface border border-outline hover:border-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="download" className="text-[18px]" />
            <span className="font-label text-label-lg">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Icon name="person_add" className="text-[18px]" />
            <span className="font-label text-label-lg">Add Recruiter</span>
          </button>
        </div>
      </section>

      {feedbackBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-success-container border border-success/40 text-on-success-container">
          <div className="flex items-center gap-2.5">
            <Icon name="check_circle" className="text-[18px]" />
            <span className="font-body text-body-sm">{feedbackBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {deleteErrorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-3 rounded-md bg-error-container border border-error/40 text-on-error-container"
        >
          <div className="flex items-center gap-2.5">
            <Icon name="error" className="text-[18px]" />
            <span className="font-body text-body-sm">{deleteErrorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setDeleteErrorBanner(null)}
            className="font-label text-label-sm underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card-surface border border-outline-variant rounded-md p-4 flex flex-col gap-1">
          <span className="font-title text-title-md text-on-surface-variant">Directory Contacts</span>
          <span className="font-display text-headline-lg text-on-surface tabular-nums">
            {store.recruiters.length}
          </span>
        </div>
        <div className="bg-card-surface border border-outline-variant rounded-md p-4 flex flex-col gap-1">
          <span className="font-title text-title-md text-on-surface-variant">Verified Emails</span>
          <span className="font-display text-headline-lg text-success tabular-nums">
            {verifiedCount}
          </span>
        </div>
        <div className="bg-card-surface border border-outline-variant rounded-md p-4 flex flex-col gap-1">
          <span className="font-title text-title-md text-on-surface-variant">Contacted / Replied</span>
          <span className="font-display text-headline-lg text-cyan-accent tabular-nums">
            {contactedCount}
          </span>
        </div>
        <div className="bg-card-surface border border-outline-variant rounded-md p-4 flex flex-col gap-1">
          <span className="font-title text-title-md text-on-surface-variant">Bounced Addresses</span>
          <span className="font-display text-headline-lg text-warning tabular-nums">
            {bouncedCount}
          </span>
        </div>
      </section>

      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          noValidate
          className="bg-card-surface border border-outline rounded-md p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
        >
          {addError && (
            <div
              role="alert"
              className="md:col-span-3 px-3.5 py-2.5 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
            >
              {addError}
            </div>
          )}
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (addError) setAddError(null);
            }}
            maxLength={VALIDATION_LIMITS.RECRUITER_NAME_MAX}
            placeholder="Full Name *"
            required
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
          <input
            type="text"
            value={newCompany}
            onChange={(e) => {
              setNewCompany(e.target.value);
              if (addError) setAddError(null);
            }}
            maxLength={VALIDATION_LIMITS.RECRUITER_COMPANY_MAX}
            placeholder="Company / Staffing Agency *"
            required
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
          <input
            type="email"
            value={newEmail}
            onChange={(e) => {
              setNewEmail(e.target.value);
              if (addError) setAddError(null);
            }}
            maxLength={VALIDATION_LIMITS.RECRUITER_EMAIL_MAX}
            placeholder="Work Email *"
            required
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => {
              setNewTitle(e.target.value);
              if (addError) setAddError(null);
            }}
            maxLength={VALIDATION_LIMITS.RECRUITER_TITLE_MAX}
            placeholder="Role Title"
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
          <input
            type="text"
            value={newLocation}
            onChange={(e) => {
              setNewLocation(e.target.value);
              if (addError) setAddError(null);
            }}
            maxLength={VALIDATION_LIMITS.RECRUITER_LOCATION_MAX}
            placeholder="Location"
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
          <input
            type="tel"
            value={newPhone}
            onChange={(e) => {
              setNewPhone(e.target.value);
              if (addError) setAddError(null);
            }}
            maxLength={VALIDATION_LIMITS.RECRUITER_PHONE_MAX}
            placeholder="Phone (optional)"
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
          <div className="md:col-span-3 flex items-center gap-2">
            <input
              type="text"
              value={newSpecialty}
              onChange={(e) => {
                setNewSpecialty(e.target.value);
                if (addError) setAddError(null);
              }}
              maxLength={VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX}
              placeholder="Specialty"
              className="flex-1 px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer shrink-0"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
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
            placeholder="Search recruiters by name, agency, email, location, or specialty..."
            className="w-full pl-9 pr-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value as VerificationStatus | 'All')}
            aria-label="Filter by verification status"
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
          >
            <option value="All">All Verification</option>
            <option value="Verified">Verified</option>
            <option value="Pending">Pending</option>
            <option value="Bounced">Bounced</option>
          </select>
          <select
            value={outreachFilter}
            onChange={(e) => setOutreachFilter(e.target.value as OutreachStatus | 'All')}
            aria-label="Filter by outreach status"
            className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-label text-label-lg focus:outline-none focus:border-electric-blue"
          >
            <option value="All">All Outreach</option>
            <option value="Not Contacted">Not Contacted</option>
            <option value="Queued">Queued</option>
            <option value="Contacted">Contacted</option>
            <option value="Replied">Replied</option>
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

      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div
          className={`${
            activeRecruiter ? 'xl:col-span-2' : 'xl:col-span-3'
          } bg-card-surface border border-outline-variant rounded-md overflow-hidden`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <span className="font-label text-label-sm uppercase">Recruiter</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <span className="font-label text-label-sm uppercase">Company</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <span className="font-label text-label-sm uppercase">Email</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <span className="font-label text-label-sm uppercase">Verification</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-on-surface-variant">
                    <span className="font-label text-label-sm uppercase">Outreach</span>
                  </th>
                  <th scope="col" className="px-4 py-3 text-right text-on-surface-variant">
                    <span className="font-label text-label-sm uppercase">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {checkingDuplicates ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <tr key={`rec-skel-${idx}`}>
                      <td colSpan={6} className="px-4 py-4">
                        <div className="h-5 bg-surface-container-high rounded animate-pulse w-full" />
                      </td>
                    </tr>
                  ))
                ) : filteredRecruiters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center">
                      <Icon
                        name="person_off"
                        className="text-[32px] text-on-surface-variant mb-2"
                      />
                      <p className="font-title text-title-md text-on-surface">
                        No recruiters match your current filters
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
                        Clear search criteria or add a new contact manually.
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="mt-4 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredRecruiters.map((rec) => {
                    const isSelected = activeRecruiter?.id === rec.id;
                    return (
                      <tr
                        key={rec.id}
                        onClick={() => setSelectedRecruiter(rec)}
                        className={`transition-colors duration-150 cursor-pointer ${
                          isSelected
                            ? 'bg-primary-container/25'
                            : 'hover:bg-surface-container-high'
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col">
                            <span className="font-title text-title-md text-on-surface">
                              {rec.name}
                            </span>
                            <span className="font-body text-body-sm text-on-surface-variant">
                              {rec.title} · {rec.location}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-on-surface-variant">
                          <span className="font-body text-body-sm">{rec.company}</span>
                        </td>
                        <td
                          className="px-4 py-3.5"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyEmail(rec.id, rec.email);
                          }}
                        >
                          <div className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-cyan-accent hover:underline">
                            <span>{rec.email}</span>
                            <Icon
                              name={copiedId === rec.id ? 'check' : 'content_copy'}
                              className="text-[14px]"
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            label={rec.verification}
                            tone={getVerificationTone(rec.verification)}
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge
                            label={rec.outreachStatus}
                            tone={getOutreachTone(rec.outreachStatus)}
                          />
                        </td>
                        <td
                          className="px-4 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenEditRecruiter(rec)}
                              aria-label={`Edit recruiter ${rec.name}`}
                              title="Edit recruiter"
                              className="inline-flex items-center justify-center w-8 h-8 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-cyan-accent hover:border-electric-blue transition-colors cursor-pointer"
                            >
                              <Icon name="edit" className="text-[16px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenDeleteRecruiter(rec)}
                              aria-label={`Delete recruiter ${rec.name}`}
                              title="Delete recruiter"
                              className="inline-flex items-center justify-center w-8 h-8 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-error hover:border-error/60 transition-colors cursor-pointer"
                            >
                              <Icon name="delete" className="text-[16px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                store.queueEmailForRecruiter(rec.id);
                                setFeedbackBanner(`Queued outreach draft for ${rec.name}.`);
                              }}
                              className="px-3 py-1.5 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-sm cursor-pointer whitespace-nowrap"
                            >
                              Queue Email
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {activeRecruiter && (
          <aside className="bg-card-surface border border-outline-variant rounded-md p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
              <div className="min-w-0">
                <h3 className="font-headline text-title-lg text-on-surface truncate">
                  {activeRecruiter.name}
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {activeRecruiter.title} at {activeRecruiter.company}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenEditRecruiter(activeRecruiter)}
                  aria-label={`Edit ${activeRecruiter.name}`}
                  title="Edit recruiter"
                  className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-cyan-accent hover:bg-surface-container-high cursor-pointer"
                >
                  <Icon name="edit" className="text-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenDeleteRecruiter(activeRecruiter)}
                  aria-label={`Delete ${activeRecruiter.name}`}
                  title="Delete recruiter"
                  className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-error hover:bg-surface-container-high cursor-pointer"
                >
                  <Icon name="delete" className="text-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRecruiter(null)}
                  aria-label="Close recruiter profile"
                  className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer"
                >
                  <Icon name="close" className="text-[18px]" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 text-body-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant">Email</span>
                <span className="font-mono text-mono-sm text-cyan-accent truncate">
                  {activeRecruiter.email}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant">Location</span>
                <span className="text-on-surface">{activeRecruiter.location}</span>
              </div>
              {activeRecruiter.phone && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-on-surface-variant">Phone</span>
                  <span className="font-mono text-mono-sm text-on-surface truncate">
                    {activeRecruiter.phone}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant">Matched Jobs</span>
                <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                  {activeRecruiter.matchedJobsCount}
                </span>
              </div>
            </div>

            {inlineEditError && (
              <div
                role="alert"
                className="px-3 py-2 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
              >
                {inlineEditError}
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-on-surface-variant uppercase">
                Specialty
              </label>
              <input
                type="text"
                value={activeRecruiter.specialty}
                maxLength={VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX}
                onChange={(e) => {
                  const res = store.updateRecruiter(activeRecruiter.id, {
                    specialty: e.target.value,
                  });
                  setInlineEditError(res.ok ? null : res.error ?? 'Invalid specialty.');
                }}
                className="px-3 py-1.5 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="font-label text-label-sm text-on-surface-variant uppercase">
                Recruiter Notes
              </label>
              <textarea
                rows={3}
                value={activeRecruiter.notes}
                maxLength={VALIDATION_LIMITS.RECRUITER_NOTES_MAX}
                onChange={(e) => {
                  const res = store.updateRecruiter(activeRecruiter.id, {
                    notes: e.target.value,
                  });
                  setInlineEditError(res.ok ? null : res.error ?? 'Invalid notes.');
                }}
                className="px-3 py-2 rounded bg-surface-container-low border border-outline font-body text-body-sm text-on-surface focus:outline-none focus:border-electric-blue"
              />
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  store.queueEmailForRecruiter(activeRecruiter.id);
                  onNavigate('email-automation');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
              >
                <Icon name="mail" className="text-[18px]" />
                Compose &amp; Open Queue
              </button>
              <div className="flex gap-2">
                {activeRecruiter.verification !== 'Verified' && (
                  <button
                    type="button"
                    disabled={verifyingId === activeRecruiter.id}
                    onClick={() => handleVerifyWithDelay(activeRecruiter)}
                    className="flex-1 px-3 py-2 rounded bg-surface-container-high border border-outline text-on-surface hover:border-success font-label text-label-sm cursor-pointer disabled:opacity-60"
                  >
                    {verifyingId === activeRecruiter.id ? 'Verifying...' : 'Mark Verified'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleOpenDeleteRecruiter(activeRecruiter)}
                  className="flex-1 px-3 py-2 rounded bg-error-container/60 border border-error/40 text-on-error-container hover:bg-error-container font-label text-label-sm cursor-pointer"
                >
                  Remove Contact
                </button>
              </div>
            </div>
          </aside>
        )}
      </section>

      {/* Edit Recruiter Modal */}
      {editingRecruiter && (
        <div
          className="fixed inset-0 z-50 bg-navy-ground/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-recruiter-modal-title"
          onClick={handleCloseEditRecruiter}
        >
          <form
            onSubmit={handleSaveEditRecruiter}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-card-surface border border-outline rounded-md shadow-xl p-5 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
              <div>
                <h3
                  id="edit-recruiter-modal-title"
                  className="font-headline text-title-lg text-on-surface"
                >
                  Edit Recruiter Profile
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  Update contact details, specialty, notes, and outreach status.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseEditRecruiter}
                disabled={savingRecruiter}
                aria-label="Close edit recruiter modal"
                className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-60"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded bg-error-container/70 border border-error/40 text-on-error-container font-body text-body-sm"
              >
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-name"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Name *
                </label>
                <input
                  id="edit-recruiter-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={120}
                  required
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-email"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Email *
                </label>
                <input
                  id="edit-recruiter-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  maxLength={254}
                  required
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-cyan-accent font-mono text-mono-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-company"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Company *
                </label>
                <input
                  id="edit-recruiter-company"
                  type="text"
                  value={editCompany}
                  onChange={(e) => setEditCompany(e.target.value)}
                  maxLength={160}
                  required
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-title"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Job Title *
                </label>
                <input
                  id="edit-recruiter-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={140}
                  required
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-location"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Location
                </label>
                <input
                  id="edit-recruiter-location"
                  type="text"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  maxLength={120}
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-status"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Outreach Status
                </label>
                <select
                  id="edit-recruiter-status"
                  value={editOutreachStatus}
                  onChange={(e) => setEditOutreachStatus(e.target.value as OutreachStatus)}
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                >
                  <option value="Not Contacted">Not Contacted</option>
                  <option value="Queued">Queued</option>
                  <option value="Contacted">Contacted</option>
                  <option value="Replied">Replied</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-phone"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Phone (optional)
                </label>
                <input
                  id="edit-recruiter-phone"
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  maxLength={VALIDATION_LIMITS.RECRUITER_PHONE_MAX}
                  placeholder="+1 (555) 123-4567"
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-mono text-mono-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-recruiter-linkedin"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  LinkedIn URL
                </label>
                <input
                  id="edit-recruiter-linkedin"
                  type="url"
                  value={editLinkedinUrl}
                  onChange={(e) => setEditLinkedinUrl(e.target.value)}
                  maxLength={VALIDATION_LIMITS.RECRUITER_LINKEDIN_MAX}
                  placeholder="https://linkedin.com/in/..."
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-mono text-mono-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label
                  htmlFor="edit-recruiter-specialty"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Specialty
                </label>
                <input
                  id="edit-recruiter-specialty"
                  type="text"
                  value={editSpecialty}
                  onChange={(e) => setEditSpecialty(e.target.value)}
                  maxLength={160}
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
              <div className="flex flex-col gap-1 sm:col-span-2">
                <label
                  htmlFor="edit-recruiter-notes"
                  className="font-label text-label-sm text-on-surface-variant"
                >
                  Notes
                </label>
                <textarea
                  id="edit-recruiter-notes"
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  maxLength={1500}
                  className="px-3 py-2 rounded bg-surface-container-low border border-outline text-on-surface font-body text-body-sm focus:outline-none focus:border-electric-blue"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={handleCloseEditRecruiter}
                disabled={savingRecruiter}
                className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRecruiter}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                {savingRecruiter && (
                  <Icon name="progress_activity" className="text-[16px] animate-spin" />
                )}
                <span>{savingRecruiter ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Recruiter Confirmation Modal */}
      {deletingRecruiter && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-ground/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-recruiter-title"
          onClick={handleCloseDeleteRecruiter}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-card-surface border border-outline rounded-md p-6 flex flex-col gap-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-error-container text-on-error-container shrink-0">
                  <Icon name="delete" className="text-[20px]" />
                </span>
                <div>
                  <h3 id="delete-recruiter-title" className="font-headline text-title-lg text-on-surface">
                    Delete Recruiter
                  </h3>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    This action permanently removes the selected contact.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseDeleteRecruiter}
                disabled={isDeletingRecruiter}
                aria-label="Close delete confirmation"
                className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-60"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <p className="font-body text-body-md text-on-surface">
                Are you sure you want to delete this recruiter?
              </p>
              <div className="bg-surface-container-low border border-outline-variant rounded px-3 py-2 flex flex-col gap-0.5">
                <span className="font-title text-title-sm text-on-surface truncate">
                  {deletingRecruiter.name}
                </span>
                <span className="font-mono text-mono-sm text-cyan-accent truncate">
                  {deletingRecruiter.company} · {deletingRecruiter.email}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={handleCloseDeleteRecruiter}
                disabled={isDeletingRecruiter}
                className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteRecruiter}
                disabled={isDeletingRecruiter}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-error text-on-primary hover:opacity-90 font-label text-label-lg cursor-pointer disabled:opacity-60"
              >
                {isDeletingRecruiter && (
                  <Icon name="progress_activity" className="text-[16px] animate-spin" />
                )}
                <span>{isDeletingRecruiter ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  CsvImportCommitResult,
  CsvImportFilterOptions,
  CsvImportPreview,
  MAX_CSV_FILE_BYTES,
  buildSampleJobsCsv,
  parseAndValidateJobCsv,
  reapplyCsvImportFilters,
} from '../lib/csvJobImport';
import { AppSettings, JobPost, KeywordMonitor } from '../types';
import { Icon } from './Icon';
import { StatusBadge } from './StatusBadge';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingJobs: JobPost[];
  settings: AppSettings;
  monitors: KeywordMonitor[];
  onImportCommit: (
    preview: CsvImportPreview,
    fileName: string
  ) => Promise<CsvImportCommitResult>;
  onImportSuccess?: (summary: CsvImportCommitResult, fileName: string) => void;
}

type PreviewTab = 'valid' | 'invalid' | 'duplicates' | 'filtered';

const DEFAULT_FILTER_OPTIONS: CsvImportFilterOptions = {
  last24HoursOnly: true,
  unitedStatesOnly: true,
  relevantKeywordsOnly: true,
  applySettingsFilters: true,
};

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  existingJobs,
  settings,
  monitors,
  onImportCommit,
  onImportSuccess,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CsvImportPreview | null>(null);
  const [filterOptions, setFilterOptions] = useState<CsvImportFilterOptions>(
    DEFAULT_FILTER_OPTIONS
  );
  const [activeTab, setActiveTab] = useState<PreviewTab>('valid');
  const [importResult, setImportResult] = useState<CsvImportCommitResult | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setFileName(null);
      setFileError(null);
      setPreview(null);
      setImportResult(null);
      setActiveTab('valid');
      setDragActive(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing && !parsing) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, importing, parsing, onClose]);

  if (!isOpen) return null;

  const resetUploadState = () => {
    setFileName(null);
    setFileError(null);
    setPreview(null);
    setImportResult(null);
    setActiveTab('valid');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDownloadSample = () => {
    const csvContent = buildSampleJobsCsv(Date.now());
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'jobhunter_sample_jobs.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const processFile = async (file: File) => {
    setFileError(null);
    setImportResult(null);
    setPreview(null);

    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.csv') && file.type !== 'text/csv' && file.type !== 'application/vnd.ms-excel') {
      setFileError('Please select a valid .csv file.');
      return;
    }

    if (file.size === 0) {
      setFileError('The selected CSV file is empty (0 bytes).');
      return;
    }

    if (file.size > MAX_CSV_FILE_BYTES) {
      setFileError(
        `CSV file exceeds the 2 MB upload limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
      );
      return;
    }

    setFileName(file.name);
    setParsing(true);

    try {
      const text = await file.text();
      const parsedPreview = parseAndValidateJobCsv(
        text,
        existingJobs,
        settings,
        monitors,
        filterOptions,
        Date.now()
      );
      setPreview(parsedPreview);

      if (!parsedPreview.headerValid) {
        setFileError(parsedPreview.headerErrors.join(' '));
      } else if (parsedPreview.validRows.length > 0) {
        setActiveTab('valid');
      } else if (parsedPreview.invalidRows.length > 0) {
        setActiveTab('invalid');
      } else if (parsedPreview.duplicateRows.length > 0) {
        setActiveTab('duplicates');
      } else {
        setActiveTab('filtered');
      }
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : 'Unable to read or parse the selected CSV file.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (parsing || importing) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const toggleFilterOption = (key: keyof CsvImportFilterOptions) => {
    const nextOptions: CsvImportFilterOptions = {
      ...filterOptions,
      [key]: !filterOptions[key],
    };
    setFilterOptions(nextOptions);
    if (preview && preview.headerValid) {
      setPreview(reapplyCsvImportFilters(preview, settings, nextOptions));
    }
  };

  const handleCommitImport = async () => {
    if (!preview || !preview.headerValid || preview.validRows.length === 0 || !fileName) {
      return;
    }
    setImporting(true);
    setFileError(null);
    try {
      const result = await onImportCommit(preview, fileName);
      setImportResult(result);
      onImportSuccess?.(result, fileName);
    } catch (err) {
      let msg = 'Failed to save imported job posts to Firestore.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          msg = parsed.error || err.message;
        } catch {
          msg = err.message;
        }
      }
      setFileError(msg);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy-ground/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-modal-title"
      onClick={() => {
        if (!importing && !parsing) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90vh] bg-card-surface border border-outline rounded-md shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <header className="px-6 py-4 border-b border-outline-variant flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <Icon name="upload_file" className="text-[22px]" />
            </div>
            <div>
              <h3
                id="csv-import-modal-title"
                className="font-headline text-title-lg text-on-surface"
              >
                Import Real Job Posts (CSV)
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Validate headers, filter by keywords/region/recency, deduplicate by post URL, and save real jobs to Firestore.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing || parsing}
            aria-label="Close CSV import modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high cursor-pointer disabled:opacity-50"
          >
            <Icon name="close" className="text-[18px]" />
          </button>
        </header>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-5">
          {fileError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-md bg-error-container/80 border border-error/40 text-on-error-container flex items-start gap-2.5"
            >
              <Icon name="error" className="text-[18px] shrink-0 mt-0.5" />
              <div className="font-body text-body-sm flex-1">{fileError}</div>
            </div>
          )}

          {/* Completion Summary State */}
          {importResult ? (
            <section className="flex flex-col gap-5">
              <div className="px-4 py-3.5 rounded-md bg-success-container border border-success/40 text-on-success-container flex items-start gap-3">
                <Icon name="check_circle" className="text-[20px] shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5">
                  <span className="font-title text-title-md">
                    CSV Import Complete — {fileName}
                  </span>
                  <span className="font-body text-body-sm">
                    Saved {importResult.importedCount} new real job post(s) to Firestore (
                    {importResult.importedRelevantCount} matched dashboard relevance criteria).
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-4 rounded bg-surface-container-low border border-outline-variant">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Imported &amp; Saved
                  </span>
                  <p className="font-display text-display-md text-cyan-accent tabular-nums mt-1">
                    {importResult.importedCount}
                  </p>
                </div>
                <div className="p-4 rounded bg-surface-container-low border border-outline-variant">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Skipped (Duplicates)
                  </span>
                  <p className="font-display text-display-md text-on-surface tabular-nums mt-1">
                    {importResult.skippedDuplicateCount}
                  </p>
                </div>
                <div className="p-4 rounded bg-surface-container-low border border-outline-variant">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Skipped (Filtered)
                  </span>
                  <p className="font-display text-display-md text-on-surface tabular-nums mt-1">
                    {importResult.skippedFilteredCount}
                  </p>
                </div>
                <div className="p-4 rounded bg-surface-container-low border border-outline-variant">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Skipped (Invalid)
                  </span>
                  <p className="font-display text-display-md text-on-surface tabular-nums mt-1">
                    {importResult.skippedInvalidCount}
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <>
              {/* Upload Dropzone */}
              {(!preview || !preview.headerValid) && (
                <section className="flex flex-col gap-4">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    className={`border-2 border-dashed rounded-md p-8 text-center transition-colors ${
                      dragActive
                        ? 'border-cyan-accent bg-primary-container/20'
                        : 'border-outline bg-surface-container-low'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleFileChange}
                      className="hidden"
                      id="csv-job-upload-input"
                    />
                    {parsing ? (
                      <div className="flex flex-col items-center gap-3 py-4">
                        <Icon
                          name="progress_activity"
                          className="text-[32px] text-electric-blue animate-spin"
                        />
                        <p className="font-title text-title-md text-on-surface">
                          Parsing and validating CSV job posts...
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-surface-container-high border border-outline flex items-center justify-center text-cyan-accent">
                          <Icon name="description" className="text-[24px]" />
                        </div>
                        <div>
                          <p className="font-title text-title-md text-on-surface">
                            Drag &amp; drop your job posts CSV here, or browse from your device
                          </p>
                          <p className="font-body text-body-sm text-on-surface-variant mt-1">
                            Max 2 MB · Up to 2,000 rows · Recruiter details stay blank if omitted
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
                          <label
                            htmlFor="csv-job-upload-input"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
                          >
                            <Icon name="upload_file" className="text-[18px]" />
                            <span>Select CSV File</span>
                          </label>
                          <button
                            type="button"
                            onClick={handleDownloadSample}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-lg cursor-pointer"
                          >
                            <Icon name="download" className="text-[18px]" />
                            <span>Download Sample CSV</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Expected Schema Reference */}
                  <div className="p-4 rounded bg-surface-container-low border border-outline-variant flex flex-col gap-2">
                    <span className="font-label text-label-sm text-on-surface uppercase">
                      Supported CSV Columns
                    </span>
                    <p className="font-mono text-mono-sm text-cyan-accent break-all">
                      postedAt, title, company, location, engagement, postText, postUrl, recruiterName, recruiterEmail
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Required: <span className="text-on-surface">postedAt</span> (ISO date or YYYY-MM-DD),{' '}
                      <span className="text-on-surface">title</span>,{' '}
                      <span className="text-on-surface">company</span>,{' '}
                      <span className="text-on-surface">location</span>,{' '}
                      <span className="text-on-surface">engagement</span> (C2C, W2, Hotlist, Full-Time),{' '}
                      <span className="text-on-surface">postText</span>, and{' '}
                      <span className="text-on-surface">postUrl</span> (http/https URL used for duplicate detection).
                      Optional: <span className="text-on-surface">recruiterName</span>,{' '}
                      <span className="text-on-surface">recruiterEmail</span>,{' '}
                      <span className="text-on-surface">workMode</span>,{' '}
                      <span className="text-on-surface">rateRange</span>.
                    </p>
                  </div>
                </section>
              )}

              {/* Preview State */}
              {preview && preview.headerValid && (
                <section className="flex flex-col gap-4">
                  {/* File Metadata & Filter Toggles */}
                  <div className="p-4 rounded bg-surface-container-low border border-outline-variant flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon name="description" className="text-[18px] text-cyan-accent" />
                        <span className="font-title text-title-md text-on-surface">
                          {fileName}
                        </span>
                        <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          ({preview.totalDataRows} data row{preview.totalDataRows === 1 ? '' : 's'})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={resetUploadState}
                        disabled={importing}
                        className="font-label text-label-sm text-cyan-accent hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Choose Different File
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-outline-variant">
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        Import Filters:
                      </span>
                      <label className="inline-flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filterOptions.last24HoursOnly}
                          onChange={() => toggleFilterOption('last24HoursOnly')}
                          disabled={importing}
                          className="accent-electric-blue cursor-pointer"
                        />
                        <span>Last 24 hours</span>
                      </label>
                      <label className="inline-flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filterOptions.unitedStatesOnly}
                          onChange={() => toggleFilterOption('unitedStatesOnly')}
                          disabled={importing}
                          className="accent-electric-blue cursor-pointer"
                        />
                        <span>United States</span>
                      </label>
                      <label className="inline-flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filterOptions.relevantKeywordsOnly}
                          onChange={() => toggleFilterOption('relevantKeywordsOnly')}
                          disabled={importing}
                          className="accent-electric-blue cursor-pointer"
                        />
                        <span>Relevant keywords</span>
                      </label>
                      <label className="inline-flex items-center gap-2 font-body text-body-sm text-on-surface cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filterOptions.applySettingsFilters}
                          onChange={() => toggleFilterOption('applySettingsFilters')}
                          disabled={importing}
                          className="accent-electric-blue cursor-pointer"
                        />
                        <span>Apply Settings rules</span>
                      </label>
                    </div>
                  </div>

                  {/* 4 Preview Category Tabs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('valid')}
                      className={`p-3.5 rounded border text-left transition-colors cursor-pointer ${
                        activeTab === 'valid'
                          ? 'bg-primary-container/40 border-electric-blue'
                          : 'bg-surface-container-low border-outline-variant hover:border-outline'
                      }`}
                    >
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        Valid Rows
                      </span>
                      <p className="font-display text-display-md text-cyan-accent tabular-nums mt-0.5">
                        {preview.validRows.length}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('invalid')}
                      className={`p-3.5 rounded border text-left transition-colors cursor-pointer ${
                        activeTab === 'invalid'
                          ? 'bg-error-container/40 border-error'
                          : 'bg-surface-container-low border-outline-variant hover:border-outline'
                      }`}
                    >
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        Invalid Rows
                      </span>
                      <p className="font-display text-display-md text-on-surface tabular-nums mt-0.5">
                        {preview.invalidRows.length}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('duplicates')}
                      className={`p-3.5 rounded border text-left transition-colors cursor-pointer ${
                        activeTab === 'duplicates'
                          ? 'bg-warning-container/40 border-warning'
                          : 'bg-surface-container-low border-outline-variant hover:border-outline'
                      }`}
                    >
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        Duplicates
                      </span>
                      <p className="font-display text-display-md text-on-surface tabular-nums mt-0.5">
                        {preview.duplicateRows.length}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('filtered')}
                      className={`p-3.5 rounded border text-left transition-colors cursor-pointer ${
                        activeTab === 'filtered'
                          ? 'bg-surface-container-high border-cyan-accent'
                          : 'bg-surface-container-low border-outline-variant hover:border-outline'
                      }`}
                    >
                      <span className="font-label text-label-sm text-on-surface-variant uppercase">
                        Filtered Out
                      </span>
                      <p className="font-display text-display-md text-on-surface tabular-nums mt-0.5">
                        {preview.filteredOutRows.length}
                      </p>
                    </button>
                  </div>

                  {/* Active Preview Table */}
                  <div className="border border-outline-variant rounded-md overflow-hidden bg-surface-container-low">
                    <div className="max-h-72 overflow-auto">
                      {activeTab === 'valid' && (
                        preview.validRows.length === 0 ? (
                          <div className="p-8 text-center">
                            <p className="font-title text-title-md text-on-surface">
                              No valid rows match the current import filters
                            </p>
                            <p className="font-body text-body-sm text-on-surface-variant mt-1">
                              Inspect Invalid, Duplicates, or Filtered Out tabs, or adjust the import filter checkboxes above.
                            </p>
                          </div>
                        ) : (
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-card-surface border-b border-outline-variant sticky top-0">
                              <tr>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Row
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Job &amp; Company
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Type &amp; Posted
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Recruiter
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Match
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant">
                              {preview.validRows.map((row) => (
                                <tr key={`valid-${row.rowNumber}`}>
                                  <td className="px-3 py-2.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                    #{row.rowNumber}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex flex-col">
                                      <span className="font-title text-title-md text-on-surface">
                                        {row.title}
                                      </span>
                                      <span className="font-body text-body-sm text-on-surface-variant">
                                        {row.company} · {row.location}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex flex-col gap-0.5">
                                      <StatusBadge label={row.engagement} tone="primary" />
                                      <span className="font-body text-body-sm text-on-surface-variant">
                                        {row.postedAgo}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    {row.recruiterName || row.recruiterEmail ? (
                                      <div className="flex flex-col">
                                        <span className="font-body text-body-sm text-on-surface">
                                          {row.recruiterName || 'Name not provided'}
                                        </span>
                                        <span className="font-mono text-mono-sm text-cyan-accent">
                                          {row.recruiterEmail || 'Email not provided'}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className="font-body text-body-sm text-on-surface-variant italic">
                                        Not provided in CSV
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span className="font-mono text-mono-sm text-cyan-accent tabular-nums">
                                      {row.matchScore}%
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}

                      {activeTab === 'invalid' && (
                        preview.invalidRows.length === 0 ? (
                          <div className="p-8 text-center">
                            <p className="font-title text-title-md text-on-surface">
                              Zero invalid rows detected
                            </p>
                          </div>
                        ) : (
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-card-surface border-b border-outline-variant sticky top-0">
                              <tr>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Row
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Record
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Validation Errors
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant">
                              {preview.invalidRows.map((row) => (
                                <tr key={`inv-${row.rowNumber}`}>
                                  <td className="px-3 py-2.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                    #{row.rowNumber}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex flex-col">
                                      <span className="font-title text-title-md text-on-surface">
                                        {row.title}
                                      </span>
                                      <span className="font-body text-body-sm text-on-surface-variant">
                                        {row.company}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <ul className="list-disc list-inside font-body text-body-sm text-on-error-container">
                                      {row.errors.map((err, idx) => (
                                        <li key={idx}>{err}</li>
                                      ))}
                                    </ul>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}

                      {activeTab === 'duplicates' && (
                        preview.duplicateRows.length === 0 ? (
                          <div className="p-8 text-center">
                            <p className="font-title text-title-md text-on-surface">
                              No duplicate post URLs found
                            </p>
                          </div>
                        ) : (
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-card-surface border-b border-outline-variant sticky top-0">
                              <tr>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Row
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Job &amp; URL
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Duplicate Source
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant">
                              {preview.duplicateRows.map((row) => (
                                <tr key={`dup-${row.rowNumber}`}>
                                  <td className="px-3 py-2.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                    #{row.rowNumber}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex flex-col">
                                      <span className="font-title text-title-md text-on-surface">
                                        {row.title} ({row.company})
                                      </span>
                                      <span className="font-mono text-mono-sm text-cyan-accent break-all">
                                        {row.postUrl}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex flex-col gap-1">
                                      <StatusBadge
                                        label={
                                          row.duplicateSource === 'existing-workspace'
                                            ? 'Already in Firestore'
                                            : 'Duplicate in CSV'
                                        }
                                        tone="warning"
                                      />
                                      <span className="font-body text-body-sm text-on-surface-variant">
                                        {row.reason}
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}

                      {activeTab === 'filtered' && (
                        preview.filteredOutRows.length === 0 ? (
                          <div className="p-8 text-center">
                            <p className="font-title text-title-md text-on-surface">
                              No rows excluded by active filters
                            </p>
                          </div>
                        ) : (
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-card-surface border-b border-outline-variant sticky top-0">
                              <tr>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Row
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Job &amp; Location
                                </th>
                                <th className="px-3 py-2.5 font-label text-label-sm text-on-surface-variant uppercase">
                                  Filter Exclusion Reason(s)
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant">
                              {preview.filteredOutRows.map((item) => (
                                <tr key={`flt-${item.rowNumber}`}>
                                  <td className="px-3 py-2.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                    #{item.rowNumber}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <div className="flex flex-col">
                                      <span className="font-title text-title-md text-on-surface">
                                        {item.candidate.title}
                                      </span>
                                      <span className="font-body text-body-sm text-on-surface-variant">
                                        {item.candidate.company} · {item.candidate.location} ·{' '}
                                        {item.candidate.engagement} · {item.candidate.postedAgo}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <ul className="list-disc list-inside font-body text-body-sm text-on-surface-variant">
                                      {item.reasons.map((r, idx) => (
                                        <li key={idx}>{r}</li>
                                      ))}
                                    </ul>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}
                    </div>
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="px-6 py-4 border-t border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-3 shrink-0">
          {importResult ? (
            <>
              <button
                type="button"
                onClick={resetUploadState}
                className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface hover:border-electric-blue font-label text-label-lg cursor-pointer"
              >
                Import Another CSV
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer"
              >
                Done &amp; View Jobs
              </button>
            </>
          ) : (
            <>
              <p className="font-body text-body-sm text-on-surface-variant">
                {preview?.headerValid
                  ? `${preview.validRows.length} valid post(s) ready to save. Missing recruiter fields stay blank.`
                  : 'Upload a CSV file to preview valid, invalid, duplicate, and filtered-out rows before saving.'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={importing || parsing}
                  className="px-4 py-2 rounded bg-surface-container-high border border-outline text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                {preview?.headerValid && (
                  <button
                    type="button"
                    onClick={handleCommitImport}
                    disabled={importing || preview.validRows.length === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-blue font-label text-label-lg cursor-pointer disabled:opacity-50"
                  >
                    {importing && (
                      <Icon name="progress_activity" className="text-[16px] animate-spin" />
                    )}
                    <span>
                      {importing
                        ? 'Importing to Firestore...'
                        : `Import ${preview.validRows.length} Valid Job Post${
                            preview.validRows.length === 1 ? '' : 's'
                          }`}
                    </span>
                  </button>
                )}
              </div>
            </>
          )}
        </footer>
      </div>
    </div>
  );
};

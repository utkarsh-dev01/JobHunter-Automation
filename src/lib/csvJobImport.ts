import {
  AppSettings,
  EngagementType,
  JobPost,
  KeywordMonitor,
  WorkMode,
} from '../types';
import {
  VALIDATION_LIMITS,
  isValidEmailFormat,
  isValidHttpUrl,
  validateImportedJobPost,
} from './validation';

export const MAX_CSV_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_CSV_DATA_ROWS = 2000;

export const TARGET_RELEVANT_KEYWORDS = [
  'Java Developer',
  'C2C',
  'Bench',
  'Sales',
  'W2',
  'Full-Time',
  'Hotlist',
] as const;

export const CSV_REQUIRED_HEADERS = [
  'postedAt',
  'title',
  'company',
  'location',
  'engagement',
  'postText',
  'postUrl',
] as const;

export const CSV_OPTIONAL_HEADERS = [
  'recruiterName',
  'recruiterEmail',
  'workMode',
  'rateRange',
] as const;

export interface CsvImportFilterOptions {
  last24HoursOnly: boolean;
  unitedStatesOnly: boolean;
  relevantKeywordsOnly: boolean;
  applySettingsFilters: boolean;
}

export interface ParsedCsvValidCandidate {
  rowNumber: number;
  postedAtRaw: string;
  postedTimestamp: number;
  postedAgo: string;
  title: string;
  company: string;
  location: string;
  workMode: WorkMode;
  engagement: EngagementType;
  postText: string;
  postUrl: string;
  normalizedUrl: string;
  recruiterName: string;
  recruiterEmail: string;
  rateRange: string;
  keywords: string[];
  matchedKeywords: string[];
  excludedKeyword: string | null;
  matchScore: number;
  isUnitedStates: boolean;
  isLast24Hours: boolean;
  isRelevant: boolean;
}

export interface CsvInvalidRow {
  rowNumber: number;
  title: string;
  company: string;
  postUrl: string;
  errors: string[];
}

export interface CsvDuplicateRow {
  rowNumber: number;
  title: string;
  company: string;
  postUrl: string;
  normalizedUrl: string;
  duplicateSource: 'existing-workspace' | 'within-csv';
  reason: string;
}

export interface CsvFilteredOutRow {
  rowNumber: number;
  candidate: ParsedCsvValidCandidate;
  reasons: string[];
}

export interface CsvImportPreview {
  headerValid: boolean;
  headerErrors: string[];
  detectedHeaders: string[];
  totalDataRows: number;
  validRows: ParsedCsvValidCandidate[];
  invalidRows: CsvInvalidRow[];
  duplicateRows: CsvDuplicateRow[];
  filteredOutRows: CsvFilteredOutRow[];
  /** Validated & deduplicated rows before filterOptions are applied, for instant re-filtering. */
  deduplicatedValidCandidates: ParsedCsvValidCandidate[];
}

export interface CsvImportCommitResult {
  importedCount: number;
  importedRelevantCount: number;
  skippedDuplicateCount: number;
  skippedFilteredCount: number;
  skippedInvalidCount: number;
}

type CanonicalField =
  | 'postedAt'
  | 'title'
  | 'company'
  | 'location'
  | 'engagement'
  | 'postText'
  | 'postUrl'
  | 'recruiterName'
  | 'recruiterEmail'
  | 'workMode'
  | 'rateRange';

const HEADER_ALIAS_MAP: Record<string, CanonicalField> = {
  postedat: 'postedAt',
  posteddate: 'postedAt',
  postdate: 'postedAt',
  date: 'postedAt',
  timestamp: 'postedAt',
  createdat: 'postedAt',
  title: 'title',
  jobtitle: 'title',
  role: 'title',
  position: 'title',
  company: 'company',
  companyname: 'company',
  employer: 'company',
  organization: 'company',
  location: 'location',
  joblocation: 'location',
  city: 'location',
  region: 'location',
  engagement: 'engagement',
  engagementtype: 'engagement',
  employmenttype: 'engagement',
  jobtype: 'engagement',
  contracttype: 'engagement',
  type: 'engagement',
  posttext: 'postText',
  postsnippet: 'postText',
  description: 'postText',
  snippet: 'postText',
  text: 'postText',
  body: 'postText',
  content: 'postText',
  posturl: 'postUrl',
  linkedinurl: 'postUrl',
  joburl: 'postUrl',
  originalurl: 'postUrl',
  url: 'postUrl',
  link: 'postUrl',
  recruitername: 'recruiterName',
  recruiter: 'recruiterName',
  contactname: 'recruiterName',
  postername: 'recruiterName',
  author: 'recruiterName',
  recruiteremail: 'recruiterEmail',
  contactemail: 'recruiterEmail',
  email: 'recruiterEmail',
  workmode: 'workMode',
  remotetype: 'workMode',
  workplace: 'workMode',
  raterange: 'rateRange',
  rate: 'rateRange',
  compensation: 'rateRange',
  salary: 'rateRange',
};

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'trk',
  'trkinfo',
  'refid',
  'trackingid',
  'lipi',
  'midtoken',
  'midsig',
]);

const US_STATE_NAMES = [
  'alabama',
  'alaska',
  'arizona',
  'arkansas',
  'california',
  'colorado',
  'connecticut',
  'delaware',
  'florida',
  'georgia',
  'hawaii',
  'idaho',
  'illinois',
  'indiana',
  'iowa',
  'kansas',
  'kentucky',
  'louisiana',
  'maine',
  'maryland',
  'massachusetts',
  'michigan',
  'minnesota',
  'mississippi',
  'missouri',
  'montana',
  'nebraska',
  'nevada',
  'new hampshire',
  'new jersey',
  'new mexico',
  'new york',
  'north carolina',
  'north dakota',
  'ohio',
  'oklahoma',
  'oregon',
  'pennsylvania',
  'rhode island',
  'south carolina',
  'south dakota',
  'tennessee',
  'texas',
  'utah',
  'vermont',
  'virginia',
  'washington',
  'west virginia',
  'wisconsin',
  'wyoming',
  'district of columbia',
];

const US_STATE_CODE_REGEX =
  /(?:,\s*|\s\(?)(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)(?:\b|\)|$)/;

const NON_US_COUNTRIES_REGEX =
  /\b(india|united kingdom|uk|england|scotland|canada|ontario|toronto|vancouver|montreal|germany|berlin|munich|france|paris|australia|sydney|melbourne|singapore|dubai|uae|netherlands|ireland|dublin|philippines|mexico|brazil|hyderabad|bengaluru|bangalore|pune|chennai|noida|gurgaon|mumbai)\b/i;

const TECH_KEYWORD_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Java Developer', regex: /\bjava\s+(?:developer|engineer|architect|lead)\b/i },
  { label: 'Java', regex: /\bjava(?:\s*\d+)?\b/i },
  { label: 'Spring Boot', regex: /\bspring\s*boot\b/i },
  { label: 'Microservices', regex: /\bmicroservices\b/i },
  { label: 'Kafka', regex: /\bkafka\b/i },
  { label: 'AWS', regex: /\baws\b/i },
  { label: 'Kubernetes', regex: /\b(?:kubernetes|k8s|eks)\b/i },
  { label: 'React', regex: /\breact(?:\.js|js)?\b/i },
  { label: 'Docker', regex: /\bdocker\b/i },
  { label: 'C2C', regex: /\b(?:c2c|corp[\s-]*to[\s-]*corp)\b/i },
  { label: 'W2', regex: /\bw[\s-]*2\b/i },
  { label: 'Full-Time', regex: /\bfull[\s-]*time\b/i },
  { label: 'Hotlist', regex: /\bhot[\s-]*list\b/i },
  { label: 'Bench', regex: /\bbench\b/i },
  { label: 'Sales', regex: /\bsales\b/i },
];

export function isJobPostImported(job: Pick<JobPost, 'id'>): boolean {
  return job.id.startsWith('csv-');
}

export function normalizePostUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);
  const protocol = parsed.protocol.toLowerCase();
  const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (!pathname) pathname = '/';

  const keptParams: Array<[string, string]> = [];
  parsed.searchParams.forEach((value, key) => {
    if (!TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
      keptParams.push([key, value]);
    }
  });
  keptParams.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const queryStr =
    keptParams.length > 0
      ? `?${keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
      : '';

  const portPart = parsed.port ? `:${parsed.port}` : '';
  return `${protocol}//${hostname}${portPart}${pathname === '/' && !queryStr ? '' : pathname}${queryStr}`;
}

export function isUnitedStatesLocation(location: string, postText = ''): boolean {
  const loc = location.trim();
  const locLower = loc.toLowerCase();

  if (NON_US_COUNTRIES_REGEX.test(locLower) && !/\b(united states|usa|u\.s\.a\.|u\.s\.)\b/i.test(locLower)) {
    return false;
  }

  if (
    /\b(united states|usa|u\.s\.a\.|u\.s\.|us\s*remote|remote\s*us|remote\s*[-–/]\s*us|remote\s*\(us\)|us\s*only)\b/i.test(
      locLower
    ) ||
    /(?:^|[\s,(/])us(?:$|[\s,)/])/i.test(locLower)
  ) {
    return true;
  }

  if (US_STATE_CODE_REGEX.test(loc)) {
    return true;
  }

  if (US_STATE_NAMES.some((state) => new RegExp(`\\b${state}\\b`, 'i').test(locLower))) {
    return true;
  }

  // Fallback: if location is simply "Remote" without country, inspect postText for explicit US markers
  if (/^remote$/i.test(locLower) && postText) {
    const snippetLower = postText.toLowerCase();
    if (
      /\b(united states|usa|u\.s\.|us\s*based|us\s*remote|remote\s*(?:in|within)\s*(?:the\s*)?us)\b/i.test(
        snippetLower
      )
    ) {
      return true;
    }
  }

  return false;
}

export function isWithinLast24Hours(
  postedTimestamp: number,
  referenceNow = Date.now()
): boolean {
  if (!Number.isFinite(postedTimestamp)) return false;
  const ageMs = referenceNow - postedTimestamp;
  return ageMs <= 24 * 60 * 60 * 1000 && ageMs >= -5 * 60 * 1000;
}

export function matchesTargetKeywordTerm(searchableLower: string, term: string): boolean {
  const normalized = term.trim().toLowerCase();
  if (!normalized) return false;

  if (normalized === 'java developer') {
    return (
      /\bjava\s+(?:developer|engineer|architect|lead)\b/i.test(searchableLower) ||
      (/\bjava\b/i.test(searchableLower) && /\bdeveloper\b/i.test(searchableLower))
    );
  }
  if (normalized === 'full-time' || normalized === 'full time') {
    return /\bfull[\s-]*time\b/i.test(searchableLower);
  }
  if (normalized === 'c2c') {
    return /\b(?:c2c|corp[\s-]*to[\s-]*corp)\b/i.test(searchableLower);
  }
  if (normalized === 'w2') {
    return /\bw[\s-]*2\b/i.test(searchableLower);
  }
  if (normalized === 'hotlist') {
    return /\bhot[\s-]*list\b/i.test(searchableLower);
  }
  if (normalized === 'bench') {
    return /\bbench\b/i.test(searchableLower);
  }
  if (normalized === 'sales') {
    return /\bsales\b/i.test(searchableLower);
  }

  return searchableLower.includes(normalized);
}

export function evaluateKeywordAndSettingsRelevance(
  input: {
    title: string;
    postText: string;
    engagement: EngagementType;
    keywords?: string[];
  },
  settings: AppSettings,
  monitors: KeywordMonitor[]
): {
  matchesRelevantKeywords: boolean;
  matchedKeywords: string[];
  excludedKeyword: string | null;
  engagementAllowedBySettings: boolean;
} {
  const searchable = `${input.title} ${input.postText} ${input.engagement} ${(input.keywords || []).join(' ')}`;
  const searchableLower = searchable.toLowerCase();

  let excludedKeyword: string | null = null;
  for (const rawExcl of settings.excludedKeywords) {
    const excl = rawExcl.trim().toLowerCase();
    if (excl && searchableLower.includes(excl)) {
      excludedKeyword = rawExcl.trim();
      break;
    }
  }

  const matchedKeywords: string[] = [];
  for (const kw of TARGET_RELEVANT_KEYWORDS) {
    if (matchesTargetKeywordTerm(searchableLower, kw)) {
      matchedKeywords.push(kw);
    }
  }

  // Also check active monitor queries/significant tokens
  for (const mon of monitors) {
    if (!mon.active) continue;
    const cleanQuery = mon.query.replace(/["']/g, ' ').trim();
    if (!cleanQuery) continue;
    const queryLower = cleanQuery.toLowerCase();
    if (searchableLower.includes(queryLower) && !matchedKeywords.includes(mon.query)) {
      matchedKeywords.push(mon.query.slice(0, VALIDATION_LIMITS.JOB_KEYWORD_LEN_MAX));
      continue;
    }
    const tokens = cleanQuery
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 3 && !['and', 'or', 'not', 'the', 'for', 'with'].includes(t.toLowerCase()));
    if (tokens.length > 0 && tokens.every((t) => searchableLower.includes(t.toLowerCase()))) {
      const label = mon.query.slice(0, VALIDATION_LIMITS.JOB_KEYWORD_LEN_MAX);
      if (!matchedKeywords.includes(label)) {
        matchedKeywords.push(label);
      }
    }
  }

  const engagementAllowedBySettings =
    settings.targetEngagements.length === 0 ||
    settings.targetEngagements.includes(input.engagement);

  return {
    matchesRelevantKeywords: matchedKeywords.length > 0 && excludedKeyword === null,
    matchedKeywords,
    excludedKeyword,
    engagementAllowedBySettings,
  };
}

function normalizeHeaderName(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

function normalizeEngagement(raw: string): EngagementType | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleaned) return null;
  if (
    cleaned === 'c2c' ||
    cleaned === 'corp-to-corp' ||
    cleaned === 'corp to corp' ||
    cleaned === 'c2c / 1099' ||
    cleaned === '1099 / c2c'
  ) {
    return 'C2C';
  }
  if (cleaned === 'w2' || cleaned === 'w-2' || cleaned === 'w2 contract') {
    return 'W2';
  }
  if (
    cleaned === 'hotlist' ||
    cleaned === 'hot list' ||
    cleaned === 'bench' ||
    cleaned === 'bench sales'
  ) {
    return 'Hotlist';
  }
  if (
    cleaned === 'full-time' ||
    cleaned === 'full time' ||
    cleaned === 'fulltime' ||
    cleaned === 'fte' ||
    cleaned === 'permanent'
  ) {
    return 'Full-time';
  }
  return null;
}

function normalizeWorkMode(
  rawWorkMode: string | undefined,
  location: string,
  postText: string
): { workMode: WorkMode; valid: boolean } {
  if (rawWorkMode !== undefined && rawWorkMode.trim() !== '') {
    const cleaned = rawWorkMode.trim().toLowerCase();
    if (cleaned === 'remote') return { workMode: 'Remote', valid: true };
    if (cleaned === 'hybrid') return { workMode: 'Hybrid', valid: true };
    if (cleaned === 'on-site' || cleaned === 'onsite' || cleaned === 'on site') {
      return { workMode: 'On-site', valid: true };
    }
    return { workMode: 'Remote', valid: false };
  }

  const combined = `${location} ${postText}`.toLowerCase();
  if (/\bhybrid\b/.test(combined)) return { workMode: 'Hybrid', valid: true };
  if (/\bon[\s-]?site\b/.test(combined)) return { workMode: 'On-site', valid: true };
  return { workMode: 'Remote', valid: true };
}

function parsePostedAt(
  raw: string,
  referenceNow: number
): { timestamp: number; postedAgo: string; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { timestamp: 0, postedAgo: '', error: 'postedAt date/timestamp is required.' };
  }

  let ts = NaN;
  if (/^\d{10}$/.test(trimmed)) {
    ts = Number(trimmed) * 1000;
  } else if (/^\d{13}$/.test(trimmed)) {
    ts = Number(trimmed);
  } else {
    ts = Date.parse(trimmed);
  }

  if (!Number.isFinite(ts) || Number.isNaN(ts)) {
    return {
      timestamp: 0,
      postedAgo: '',
      error: `Invalid postedAt date "${trimmed}". Use ISO-8601 (e.g. 2026-12-03T10:30:00Z) or YYYY-MM-DD.`,
    };
  }

  const minDate = Date.UTC(2000, 0, 1);
  const maxDate = referenceNow + 24 * 60 * 60 * 1000;
  if (ts < minDate || ts > maxDate) {
    return {
      timestamp: 0,
      postedAgo: '',
      error: `postedAt date "${trimmed}" is out of valid range.`,
    };
  }

  const diffMs = Math.max(0, referenceNow - ts);
  const mins = Math.floor(diffMs / 60000);
  let postedAgo = 'Just now';
  if (mins >= 1 && mins < 60) {
    postedAgo = `${mins}m ago`;
  } else if (mins >= 60 && mins < 24 * 60) {
    postedAgo = `${Math.floor(mins / 60)}h ago`;
  } else if (mins >= 24 * 60 && mins < 30 * 24 * 60) {
    postedAgo = `${Math.floor(mins / (24 * 60))}d ago`;
  } else if (mins >= 30 * 24 * 60) {
    postedAgo = new Date(ts).toISOString().slice(0, 10);
  }

  return {
    timestamp: ts,
    postedAgo: postedAgo.slice(0, VALIDATION_LIMITS.JOB_POSTED_AGO_MAX),
  };
}

function extractJobKeywords(
  title: string,
  postText: string,
  engagement: EngagementType
): string[] {
  const combined = `${title} ${postText} ${engagement}`;
  const found: string[] = [];

  for (const item of TECH_KEYWORD_PATTERNS) {
    if (item.regex.test(combined)) {
      if (
        item.label.length <= VALIDATION_LIMITS.JOB_KEYWORD_LEN_MAX &&
        !found.includes(item.label)
      ) {
        found.push(item.label);
      }
    }
    if (found.length >= VALIDATION_LIMITS.JOB_KEYWORDS_MAX) break;
  }

  if (found.length === 0 && engagement.length <= VALIDATION_LIMITS.JOB_KEYWORD_LEN_MAX) {
    found.push(engagement);
  }

  return found.slice(0, VALIDATION_LIMITS.JOB_KEYWORDS_MAX);
}

function computeImportMatchScore(input: {
  title: string;
  postText: string;
  engagement: EngagementType;
  matchedKeywords: string[];
  excludedKeyword: string | null;
  engagementAllowedBySettings: boolean;
  isUnitedStates: boolean;
  isLast24Hours: boolean;
}): number {
  if (input.excludedKeyword) {
    return 35;
  }

  const searchable = `${input.title} ${input.postText} ${input.engagement}`.toLowerCase();
  if (input.matchedKeywords.length === 0) {
    return input.engagementAllowedBySettings ? 62 : 48;
  }

  let score = 85;
  if (matchesTargetKeywordTerm(searchable, 'Java Developer')) score += 5;
  if (matchesTargetKeywordTerm(searchable, 'C2C')) score += 3;
  if (matchesTargetKeywordTerm(searchable, 'Bench') || matchesTargetKeywordTerm(searchable, 'Sales')) {
    score += 2;
  }
  if (input.isUnitedStates) score += 2;
  if (input.isLast24Hours) score += 2;
  if (!input.engagementAllowedBySettings) score = Math.min(score, 74);

  return Math.max(0, Math.min(100, score));
}

export interface RawCsvRow {
  rowNumber: number;
  cells: string[];
}

export function parseCsvRecords(csvText: string): {
  rows: RawCsvRow[];
  parseError: string | null;
} {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  if (!cleanText.trim()) {
    return { rows: [], parseError: 'The uploaded CSV file is empty.' };
  }

  const rows: RawCsvRow[] = [];
  let currentCells: string[] = [];
  let currentValue = '';
  let inQuotes = false;
  let currentLineNumber = 1;
  let rowStartLine = 1;

  const pushCell = () => {
    currentCells.push(currentValue);
    currentValue = '';
  };

  const pushRow = () => {
    const isCompletelyBlank =
      currentCells.length === 1 && currentCells[0].trim() === '';
    if (!isCompletelyBlank) {
      rows.push({
        rowNumber: rowStartLine,
        cells: currentCells,
      });
    }
    currentCells = [];
  };

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleanText[i + 1] === '"') {
          currentValue += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') {
          currentLineNumber += 1;
        } else if (ch === '\r') {
          if (cleanText[i + 1] === '\n') {
            currentValue += '\n';
            i += 1;
            currentLineNumber += 1;
            continue;
          }
          currentLineNumber += 1;
        }
        currentValue += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentValue.length === 0) {
        inQuotes = true;
      } else {
        return {
          rows: [],
          parseError: `Malformed quote in CSV around line ${currentLineNumber}. Quote characters inside fields must be enclosed and escaped as "".`,
        };
      }
    } else if (ch === ',') {
      pushCell();
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleanText[i + 1] === '\n') {
        i += 1;
      }
      pushCell();
      pushRow();
      currentLineNumber += 1;
      rowStartLine = currentLineNumber;
    } else {
      currentValue += ch;
    }
  }

  if (inQuotes) {
    return {
      rows: [],
      parseError: `Unclosed quoted field starting near line ${rowStartLine}. Check for missing closing quotes in your CSV.`,
    };
  }

  if (currentValue.length > 0 || currentCells.length > 0) {
    pushCell();
    pushRow();
  }

  return { rows, parseError: null };
}

export function applyImportFilters(
  deduplicatedValidCandidates: ParsedCsvValidCandidate[],
  filterOptions: CsvImportFilterOptions
): {
  validRows: ParsedCsvValidCandidate[];
  filteredOutRows: CsvFilteredOutRow[];
} {
  const validRows: ParsedCsvValidCandidate[] = [];
  const filteredOutRows: CsvFilteredOutRow[] = [];

  for (const candidate of deduplicatedValidCandidates) {
    const reasons: string[] = [];

    if (filterOptions.applySettingsFilters) {
      if (candidate.excludedKeyword) {
        reasons.push(`Contains excluded keyword "${candidate.excludedKeyword}" (Settings)`);
      }
      // Note: engagementAllowedBySettings is captured via score / check; re-evaluate below cleanly
    }

    if (filterOptions.last24HoursOnly && !candidate.isLast24Hours) {
      reasons.push('Posted more than 24 hours ago');
    }

    if (filterOptions.unitedStatesOnly && !candidate.isUnitedStates) {
      reasons.push(`Location "${candidate.location}" is outside United States filter`);
    }

    if (filterOptions.relevantKeywordsOnly && candidate.matchedKeywords.length === 0) {
      reasons.push(
        'Does not match relevant keywords (Java Developer, C2C, Bench, Sales, W2, Full-Time, Hotlist, or active monitors)'
      );
    }

    if (reasons.length > 0) {
      filteredOutRows.push({
        rowNumber: candidate.rowNumber,
        candidate,
        reasons,
      });
    } else {
      validRows.push(candidate);
    }
  }

  return { validRows, filteredOutRows };
}

export function reapplyCsvImportFilters(
  preview: CsvImportPreview,
  settings: AppSettings,
  filterOptions: CsvImportFilterOptions
): CsvImportPreview {
  if (!preview.headerValid) return preview;

  const validRows: ParsedCsvValidCandidate[] = [];
  const filteredOutRows: CsvFilteredOutRow[] = [];

  for (const candidate of preview.deduplicatedValidCandidates) {
    const reasons: string[] = [];

    if (filterOptions.applySettingsFilters) {
      if (candidate.excludedKeyword) {
        reasons.push(`Contains excluded keyword "${candidate.excludedKeyword}" (Settings)`);
      }
      if (
        settings.targetEngagements.length > 0 &&
        !settings.targetEngagements.includes(candidate.engagement)
      ) {
        reasons.push(
          `Engagement "${candidate.engagement}" is outside Settings target engagements (${settings.targetEngagements.join(', ')})`
        );
      }
    }

    if (filterOptions.last24HoursOnly && !candidate.isLast24Hours) {
      reasons.push('Posted more than 24 hours ago');
    }

    if (filterOptions.unitedStatesOnly && !candidate.isUnitedStates) {
      reasons.push(`Location "${candidate.location}" is outside United States filter`);
    }

    if (filterOptions.relevantKeywordsOnly && candidate.matchedKeywords.length === 0) {
      reasons.push(
        'Does not match relevant keywords (Java Developer, C2C, Bench, Sales, W2, Full-Time, Hotlist, or active monitors)'
      );
    }

    if (reasons.length > 0) {
      filteredOutRows.push({
        rowNumber: candidate.rowNumber,
        candidate,
        reasons,
      });
    } else {
      validRows.push(candidate);
    }
  }

  return {
    ...preview,
    validRows,
    filteredOutRows,
  };
}

export function parseAndValidateJobCsv(
  csvText: string,
  existingJobs: JobPost[],
  settings: AppSettings,
  monitors: KeywordMonitor[],
  filterOptions: CsvImportFilterOptions,
  referenceNow = Date.now()
): CsvImportPreview {
  const { rows, parseError } = parseCsvRecords(csvText);

  if (parseError) {
    return {
      headerValid: false,
      headerErrors: [parseError],
      detectedHeaders: [],
      totalDataRows: 0,
      validRows: [],
      invalidRows: [],
      duplicateRows: [],
      filteredOutRows: [],
      deduplicatedValidCandidates: [],
    };
  }

  if (rows.length === 0) {
    return {
      headerValid: false,
      headerErrors: ['No CSV rows found. Please upload a valid CSV file with a header row.'],
      detectedHeaders: [],
      totalDataRows: 0,
      validRows: [],
      invalidRows: [],
      duplicateRows: [],
      filteredOutRows: [],
      deduplicatedValidCandidates: [],
    };
  }

  const headerRow = rows[0];
  const detectedHeaders = headerRow.cells.map((c) => c.replace(/^\uFEFF/, '').trim());
  const headerErrors: string[] = [];

  if (detectedHeaders.length === 0 || detectedHeaders.every((h) => h === '')) {
    headerErrors.push('CSV header row is empty.');
  }

  const fieldColumnIndex: Partial<Record<CanonicalField, number>> = {};
  const duplicateHeaders: string[] = [];

  detectedHeaders.forEach((rawHeader, idx) => {
    const normalized = normalizeHeaderName(rawHeader);
    if (!normalized) return;
    const mapped = HEADER_ALIAS_MAP[normalized];
    if (mapped) {
      if (fieldColumnIndex[mapped] !== undefined) {
        duplicateHeaders.push(rawHeader);
      } else {
        fieldColumnIndex[mapped] = idx;
      }
    }
  });

  if (duplicateHeaders.length > 0) {
    headerErrors.push(`Duplicate mapped CSV column(s): ${duplicateHeaders.join(', ')}.`);
  }

  const missingHeaders = CSV_REQUIRED_HEADERS.filter(
    (reqField) => fieldColumnIndex[reqField] === undefined
  );
  if (missingHeaders.length > 0) {
    headerErrors.push(
      `Missing required CSV header(s): ${missingHeaders.join(', ')}. Required headers: ${CSV_REQUIRED_HEADERS.join(', ')}.`
    );
  }

  const dataRows = rows.slice(1);
  if (dataRows.length === 0 && headerErrors.length === 0) {
    headerErrors.push('CSV contains a header row but zero job-post data rows.');
  }
  if (dataRows.length > MAX_CSV_DATA_ROWS) {
    headerErrors.push(
      `CSV contains ${dataRows.length} rows, exceeding the ${MAX_CSV_DATA_ROWS}-row per-upload limit.`
    );
  }

  if (headerErrors.length > 0) {
    return {
      headerValid: false,
      headerErrors,
      detectedHeaders,
      totalDataRows: dataRows.length,
      validRows: [],
      invalidRows: [],
      duplicateRows: [],
      filteredOutRows: [],
      deduplicatedValidCandidates: [],
    };
  }

  const existingUrlSet = new Set<string>();
  for (const job of existingJobs) {
    if (!job.linkedinUrl) continue;
    try {
      existingUrlSet.add(normalizePostUrl(job.linkedinUrl));
    } catch {
      existingUrlSet.add(job.linkedinUrl.trim().toLowerCase());
    }
  }
  const seenCsvUrls = new Set<string>();

  const invalidRows: CsvInvalidRow[] = [];
  const duplicateRows: CsvDuplicateRow[] = [];
  const deduplicatedValidCandidates: ParsedCsvValidCandidate[] = [];

  const getCell = (cells: string[], field: CanonicalField): string => {
    const idx = fieldColumnIndex[field];
    if (idx === undefined || idx >= cells.length) return '';
    return cells[idx].trim();
  };

  for (const row of dataRows) {
    const rowErrors: string[] = [];

    if (row.cells.length !== detectedHeaders.length) {
      rowErrors.push(
        `Column count mismatch: expected ${detectedHeaders.length} column(s), found ${row.cells.length}.`
      );
    }

    const postedAtRaw = getCell(row.cells, 'postedAt');
    const title = getCell(row.cells, 'title');
    const company = getCell(row.cells, 'company');
    const location = getCell(row.cells, 'location');
    const engagementRaw = getCell(row.cells, 'engagement');
    const postText = getCell(row.cells, 'postText');
    const postUrl = getCell(row.cells, 'postUrl');
    const recruiterName = getCell(row.cells, 'recruiterName');
    const recruiterEmail = getCell(row.cells, 'recruiterEmail');
    const workModeRaw =
      fieldColumnIndex.workMode !== undefined ? getCell(row.cells, 'workMode') : undefined;
    const rateRange =
      fieldColumnIndex.rateRange !== undefined ? getCell(row.cells, 'rateRange') : '';

    const parsedDate = parsePostedAt(postedAtRaw, referenceNow);
    if (parsedDate.error) {
      rowErrors.push(parsedDate.error);
    }

    if (!title) {
      rowErrors.push('title is required.');
    } else if (title.length > VALIDATION_LIMITS.JOB_TITLE_MAX) {
      rowErrors.push(
        `title exceeds ${VALIDATION_LIMITS.JOB_TITLE_MAX} characters (${title.length}).`
      );
    }

    if (!company) {
      rowErrors.push('company is required.');
    } else if (company.length > VALIDATION_LIMITS.JOB_COMPANY_MAX) {
      rowErrors.push(
        `company exceeds ${VALIDATION_LIMITS.JOB_COMPANY_MAX} characters (${company.length}).`
      );
    }

    if (!location) {
      rowErrors.push('location is required.');
    } else if (location.length > VALIDATION_LIMITS.JOB_LOCATION_MAX) {
      rowErrors.push(
        `location exceeds ${VALIDATION_LIMITS.JOB_LOCATION_MAX} characters (${location.length}).`
      );
    }

    const engagement = normalizeEngagement(engagementRaw);
    if (!engagement) {
      rowErrors.push(
        engagementRaw
          ? `Unsupported engagement "${engagementRaw}". Use C2C, W2, Hotlist, or Full-Time.`
          : 'engagement is required (C2C, W2, Hotlist, or Full-Time).'
      );
    }

    const workModeCheck = normalizeWorkMode(workModeRaw, location, postText);
    if (!workModeCheck.valid) {
      rowErrors.push(
        `Invalid workMode "${workModeRaw}". Use Remote, Hybrid, or On-site.`
      );
    }

    if (!postText) {
      rowErrors.push('postText is required.');
    } else if (postText.length > VALIDATION_LIMITS.JOB_SNIPPET_MAX) {
      rowErrors.push(
        `postText exceeds ${VALIDATION_LIMITS.JOB_SNIPPET_MAX} characters (${postText.length}).`
      );
    }

    let normalizedUrl = '';
    if (!postUrl) {
      rowErrors.push('postUrl is required for URL validation and duplicate detection.');
    } else if (postUrl.length > VALIDATION_LIMITS.JOB_URL_MAX) {
      rowErrors.push(
        `postUrl exceeds ${VALIDATION_LIMITS.JOB_URL_MAX} characters (${postUrl.length}).`
      );
    } else if (!isValidHttpUrl(postUrl)) {
      rowErrors.push('postUrl must be a valid http:// or https:// URL.');
    } else {
      try {
        normalizedUrl = normalizePostUrl(postUrl);
      } catch {
        rowErrors.push('postUrl could not be parsed as a valid URL.');
      }
    }

    // Recruiter info is strictly optional and NEVER invented if absent
    if (recruiterName.length > VALIDATION_LIMITS.JOB_RECRUITER_NAME_MAX) {
      rowErrors.push(
        `recruiterName exceeds ${VALIDATION_LIMITS.JOB_RECRUITER_NAME_MAX} characters (${recruiterName.length}).`
      );
    }

    if (recruiterEmail) {
      if (recruiterEmail.length > VALIDATION_LIMITS.JOB_RECRUITER_EMAIL_MAX) {
        rowErrors.push(
          `recruiterEmail exceeds ${VALIDATION_LIMITS.JOB_RECRUITER_EMAIL_MAX} characters.`
        );
      } else if (!isValidEmailFormat(recruiterEmail)) {
        rowErrors.push(`recruiterEmail "${recruiterEmail}" is not a valid email address.`);
      }
    }

    if (rateRange.length > VALIDATION_LIMITS.JOB_RATE_RANGE_MAX) {
      rowErrors.push(
        `rateRange exceeds ${VALIDATION_LIMITS.JOB_RATE_RANGE_MAX} characters (${rateRange.length}).`
      );
    }

    if (rowErrors.length > 0 || !engagement) {
      invalidRows.push({
        rowNumber: row.rowNumber,
        title: title || '(Missing title)',
        company: company || '(Missing company)',
        postUrl,
        errors: rowErrors,
      });
      continue;
    }

    // Duplicate detection by normalized original post URL
    if (existingUrlSet.has(normalizedUrl)) {
      duplicateRows.push({
        rowNumber: row.rowNumber,
        title,
        company,
        postUrl,
        normalizedUrl,
        duplicateSource: 'existing-workspace',
        reason: 'Matches an existing job post URL already saved in your workspace.',
      });
      continue;
    }
    if (seenCsvUrls.has(normalizedUrl)) {
      duplicateRows.push({
        rowNumber: row.rowNumber,
        title,
        company,
        postUrl,
        normalizedUrl,
        duplicateSource: 'within-csv',
        reason: 'Duplicate postUrl repeated earlier inside this CSV file.',
      });
      continue;
    }
    seenCsvUrls.add(normalizedUrl);

    const keywords = extractJobKeywords(title, postText, engagement);
    const relevance = evaluateKeywordAndSettingsRelevance(
      { title, postText, engagement, keywords },
      settings,
      monitors
    );
    const isUS = isUnitedStatesLocation(location, postText);
    const is24h = isWithinLast24Hours(parsedDate.timestamp, referenceNow);
    const matchScore = computeImportMatchScore({
      title,
      postText,
      engagement,
      matchedKeywords: relevance.matchedKeywords,
      excludedKeyword: relevance.excludedKeyword,
      engagementAllowedBySettings: relevance.engagementAllowedBySettings,
      isUnitedStates: isUS,
      isLast24Hours: is24h,
    });

    const payloadCheck = validateImportedJobPost({
      title,
      company,
      location,
      workMode: workModeCheck.workMode,
      engagement,
      recruiterName,
      recruiterEmail,
      postedAgo: parsedDate.postedAgo,
      postedTimestamp: parsedDate.timestamp,
      matchScore,
      keywords,
      rateRange,
      linkedinUrl: postUrl,
      postSnippet: postText,
    });

    if (!payloadCheck.valid) {
      invalidRows.push({
        rowNumber: row.rowNumber,
        title,
        company,
        postUrl,
        errors: [payloadCheck.error],
      });
      continue;
    }

    deduplicatedValidCandidates.push({
      rowNumber: row.rowNumber,
      postedAtRaw,
      postedTimestamp: parsedDate.timestamp,
      postedAgo: parsedDate.postedAgo,
      title,
      company,
      location,
      workMode: workModeCheck.workMode,
      engagement,
      postText,
      postUrl,
      normalizedUrl,
      recruiterName,
      recruiterEmail,
      rateRange,
      keywords,
      matchedKeywords: relevance.matchedKeywords,
      excludedKeyword: relevance.excludedKeyword,
      matchScore,
      isUnitedStates: isUS,
      isLast24Hours: is24h,
      isRelevant: relevance.matchesRelevantKeywords && relevance.engagementAllowedBySettings,
    });
  }

  const basePreview: CsvImportPreview = {
    headerValid: true,
    headerErrors: [],
    detectedHeaders,
    totalDataRows: dataRows.length,
    validRows: [],
    invalidRows,
    duplicateRows,
    filteredOutRows: [],
    deduplicatedValidCandidates,
  };

  return reapplyCsvImportFilters(basePreview, settings, filterOptions);
}

export function buildSampleJobsCsv(referenceNow = Date.now()): string {
  const twoHoursAgo = new Date(referenceNow - 2 * 3600 * 1000).toISOString();
  const sixHoursAgo = new Date(referenceNow - 6 * 3600 * 1000).toISOString();
  const tenHoursAgo = new Date(referenceNow - 10 * 3600 * 1000).toISOString();
  const threeDaysAgo = new Date(referenceNow - 72 * 3600 * 1000).toISOString();

  const rows = [
    [
      'postedAt',
      'title',
      'company',
      'location',
      'engagement',
      'postText',
      'postUrl',
      'recruiterName',
      'recruiterEmail',
    ],
    [
      twoHoursAgo,
      'Senior Java Developer (Spring Boot / AWS)',
      'BluePeak Cloud Systems',
      'Austin, TX (Remote)',
      'C2C',
      'Immediate C2C requirement for a Senior Java Developer with Spring Boot 3, Kafka, and AWS EKS in the United States. Send consultant profiles.',
      'https://example-jobs.com/posts/bluepeak-java-c2c-101',
      'Maya Lin',
      'maya.lin@bluepeakcloud.com',
    ],
    [
      sixHoursAgo,
      'Bench Sales & Hotlist Account Coordinator',
      'Summit Staffing Partners',
      'Dallas, TX (Hybrid)',
      'Hotlist',
      'Sharing our updated US Bench Sales Hotlist for Java, Cloud, and React C2C consultants ready for immediate deployment.',
      'https://example-jobs.com/posts/summit-hotlist-102',
      '',
      '',
    ],
    [
      tenHoursAgo,
      'Lead Java Microservices Engineer',
      'Harborline Financial',
      'New York, NY (Full-Time)',
      'Full-Time',
      'Full-Time engineering opening for a Java Developer building payment settlement APIs in New York (W2 / Full-Time US citizens or GC).',
      'https://example-jobs.com/posts/harborline-java-ft-103',
      'Daniel Ortiz',
      'd.ortiz@harborlinefin.com',
    ],
    [
      threeDaysAgo,
      'Java Platform Engineer (W2)',
      'Northern Lights Tech',
      'Toronto, Canada',
      'W2',
      'W2 Java backend opportunity based in Toronto, Canada.',
      'https://example-jobs.com/posts/northern-lights-w2-104',
      '',
      '',
    ],
  ];

  return rows
    .map((cells) =>
      cells
        .map((cell) => {
          if (/[",\r\n]/.test(cell)) {
            return `"${cell.replace(/"/g, '""')}"`;
          }
          return cell;
        })
        .join(',')
    )
    .join('\n');
}

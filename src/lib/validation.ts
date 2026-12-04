import {
  AppSettings,
  EmailMessage,
  EmailTemplate,
  EngagementType,
  KeywordMonitor,
  OutreachStatus,
  Recruiter,
  VerificationStatus,
} from '../types';

export const VALIDATION_LIMITS = {
  MONITOR_QUERY_MAX: 200,
  MONITOR_REGION_MAX: 120,
  SCAN_QUERY_MAX: 200,
  SCAN_FIRST_TOKEN_MAX: 170,
  RECRUITER_NAME_MAX: 120,
  RECRUITER_TITLE_MAX: 140,
  RECRUITER_COMPANY_MAX: 160,
  RECRUITER_EMAIL_MAX: 254,
  RECRUITER_LINKEDIN_MAX: 500,
  RECRUITER_PHONE_MAX: 40,
  RECRUITER_LOCATION_MAX: 120,
  RECRUITER_SPECIALTY_MAX: 160,
  RECRUITER_NOTES_MAX: 1500,
  EMAIL_RECIPIENT_MAX: 254,
  EMAIL_SUBJECT_MAX: 300,
  EMAIL_BODY_MAX: 6000,
  EMAIL_TEMPLATE_NAME_MAX: 120,
  EMAIL_REJECTION_REASON_MAX: 500,
  TEMPLATE_NAME_MAX: 120,
  TEMPLATE_CATEGORY_MAX: 80,
  TEMPLATE_SUBJECT_MAX: 300,
  TEMPLATE_BODY_MAX: 6000,
  SETTINGS_SCAN_INTERVAL_MIN: 5,
  SETTINGS_SCAN_INTERVAL_MAX: 1440,
  SETTINGS_DAILY_EMAIL_MIN: 1,
  SETTINGS_DAILY_EMAIL_MAX: 1000,
  SETTINGS_TIME_MAX: 16,
  SETTINGS_SENDER_NAME_MAX: 120,
  SETTINGS_SENDER_EMAIL_MAX: 254,
  SETTINGS_SIGNATURE_MAX: 1000,
  SETTINGS_EXCLUDED_KEYWORDS_MAX: 50,
  SETTINGS_EXCLUDED_KEYWORD_LEN_MAX: 80,
  SETTINGS_TARGET_ENGAGEMENTS_MAX: 10,
  SETTINGS_TARGET_ENGAGEMENT_LEN_MAX: 40,
  JOB_TITLE_MAX: 200,
  JOB_COMPANY_MAX: 160,
  JOB_LOCATION_MAX: 160,
  JOB_RECRUITER_NAME_MAX: 120,
  JOB_RECRUITER_EMAIL_MAX: 254,
  JOB_POSTED_AGO_MAX: 60,
  JOB_KEYWORDS_MAX: 15,
  JOB_KEYWORD_LEN_MAX: 60,
  JOB_RATE_RANGE_MAX: 80,
  JOB_URL_MAX: 500,
  JOB_SNIPPET_MAX: 2000,
} as const;

export type ValidationResult = { valid: true } | { valid: false; error: string };

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HTTP_URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const TIME_24H_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const VALID_MONITOR_ENGAGEMENTS: ReadonlyArray<KeywordMonitor['engagement']> = [
  'C2C',
  'W2',
  'Hotlist',
  'Full-time',
  'All',
];

const VALID_ENGAGEMENTS: ReadonlyArray<EngagementType> = [
  'C2C',
  'W2',
  'Hotlist',
  'Full-time',
];

const VALID_VERIFICATION_STATUSES: ReadonlyArray<VerificationStatus> = [
  'Verified',
  'Pending',
  'Bounced',
];

const VALID_OUTREACH_STATUSES: ReadonlyArray<OutreachStatus> = [
  'Not Contacted',
  'Queued',
  'Contacted',
  'Replied',
];

export function isValidEmailFormat(email: string): boolean {
  return EMAIL_FORMAT_REGEX.test(email.trim());
}

export function isValidHttpUrl(url: string): boolean {
  return HTTP_URL_REGEX.test(url.trim());
}

export function validateMonitorQuery(query: string): ValidationResult {
  const trimmed = query.trim();
  if (!trimmed) {
    return { valid: false, error: 'Search query is required.' };
  }
  if (trimmed.length > VALIDATION_LIMITS.MONITOR_QUERY_MAX) {
    return {
      valid: false,
      error: `Search query must be ${VALIDATION_LIMITS.MONITOR_QUERY_MAX} characters or fewer (currently ${trimmed.length}).`,
    };
  }
  return { valid: true };
}

export function validateMonitorInput(input: {
  query: string;
  region: string;
  engagement: KeywordMonitor['engagement'];
}): ValidationResult {
  const queryCheck = validateMonitorQuery(input.query);
  if (!queryCheck.valid) return queryCheck;

  const region = input.region.trim();
  if (!region) {
    return { valid: false, error: 'Target region is required.' };
  }
  if (region.length > VALIDATION_LIMITS.MONITOR_REGION_MAX) {
    return {
      valid: false,
      error: `Target region must be ${VALIDATION_LIMITS.MONITOR_REGION_MAX} characters or fewer (currently ${region.length}).`,
    };
  }
  if (!VALID_MONITOR_ENGAGEMENTS.includes(input.engagement)) {
    return { valid: false, error: 'Selected engagement type is invalid.' };
  }
  return { valid: true };
}

export function validateCustomScanQuery(customQuery?: string): ValidationResult {
  if (customQuery === undefined) {
    return { valid: true };
  }
  const trimmed = customQuery.trim();
  if (!trimmed) {
    return { valid: false, error: 'Custom scan query cannot be empty.' };
  }
  if (trimmed.length > VALIDATION_LIMITS.SCAN_QUERY_MAX) {
    return {
      valid: false,
      error: `Custom scan query must be ${VALIDATION_LIMITS.SCAN_QUERY_MAX} characters or fewer (currently ${trimmed.length}).`,
    };
  }
  const firstToken = trimmed.split(/\s+/)[0] || '';
  if (firstToken.length > VALIDATION_LIMITS.SCAN_FIRST_TOKEN_MAX) {
    return {
      valid: false,
      error: `First keyword in scan query must be ${VALIDATION_LIMITS.SCAN_FIRST_TOKEN_MAX} characters or fewer.`,
    };
  }
  return { valid: true };
}

export function validateRecruiterFields(input: {
  name: string;
  title: string;
  company: string;
  email: string;
  linkedinUrl: string;
  phone?: string;
  location: string;
  specialty: string;
  notes: string;
  verification?: VerificationStatus;
  outreachStatus: OutreachStatus;
}): ValidationResult {
  const name = input.name.trim();
  if (!name) {
    return { valid: false, error: 'Recruiter name is required.' };
  }
  if (name.length > VALIDATION_LIMITS.RECRUITER_NAME_MAX) {
    return {
      valid: false,
      error: `Recruiter name must be ${VALIDATION_LIMITS.RECRUITER_NAME_MAX} characters or fewer (currently ${name.length}).`,
    };
  }

  const email = input.email.trim();
  if (!email) {
    return { valid: false, error: 'Recruiter email is required.' };
  }
  if (email.length > VALIDATION_LIMITS.RECRUITER_EMAIL_MAX) {
    return {
      valid: false,
      error: `Recruiter email must be ${VALIDATION_LIMITS.RECRUITER_EMAIL_MAX} characters or fewer.`,
    };
  }
  if (!isValidEmailFormat(email)) {
    return { valid: false, error: 'Please enter a valid recruiter email address.' };
  }

  const company = input.company.trim();
  if (!company) {
    return { valid: false, error: 'Company name is required.' };
  }
  if (company.length > VALIDATION_LIMITS.RECRUITER_COMPANY_MAX) {
    return {
      valid: false,
      error: `Company name must be ${VALIDATION_LIMITS.RECRUITER_COMPANY_MAX} characters or fewer (currently ${company.length}).`,
    };
  }

  const title = input.title.trim();
  if (!title) {
    return { valid: false, error: 'Job title is required.' };
  }
  if (title.length > VALIDATION_LIMITS.RECRUITER_TITLE_MAX) {
    return {
      valid: false,
      error: `Job title must be ${VALIDATION_LIMITS.RECRUITER_TITLE_MAX} characters or fewer (currently ${title.length}).`,
    };
  }

  const location = input.location.trim();
  if (location.length > VALIDATION_LIMITS.RECRUITER_LOCATION_MAX) {
    return {
      valid: false,
      error: `Location must be ${VALIDATION_LIMITS.RECRUITER_LOCATION_MAX} characters or fewer (currently ${location.length}).`,
    };
  }

  const linkedinUrl = input.linkedinUrl.trim();
  if (linkedinUrl.length > VALIDATION_LIMITS.RECRUITER_LINKEDIN_MAX) {
    return {
      valid: false,
      error: `LinkedIn URL must be ${VALIDATION_LIMITS.RECRUITER_LINKEDIN_MAX} characters or fewer.`,
    };
  }
  if (linkedinUrl && !isValidHttpUrl(linkedinUrl)) {
    return {
      valid: false,
      error: 'LinkedIn URL must start with http:// or https://.',
    };
  }

  if (input.phone !== undefined) {
    const phone = input.phone.trim();
    if (phone.length > VALIDATION_LIMITS.RECRUITER_PHONE_MAX) {
      return {
        valid: false,
        error: `Phone number must be ${VALIDATION_LIMITS.RECRUITER_PHONE_MAX} characters or fewer (currently ${phone.length}).`,
      };
    }
  }

  const specialty = input.specialty.trim();
  if (specialty.length > VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX) {
    return {
      valid: false,
      error: `Specialty must be ${VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX} characters or fewer (currently ${specialty.length}).`,
    };
  }

  const notes = input.notes.trim();
  if (notes.length > VALIDATION_LIMITS.RECRUITER_NOTES_MAX) {
    return {
      valid: false,
      error: `Notes must be ${VALIDATION_LIMITS.RECRUITER_NOTES_MAX} characters or fewer (currently ${notes.length}).`,
    };
  }

  if (
    input.verification !== undefined &&
    !VALID_VERIFICATION_STATUSES.includes(input.verification)
  ) {
    return { valid: false, error: 'Invalid verification status.' };
  }
  if (!VALID_OUTREACH_STATUSES.includes(input.outreachStatus)) {
    return { valid: false, error: 'Invalid outreach status.' };
  }

  return { valid: true };
}

export function validateRecruiterPatch(patch: Partial<Recruiter>): ValidationResult {
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) return { valid: false, error: 'Recruiter name is required.' };
    if (name.length > VALIDATION_LIMITS.RECRUITER_NAME_MAX) {
      return {
        valid: false,
        error: `Recruiter name must be ${VALIDATION_LIMITS.RECRUITER_NAME_MAX} characters or fewer.`,
      };
    }
  }
  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (!title) return { valid: false, error: 'Job title is required.' };
    if (title.length > VALIDATION_LIMITS.RECRUITER_TITLE_MAX) {
      return {
        valid: false,
        error: `Job title must be ${VALIDATION_LIMITS.RECRUITER_TITLE_MAX} characters or fewer.`,
      };
    }
  }
  if (patch.company !== undefined) {
    const company = patch.company.trim();
    if (!company) return { valid: false, error: 'Company name is required.' };
    if (company.length > VALIDATION_LIMITS.RECRUITER_COMPANY_MAX) {
      return {
        valid: false,
        error: `Company name must be ${VALIDATION_LIMITS.RECRUITER_COMPANY_MAX} characters or fewer.`,
      };
    }
  }
  if (patch.email !== undefined) {
    const email = patch.email.trim();
    if (!email) return { valid: false, error: 'Recruiter email is required.' };
    if (email.length > VALIDATION_LIMITS.RECRUITER_EMAIL_MAX) {
      return {
        valid: false,
        error: `Recruiter email must be ${VALIDATION_LIMITS.RECRUITER_EMAIL_MAX} characters or fewer.`,
      };
    }
    if (!isValidEmailFormat(email)) {
      return { valid: false, error: 'Please enter a valid recruiter email address.' };
    }
  }
  if (patch.linkedinUrl !== undefined) {
    const linkedinUrl = patch.linkedinUrl.trim();
    if (linkedinUrl.length > VALIDATION_LIMITS.RECRUITER_LINKEDIN_MAX) {
      return {
        valid: false,
        error: `LinkedIn URL must be ${VALIDATION_LIMITS.RECRUITER_LINKEDIN_MAX} characters or fewer.`,
      };
    }
    if (linkedinUrl && !isValidHttpUrl(linkedinUrl)) {
      return { valid: false, error: 'LinkedIn URL must start with http:// or https://.' };
    }
  }
  if (patch.phone !== undefined && patch.phone.length > VALIDATION_LIMITS.RECRUITER_PHONE_MAX) {
    return {
      valid: false,
      error: `Phone number must be ${VALIDATION_LIMITS.RECRUITER_PHONE_MAX} characters or fewer (currently ${patch.phone.length}).`,
    };
  }
  if (patch.location !== undefined && patch.location.length > VALIDATION_LIMITS.RECRUITER_LOCATION_MAX) {
    return {
      valid: false,
      error: `Location must be ${VALIDATION_LIMITS.RECRUITER_LOCATION_MAX} characters or fewer.`,
    };
  }
  if (
    patch.specialty !== undefined &&
    patch.specialty.length > VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX
  ) {
    return {
      valid: false,
      error: `Specialty must be ${VALIDATION_LIMITS.RECRUITER_SPECIALTY_MAX} characters or fewer (currently ${patch.specialty.length}).`,
    };
  }
  if (patch.notes !== undefined && patch.notes.length > VALIDATION_LIMITS.RECRUITER_NOTES_MAX) {
    return {
      valid: false,
      error: `Recruiter notes must be ${VALIDATION_LIMITS.RECRUITER_NOTES_MAX} characters or fewer (currently ${patch.notes.length}).`,
    };
  }
  return { valid: true };
}

export function validateEmailDraftFields(fields: {
  recruiterEmail: string;
  subject: string;
  body: string;
  templateName?: string;
}): ValidationResult {
  const email = fields.recruiterEmail.trim();
  if (!email) {
    return { valid: false, error: 'Recipient email address is required.' };
  }
  if (email.length > VALIDATION_LIMITS.EMAIL_RECIPIENT_MAX) {
    return {
      valid: false,
      error: `Recipient email must be ${VALIDATION_LIMITS.EMAIL_RECIPIENT_MAX} characters or fewer.`,
    };
  }
  if (!isValidEmailFormat(email)) {
    return { valid: false, error: 'Please enter a valid recipient email address.' };
  }

  const subject = fields.subject.trim();
  if (!subject) {
    return { valid: false, error: 'Email subject line is required.' };
  }
  if (fields.subject.length > VALIDATION_LIMITS.EMAIL_SUBJECT_MAX) {
    return {
      valid: false,
      error: `Subject line must be ${VALIDATION_LIMITS.EMAIL_SUBJECT_MAX} characters or fewer (currently ${fields.subject.length}).`,
    };
  }

  const body = fields.body.trim();
  if (!body) {
    return { valid: false, error: 'Email body cannot be empty.' };
  }
  if (fields.body.length > VALIDATION_LIMITS.EMAIL_BODY_MAX) {
    return {
      valid: false,
      error: `Email body must be ${VALIDATION_LIMITS.EMAIL_BODY_MAX} characters or fewer (currently ${fields.body.length}).`,
    };
  }

  if (
    fields.templateName !== undefined &&
    fields.templateName.length > VALIDATION_LIMITS.EMAIL_TEMPLATE_NAME_MAX
  ) {
    return {
      valid: false,
      error: `Template name must be ${VALIDATION_LIMITS.EMAIL_TEMPLATE_NAME_MAX} characters or fewer.`,
    };
  }

  return { valid: true };
}

export function validateEmailDraftPatch(patch: Partial<EmailMessage>): ValidationResult {
  if (patch.recruiterEmail !== undefined) {
    const email = patch.recruiterEmail.trim();
    if (!email) {
      return { valid: false, error: 'Recipient email address is required.' };
    }
    if (email.length > VALIDATION_LIMITS.EMAIL_RECIPIENT_MAX) {
      return {
        valid: false,
        error: `Recipient email must be ${VALIDATION_LIMITS.EMAIL_RECIPIENT_MAX} characters or fewer.`,
      };
    }
    if (!isValidEmailFormat(email)) {
      return { valid: false, error: 'Please enter a valid recipient email address.' };
    }
  }
  if (patch.subject !== undefined) {
    if (!patch.subject.trim()) {
      return { valid: false, error: 'Email subject line is required.' };
    }
    if (patch.subject.length > VALIDATION_LIMITS.EMAIL_SUBJECT_MAX) {
      return {
        valid: false,
        error: `Subject line must be ${VALIDATION_LIMITS.EMAIL_SUBJECT_MAX} characters or fewer (currently ${patch.subject.length}).`,
      };
    }
  }
  if (patch.body !== undefined) {
    if (!patch.body.trim()) {
      return { valid: false, error: 'Email body cannot be empty.' };
    }
    if (patch.body.length > VALIDATION_LIMITS.EMAIL_BODY_MAX) {
      return {
        valid: false,
        error: `Email body must be ${VALIDATION_LIMITS.EMAIL_BODY_MAX} characters or fewer (currently ${patch.body.length}).`,
      };
    }
  }
  if (
    patch.templateName !== undefined &&
    patch.templateName.length > VALIDATION_LIMITS.EMAIL_TEMPLATE_NAME_MAX
  ) {
    return {
      valid: false,
      error: `Template name must be ${VALIDATION_LIMITS.EMAIL_TEMPLATE_NAME_MAX} characters or fewer.`,
    };
  }
  return { valid: true };
}

export function validateRejectionReason(reason?: string): ValidationResult {
  if (!reason) return { valid: true };
  const trimmed = reason.trim();
  if (trimmed.length > VALIDATION_LIMITS.EMAIL_REJECTION_REASON_MAX) {
    return {
      valid: false,
      error: `Rejection reason must be ${VALIDATION_LIMITS.EMAIL_REJECTION_REASON_MAX} characters or fewer (currently ${trimmed.length}).`,
    };
  }
  return { valid: true };
}

export function validateEmailTemplateInput(input: {
  name: string;
  category: string;
  subject: string;
  body: string;
}): ValidationResult {
  const name = input.name.trim();
  if (!name) {
    return { valid: false, error: 'Template name is required.' };
  }
  if (name.length > VALIDATION_LIMITS.TEMPLATE_NAME_MAX) {
    return {
      valid: false,
      error: `Template name must be ${VALIDATION_LIMITS.TEMPLATE_NAME_MAX} characters or fewer (currently ${name.length}).`,
    };
  }
  if (input.category.trim().length > VALIDATION_LIMITS.TEMPLATE_CATEGORY_MAX) {
    return {
      valid: false,
      error: `Template category must be ${VALIDATION_LIMITS.TEMPLATE_CATEGORY_MAX} characters or fewer (currently ${input.category.trim().length}).`,
    };
  }
  if (!input.subject.trim()) {
    return { valid: false, error: 'Template subject is required.' };
  }
  if (input.subject.length > VALIDATION_LIMITS.TEMPLATE_SUBJECT_MAX) {
    return {
      valid: false,
      error: `Template subject must be ${VALIDATION_LIMITS.TEMPLATE_SUBJECT_MAX} characters or fewer (currently ${input.subject.length}).`,
    };
  }
  if (!input.body.trim()) {
    return { valid: false, error: 'Template body cannot be empty.' };
  }
  if (input.body.length > VALIDATION_LIMITS.TEMPLATE_BODY_MAX) {
    return {
      valid: false,
      error: `Template body must be ${VALIDATION_LIMITS.TEMPLATE_BODY_MAX} characters or fewer (currently ${input.body.length}).`,
    };
  }
  return { valid: true };
}

export function validateEmailTemplatePatch(patch: Partial<EmailTemplate>): ValidationResult {
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) return { valid: false, error: 'Template name is required.' };
    if (name.length > VALIDATION_LIMITS.TEMPLATE_NAME_MAX) {
      return {
        valid: false,
        error: `Template name must be ${VALIDATION_LIMITS.TEMPLATE_NAME_MAX} characters or fewer (currently ${name.length}).`,
      };
    }
  }
  if (patch.category !== undefined) {
    if (patch.category.trim().length > VALIDATION_LIMITS.TEMPLATE_CATEGORY_MAX) {
      return {
        valid: false,
        error: `Template category must be ${VALIDATION_LIMITS.TEMPLATE_CATEGORY_MAX} characters or fewer (currently ${patch.category.trim().length}).`,
      };
    }
  }
  if (patch.subject !== undefined) {
    if (!patch.subject.trim()) {
      return { valid: false, error: 'Template subject is required.' };
    }
    if (patch.subject.length > VALIDATION_LIMITS.TEMPLATE_SUBJECT_MAX) {
      return {
        valid: false,
        error: `Template subject must be ${VALIDATION_LIMITS.TEMPLATE_SUBJECT_MAX} characters or fewer (currently ${patch.subject.length}).`,
      };
    }
  }
  if (patch.body !== undefined) {
    if (!patch.body.trim()) {
      return { valid: false, error: 'Template body cannot be empty.' };
    }
    if (patch.body.length > VALIDATION_LIMITS.TEMPLATE_BODY_MAX) {
      return {
        valid: false,
        error: `Template body must be ${VALIDATION_LIMITS.TEMPLATE_BODY_MAX} characters or fewer (currently ${patch.body.length}).`,
      };
    }
  }
  return { valid: true };
}

export function validateExcludedKeyword(
  keyword: string,
  existingKeywords: string[]
): ValidationResult {
  const val = keyword.trim();
  if (!val) {
    return { valid: false, error: 'Exclusion keyword cannot be empty.' };
  }
  if (val.length > VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORD_LEN_MAX) {
    return {
      valid: false,
      error: `Exclusion keyword must be ${VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORD_LEN_MAX} characters or fewer (currently ${val.length}).`,
    };
  }
  if (existingKeywords.some((k) => k.toLowerCase() === val.toLowerCase())) {
    return { valid: false, error: `"${val}" is already in the exclusion list.` };
  }
  if (existingKeywords.length >= VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORDS_MAX) {
    return {
      valid: false,
      error: `You can configure at most ${VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORDS_MAX} excluded keywords.`,
    };
  }
  return { valid: true };
}

export function validateSettingsInput(settings: AppSettings): ValidationResult {
  if (
    !Number.isFinite(settings.autoScanIntervalMinutes) ||
    settings.autoScanIntervalMinutes < VALIDATION_LIMITS.SETTINGS_SCAN_INTERVAL_MIN ||
    settings.autoScanIntervalMinutes > VALIDATION_LIMITS.SETTINGS_SCAN_INTERVAL_MAX
  ) {
    return {
      valid: false,
      error: `Auto-scan interval must be between ${VALIDATION_LIMITS.SETTINGS_SCAN_INTERVAL_MIN} and ${VALIDATION_LIMITS.SETTINGS_SCAN_INTERVAL_MAX} minutes.`,
    };
  }

  if (
    !Number.isFinite(settings.dailyEmailLimit) ||
    settings.dailyEmailLimit < VALIDATION_LIMITS.SETTINGS_DAILY_EMAIL_MIN ||
    settings.dailyEmailLimit > VALIDATION_LIMITS.SETTINGS_DAILY_EMAIL_MAX
  ) {
    return {
      valid: false,
      error: `Daily email limit must be between ${VALIDATION_LIMITS.SETTINGS_DAILY_EMAIL_MIN} and ${VALIDATION_LIMITS.SETTINGS_DAILY_EMAIL_MAX}.`,
    };
  }

  if (
    !TIME_24H_REGEX.test(settings.workingHoursStart) ||
    settings.workingHoursStart.length > VALIDATION_LIMITS.SETTINGS_TIME_MAX
  ) {
    return { valid: false, error: 'Please select a valid dispatch window start time.' };
  }

  if (
    !TIME_24H_REGEX.test(settings.workingHoursEnd) ||
    settings.workingHoursEnd.length > VALIDATION_LIMITS.SETTINGS_TIME_MAX
  ) {
    return { valid: false, error: 'Please select a valid dispatch window end time.' };
  }

  const senderName = settings.senderName.trim();
  if (!senderName) {
    return { valid: false, error: 'Sender display name is required.' };
  }
  if (senderName.length > VALIDATION_LIMITS.SETTINGS_SENDER_NAME_MAX) {
    return {
      valid: false,
      error: `Sender display name must be ${VALIDATION_LIMITS.SETTINGS_SENDER_NAME_MAX} characters or fewer (currently ${senderName.length}).`,
    };
  }

  const senderEmail = settings.senderEmail.trim();
  if (!senderEmail) {
    return { valid: false, error: 'Connected Gmail address is required.' };
  }
  if (senderEmail.length > VALIDATION_LIMITS.SETTINGS_SENDER_EMAIL_MAX) {
    return {
      valid: false,
      error: `Connected Gmail address must be ${VALIDATION_LIMITS.SETTINGS_SENDER_EMAIL_MAX} characters or fewer.`,
    };
  }
  if (!isValidEmailFormat(senderEmail)) {
    return { valid: false, error: 'Please enter a valid connected Gmail address.' };
  }

  if (settings.senderSignature.length > VALIDATION_LIMITS.SETTINGS_SIGNATURE_MAX) {
    return {
      valid: false,
      error: `Default email signature must be ${VALIDATION_LIMITS.SETTINGS_SIGNATURE_MAX} characters or fewer (currently ${settings.senderSignature.length}).`,
    };
  }

  if (settings.excludedKeywords.length > VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORDS_MAX) {
    return {
      valid: false,
      error: `Excluded keywords cannot exceed ${VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORDS_MAX} entries.`,
    };
  }
  for (const kw of settings.excludedKeywords) {
    if (!kw.trim() || kw.trim().length > VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORD_LEN_MAX) {
      return {
        valid: false,
        error: `Each excluded keyword must be 1–${VALIDATION_LIMITS.SETTINGS_EXCLUDED_KEYWORD_LEN_MAX} characters.`,
      };
    }
  }

  if (settings.targetEngagements.length > VALIDATION_LIMITS.SETTINGS_TARGET_ENGAGEMENTS_MAX) {
    return {
      valid: false,
      error: `Target engagements cannot exceed ${VALIDATION_LIMITS.SETTINGS_TARGET_ENGAGEMENTS_MAX} items.`,
    };
  }
  for (const eng of settings.targetEngagements) {
    if (
      !VALID_ENGAGEMENTS.includes(eng) ||
      eng.length > VALIDATION_LIMITS.SETTINGS_TARGET_ENGAGEMENT_LEN_MAX
    ) {
      return { valid: false, error: 'Invalid target engagement type.' };
    }
  }

  return { valid: true };
}

export function validateImportedJobPost(job: {
  title: string;
  company: string;
  location: string;
  workMode: 'Remote' | 'Hybrid' | 'On-site';
  engagement: EngagementType;
  recruiterName: string;
  recruiterEmail: string;
  postedAgo: string;
  postedTimestamp: number;
  matchScore: number;
  keywords: string[];
  rateRange: string;
  linkedinUrl: string;
  postSnippet: string;
}): ValidationResult {
  const title = job.title.trim();
  if (!title || title.length > VALIDATION_LIMITS.JOB_TITLE_MAX) {
    return {
      valid: false,
      error: `Job title must be 1–${VALIDATION_LIMITS.JOB_TITLE_MAX} characters.`,
    };
  }

  const company = job.company.trim();
  if (!company || company.length > VALIDATION_LIMITS.JOB_COMPANY_MAX) {
    return {
      valid: false,
      error: `Company must be 1–${VALIDATION_LIMITS.JOB_COMPANY_MAX} characters.`,
    };
  }

  const location = job.location.trim();
  if (!location || location.length > VALIDATION_LIMITS.JOB_LOCATION_MAX) {
    return {
      valid: false,
      error: `Location must be 1–${VALIDATION_LIMITS.JOB_LOCATION_MAX} characters.`,
    };
  }

  if (!['Remote', 'Hybrid', 'On-site'].includes(job.workMode)) {
    return { valid: false, error: 'Work mode must be Remote, Hybrid, or On-site.' };
  }

  if (!VALID_ENGAGEMENTS.includes(job.engagement)) {
    return { valid: false, error: 'Engagement must be C2C, W2, Hotlist, or Full-time.' };
  }

  if (job.recruiterName.length > VALIDATION_LIMITS.JOB_RECRUITER_NAME_MAX) {
    return {
      valid: false,
      error: `Recruiter name must be ${VALIDATION_LIMITS.JOB_RECRUITER_NAME_MAX} characters or fewer.`,
    };
  }

  const recruiterEmail = job.recruiterEmail.trim();
  if (recruiterEmail) {
    if (recruiterEmail.length > VALIDATION_LIMITS.JOB_RECRUITER_EMAIL_MAX) {
      return {
        valid: false,
        error: `Recruiter email must be ${VALIDATION_LIMITS.JOB_RECRUITER_EMAIL_MAX} characters or fewer.`,
      };
    }
    if (!isValidEmailFormat(recruiterEmail)) {
      return { valid: false, error: 'Recruiter email format is invalid.' };
    }
  }

  if (job.postedAgo.length > VALIDATION_LIMITS.JOB_POSTED_AGO_MAX) {
    return {
      valid: false,
      error: `Posted label must be ${VALIDATION_LIMITS.JOB_POSTED_AGO_MAX} characters or fewer.`,
    };
  }

  if (!Number.isFinite(job.postedTimestamp) || job.postedTimestamp <= 0) {
    return { valid: false, error: 'Posted timestamp must be a valid finite number.' };
  }

  if (!Number.isFinite(job.matchScore) || job.matchScore < 0 || job.matchScore > 100) {
    return { valid: false, error: 'Match score must be between 0 and 100.' };
  }

  if (job.keywords.length > VALIDATION_LIMITS.JOB_KEYWORDS_MAX) {
    return {
      valid: false,
      error: `Keywords cannot exceed ${VALIDATION_LIMITS.JOB_KEYWORDS_MAX} entries.`,
    };
  }
  for (const kw of job.keywords) {
    if (kw.length > VALIDATION_LIMITS.JOB_KEYWORD_LEN_MAX) {
      return {
        valid: false,
        error: `Each keyword must be ${VALIDATION_LIMITS.JOB_KEYWORD_LEN_MAX} characters or fewer.`,
      };
    }
  }

  if (job.rateRange.length > VALIDATION_LIMITS.JOB_RATE_RANGE_MAX) {
    return {
      valid: false,
      error: `Rate range must be ${VALIDATION_LIMITS.JOB_RATE_RANGE_MAX} characters or fewer.`,
    };
  }

  const postUrl = job.linkedinUrl.trim();
  if (!postUrl || postUrl.length > VALIDATION_LIMITS.JOB_URL_MAX || !isValidHttpUrl(postUrl)) {
    return {
      valid: false,
      error: `Original post URL must be a valid http(s) URL under ${VALIDATION_LIMITS.JOB_URL_MAX} characters.`,
    };
  }

  if (job.postSnippet.length > VALIDATION_LIMITS.JOB_SNIPPET_MAX) {
    return {
      valid: false,
      error: `Post text must be ${VALIDATION_LIMITS.JOB_SNIPPET_MAX} characters or fewer.`,
    };
  }

  return { valid: true };
}


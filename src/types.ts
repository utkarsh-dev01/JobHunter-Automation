export type NavRoute =
  | 'dashboard'
  | 'job-search'
  | 'recruiter-database'
  | 'email-automation'
  | 'activity-log'
  | 'settings';

export type JobStatus = 'Extracted' | 'Pending Email' | 'Email Sent' | 'New Match';
export type EngagementType = 'C2C' | 'W2' | 'Hotlist' | 'Full-time';
export type WorkMode = 'Remote' | 'Hybrid' | 'On-site';

export interface JobPost {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode: WorkMode;
  engagement: EngagementType;
  recruiterId: string | null;
  recruiterName: string;
  recruiterEmail: string;
  postedAgo: string;
  postedTimestamp: number;
  status: JobStatus;
  matchScore: number;
  keywords: string[];
  rateRange: string;
  linkedinUrl: string;
  postSnippet: string;
}

export interface KeywordMonitor {
  id: string;
  query: string;
  region: string;
  engagement: EngagementType | 'All';
  active: boolean;
  postsMatched24h: number;
  lastScanAgo: string;
}

export type VerificationStatus = 'Verified' | 'Pending' | 'Bounced';
export type OutreachStatus = 'Not Contacted' | 'Queued' | 'Contacted' | 'Replied';

export interface Recruiter {
  id: string;
  name: string;
  title: string;
  company: string;
  email: string;
  linkedinUrl: string;
  phone?: string;
  location: string;
  verification: VerificationStatus;
  outreachStatus: OutreachStatus;
  matchedJobsCount: number;
  specialty: string;
  lastActivity: string;
  notes: string;
}

export type EmailStatus = 'Pending' | 'Sent' | 'Bounced' | 'Rejected';

export interface EmailMessage {
  id: string;
  recruiterId: string;
  recruiterName: string;
  recruiterEmail: string;
  company: string;
  jobId?: string;
  jobTitle: string;
  subject: string;
  body: string;
  templateName: string;
  attachmentName: string;
  status: EmailStatus;
  timestampLabel: string;
  opened?: boolean;
  replied?: boolean;
  bounceReason?: string;
  rejectionReason?: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  category: string;
  subject: string;
  body: string;
}

export type ActivityStatus = 'Success' | 'Pending' | 'Failed';
export type ActivityCategory = 'LinkedIn Scan' | 'Extraction' | 'Outreach' | 'System';

export interface ActivityEvent {
  id: string;
  title: string;
  description: string;
  category: ActivityCategory;
  worker: string;
  timeAgo: string;
  timestamp: string;
  itemsProcessed: string;
  status: ActivityStatus;
}

export interface AppNotification {
  id: string;
  message: string;
  timeAgo: string;
  read: boolean;
  targetRoute: NavRoute;
}

export interface ChartDayPoint {
  date: string;
  totalPosts: number;
  relevantJobs: number;
}

export interface AppSettings {
  autoScanIntervalMinutes: number;
  autoScanEnabled: boolean;
  dailyEmailLimit: number;
  autoExtractRecruiters: boolean;
  requireManualApproval: boolean;
  workingHoursStart: string;
  workingHoursEnd: string;
  senderName: string;
  senderEmail: string;
  senderSignature: string;
  excludedKeywords: string[];
  targetEngagements: EngagementType[];
  notifyOnHighMatch: boolean;
  notifyOnBounce: boolean;
  notifyOnReply: boolean;
}

export interface PipelineMetrics {
  totalPostsFound: number;
  totalPostsDelta: string;
  relevantJobs: number;
  relevantMatchPct: string;
  recruitersExtracted: number;
  recruitersVerifiedPct: string;
  emailsSent: number;
  deliveryRatePct: string;
  lastSyncedAgo: string;
}

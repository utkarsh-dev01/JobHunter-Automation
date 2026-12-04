import {
  isUnitedStatesLocation,
  isWithinLast24Hours,
  matchesTargetKeywordTerm,
} from '../lib/csvJobImport';
import { EngagementType, WorkMode } from '../types';

export const LINKEDIN_DEMO_KEYWORDS = [
  'Java Developer',
  'C2C',
  'Bench',
  'Sales',
  'W2',
  'Full-Time',
  'Hotlist',
] as const;

export type LinkedInDemoKeyword = (typeof LINKEDIN_DEMO_KEYWORDS)[number] | 'All';

export interface LinkedInDemoPost {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode: WorkMode;
  engagement: EngagementType;
  postText: string;
  postUrl: string;
  postedAgo: string;
  postedTimestamp: number;
  keywords: string[];
  rateRange?: string;
  recruiterName?: string;
  recruiterEmail?: string;
  recruiterTitle?: string;
  recruiterProfileUrl?: string;
}

export interface LinkedInDemoFilterOptions {
  keyword: LinkedInDemoKeyword;
  searchText: string;
  usOnly: boolean;
  last24HoursOnly: boolean;
}

export function getLinkedInDemoFeed(referenceNow = Date.now()): LinkedInDemoPost[] {
  return [
    {
      id: 'li-demo-1',
      title: 'Senior Java Developer (Spring Boot / Microservices) — C2C',
      company: 'Apex Cloud Systems',
      location: 'Austin, TX (Remote)',
      workMode: 'Remote',
      engagement: 'C2C',
      postText:
        'Urgent US C2C requirement for a Senior Java Developer (Java 17, Spring Boot 3, Kafka, AWS EKS). Immediate interview slots this week. Bench sales recruiters and direct consultants can share profiles directly.',
      postUrl: 'https://www.linkedin.com/posts/priya-nair-recruiting_javadeveloper-c2c-usjobs-activity-72690101',
      postedAgo: '2h ago',
      postedTimestamp: referenceNow - 2 * 3600 * 1000,
      keywords: ['Java Developer', 'C2C', 'Spring Boot', 'Kafka', 'AWS'],
      rateRange: '$80–$88/hr C2C',
      recruiterName: 'Priya Nair',
      recruiterEmail: 'priya.nair@apexcloudsys.com',
      recruiterTitle: 'Senior Technical Recruiter',
      recruiterProfileUrl: 'https://www.linkedin.com/in/priya-nair-recruiting',
    },
    {
      id: 'li-demo-2',
      title: 'Lead Java Backend Engineer (W2 Contract)',
      company: 'Crestview FinTech Solutions',
      location: 'Charlotte, NC (Hybrid)',
      workMode: 'Hybrid',
      engagement: 'W2',
      postText:
        'Hiring a Lead Java Developer on W2 for our Charlotte banking ledger modernization team. Must have 8+ years Java, Spring Cloud, PostgreSQL, and Kubernetes experience in the United States.',
      postUrl: 'https://www.linkedin.com/posts/nadia-brooks-tech_java-w2-fintech-activity-72690102',
      postedAgo: '5h ago',
      postedTimestamp: referenceNow - 5 * 3600 * 1000,
      keywords: ['Java Developer', 'W2', 'Spring Cloud', 'Kubernetes'],
      rateRange: '$85–$95/hr W2',
      recruiterName: 'Nadia Brooks',
      recruiterEmail: 'nadia.brooks@crestviewtech.example',
      recruiterTitle: 'Technical Talent Partner',
      recruiterProfileUrl: 'https://www.linkedin.com/in/nadia-brooks-demo',
    },
    {
      id: 'li-demo-3',
      title: 'US IT Bench Sales & C2C Hotlist Requirement — Java / React',
      company: 'Veridian Staffing Partners',
      location: 'Dallas, TX (Remote US)',
      workMode: 'Remote',
      engagement: 'Hotlist',
      postText:
        'Sharing our active US Bench Sales & Hotlist needs for Tier-1 C2C vendors: looking for Java Full-Stack Developers (React + AWS) and Cloud DevOps consultants available immediately across US time zones.',
      postUrl: 'https://www.linkedin.com/posts/karan-mehta-bench_benchsales-hotlist-c2c-activity-72690103',
      postedAgo: '8h ago',
      postedTimestamp: referenceNow - 8 * 3600 * 1000,
      keywords: ['Bench', 'Sales', 'Hotlist', 'C2C', 'Java Developer'],
      rateRange: '$75–$85/hr C2C',
      recruiterName: 'Karan Mehta',
      recruiterEmail: 'karan.mehta@veridianbench.example',
      recruiterTitle: 'Bench Sales Lead',
      recruiterProfileUrl: 'https://www.linkedin.com/in/karan-mehta-demo',
    },
    {
      id: 'li-demo-4',
      title: 'Staff Java & Distributed Systems Developer (Full-Time)',
      company: 'HarborGrid Commerce',
      location: 'New York, NY (Hybrid)',
      workMode: 'Hybrid',
      engagement: 'Full-time',
      postText:
        'We are growing our core payments platform in NYC! Looking for a Full-Time Java Developer focused on low-latency Kafka pipelines and AWS microservices. Apply directly via the LinkedIn job link.',
      postUrl: 'https://www.linkedin.com/posts/harborgrid-careers_javadeveloper-fulltime-nyc-activity-72690104',
      postedAgo: '12h ago',
      postedTimestamp: referenceNow - 12 * 3600 * 1000,
      keywords: ['Java Developer', 'Full-Time', 'Kafka', 'AWS'],
      rateRange: '$175k–$195k + equity',
      recruiterName: 'Lauren Cho',
      recruiterTitle: 'Engineering Hiring Manager',
    },
    {
      id: 'li-demo-5',
      title: 'US Bench & Sales Account Coordinator (W2 / Staffing)',
      company: 'Meridian Workforce Group',
      location: 'Chicago, IL (Hybrid)',
      workMode: 'Hybrid',
      engagement: 'W2',
      postText:
        'Seeking a US-based Bench Sales & Staffing Coordinator to manage client submissions, hotlist distributions, and W2 contractor onboarding across Midwest enterprise accounts.',
      postUrl: 'https://www.linkedin.com/posts/meridian-workforce_bench-sales-w2-chicago-activity-72690105',
      postedAgo: '16h ago',
      postedTimestamp: referenceNow - 16 * 3600 * 1000,
      keywords: ['Bench', 'Sales', 'W2', 'Hotlist'],
      rateRange: '$58–$68/hr W2',
    },
    {
      id: 'li-demo-6',
      title: 'Java Cloud & Microservices Hotlist Requirements (C2C)',
      company: 'Skyline Digital Partners',
      location: 'Atlanta, GA (Remote)',
      workMode: 'Remote',
      engagement: 'C2C',
      postText:
        'Direct implementation partner opening: Java Developer with Spring Boot, Docker, and Azure/AWS. Open to C2C and approved hotlist submissions from US staffing partners.',
      postUrl: 'https://www.linkedin.com/posts/trevor-vance-skyline_c2c-hotlist-javadeveloper-activity-72690106',
      postedAgo: '20h ago',
      postedTimestamp: referenceNow - 20 * 3600 * 1000,
      keywords: ['Java Developer', 'C2C', 'Hotlist', 'Spring Boot'],
      rateRange: '$78–$86/hr C2C',
      recruiterName: 'Trevor Vance',
      recruiterEmail: 'tvance@skylinepartners.example',
      recruiterTitle: 'Senior Account Executive',
      recruiterProfileUrl: 'https://www.linkedin.com/in/trevor-vance-demo',
    },
    {
      id: 'li-demo-7',
      title: 'Enterprise Java Developer (Full-Time)',
      company: 'NorthMaple Financial Systems',
      location: 'Toronto, Canada (Hybrid)',
      workMode: 'Hybrid',
      engagement: 'Full-time',
      postText:
        'Full-Time Java Developer role in downtown Toronto building cross-border treasury settlement services with Java 21 and Spring Boot.',
      postUrl: 'https://www.linkedin.com/posts/claire-beaumont_java-fulltime-toronto-activity-72690107',
      postedAgo: '4h ago',
      postedTimestamp: referenceNow - 4 * 3600 * 1000,
      keywords: ['Java Developer', 'Full-Time', 'Spring Boot'],
      rateRange: 'CAD $145k–$165k',
      recruiterName: 'Claire Beaumont',
      recruiterEmail: 'c.beaumont@northmaple.example',
      recruiterTitle: 'Lead Technical Recruiter',
      recruiterProfileUrl: 'https://www.linkedin.com/in/claire-beaumont-demo',
    },
    {
      id: 'li-demo-8',
      title: 'Principal Java Architect & Pre-Sales Consultant (C2C)',
      company: 'PacificGrid Cloud Consulting',
      location: 'Seattle, WA (Remote)',
      workMode: 'Remote',
      engagement: 'C2C',
      postText:
        'Long-term US C2C contract for a Principal Java Developer & Technical Sales Architect supporting enterprise AWS migrations across Seattle and West Coast accounts.',
      postUrl: 'https://www.linkedin.com/posts/devon-reyes-pacific_c2c-sales-javadeveloper-activity-72690108',
      postedAgo: '42h ago',
      postedTimestamp: referenceNow - 42 * 3600 * 1000,
      keywords: ['Java Developer', 'C2C', 'Sales', 'AWS'],
      rateRange: '$95–$105/hr C2C',
      recruiterName: 'Devon Reyes',
      recruiterEmail: 'devon.reyes@pacificgrid.example',
      recruiterTitle: 'Delivery Manager',
      recruiterProfileUrl: 'https://www.linkedin.com/in/devon-reyes-demo',
    },
  ];
}

export function filterLinkedInDemoPosts(
  posts: LinkedInDemoPost[],
  options: LinkedInDemoFilterOptions,
  referenceNow = Date.now()
): LinkedInDemoPost[] {
  const q = options.searchText.trim().toLowerCase();

  return posts.filter((post) => {
    if (options.usOnly && !isUnitedStatesLocation(post.location, post.postText)) {
      return false;
    }
    if (options.last24HoursOnly && !isWithinLast24Hours(post.postedTimestamp, referenceNow)) {
      return false;
    }
    const searchableLower = `${post.title} ${post.company} ${post.location} ${post.engagement} ${post.postText} ${post.keywords.join(' ')}`.toLowerCase();
    if (options.keyword !== 'All' && !matchesTargetKeywordTerm(searchableLower, options.keyword)) {
      return false;
    }
    if (q && !searchableLower.includes(q) && !(post.recruiterName || '').toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
}

/**
 * Demo content: purposes, policy versions and people. All text is written
 * for an Indian audience and follows DPDP Act 2023 notice requirements
 * (plain language, itemised data, retention period, withdrawal route).
 */

export interface SeedPurpose {
  code: string;
  name: string;
  description: string;
  whyNeeded: string;
  dataCategories: string[];
  retentionDays: number;
  consentValidityDays: number;
  mandatory: boolean;
  icon: string;
  tone: string;
}

export const SEED_PURPOSES: SeedPurpose[] = [
  {
    code: 'SERVICE_DELIVERY',
    name: 'Account & service delivery',
    description: 'We use your details to create your account, process orders, and send essential service messages like OTPs and receipts.',
    whyNeeded: 'Without this we cannot run your account at all, so it is essential and cannot be switched off.',
    dataCategories: ['Name', 'Email address', 'Phone number', 'Account preferences'],
    retentionDays: 1095,
    consentValidityDays: 3650,
    mandatory: true,
    icon: 'shield-check',
    tone: 'indigo',
  },
  {
    code: 'MARKETING',
    name: 'Marketing communications',
    description: 'Offers, product launches and newsletters by email, SMS or WhatsApp, sent no more than twice a week.',
    whyNeeded: 'Lets us tell you about offers you might like. You can stop at any time with one tap.',
    dataCategories: ['Email address', 'Phone number', 'Engagement history'],
    retentionDays: 730,
    consentValidityDays: 180,
    mandatory: false,
    icon: 'bell',
    tone: 'amber',
  },
  {
    code: 'PERSONALISATION',
    name: 'Personalised recommendations',
    description: 'We look at what you browse and buy to suggest products and content that fit your taste.',
    whyNeeded: 'Makes the home page and search results more relevant to you. Turning it off shows generic results.',
    dataCategories: ['Browsing activity', 'Purchase history', 'City'],
    retentionDays: 365,
    consentValidityDays: 180,
    mandatory: false,
    icon: 'sparkles',
    tone: 'violet',
  },
  {
    code: 'ANALYTICS',
    name: 'Product analytics & improvement',
    description: 'Anonymised usage events help us find bugs and improve the app. Device details are hashed before storage.',
    whyNeeded: 'Helps our product team fix problems you run into. We never sell this data.',
    dataCategories: ['Device information', 'Usage events', 'App version'],
    retentionDays: 365,
    consentValidityDays: 90,
    mandatory: false,
    icon: 'activity',
    tone: 'teal',
  },
  {
    code: 'PARTNER_SHARING',
    name: 'Sharing with trusted partners',
    description: 'We share your name, email and city with listed delivery and payment partners so they can serve you directly.',
    whyNeeded: 'Some partner services only work when they have your details. Each partner is listed in our notice.',
    dataCategories: ['Name', 'Email address', 'City'],
    retentionDays: 180,
    consentValidityDays: 90,
    mandatory: false,
    icon: 'link-2',
    tone: 'rose',
  },
];

export interface SeedPolicy {
  version: number;
  title: string;
  status: 'SUPERSEDED' | 'PUBLISHED' | 'DRAFT';
  forceReconsent: boolean;
  daysAgo: number | null; // null for drafts
  content: string;
}

const BASE_NOTICE = `# Privacy Notice

ConsentGuard Labs Pvt. Ltd. processes your personal data only for the purposes you agree to below. This notice is written under the Digital Personal Data Protection Act, 2023.

## What we collect
- Identity details you give us: name, email address and phone number.
- Activity you allow us to use for the purposes you choose.

## Your rights
- See what we hold about you, and download it as JSON or CSV.
- Withdraw consent for any optional purpose at any time, as easily as you gave it.
- Ask us to correct or erase your data. Erasure keeps an anonymised audit record as required by law.
- Raise a grievance with our Grievance Officer at grievance@consentguard.in. We respond within 90 days.
`;

export const SEED_POLICIES: SeedPolicy[] = [
  {
    version: 1,
    title: 'Initial privacy notice',
    status: 'SUPERSEDED',
    forceReconsent: false,
    daysAgo: 60,
    content: BASE_NOTICE,
  },
  {
    version: 2,
    title: 'Clarified partner sharing',
    status: 'SUPERSEDED',
    forceReconsent: true,
    daysAgo: 45,
    content: BASE_NOTICE.replace(
      '- Activity you allow us to use for the purposes you choose.',
      '- Activity you allow us to use for the purposes you choose.\n- A list of trusted partners with whom we share data, shown in the Consent Centre.',
    ),
  },
  {
    version: 3,
    title: 'Retention periods made explicit',
    status: 'SUPERSEDED',
    forceReconsent: false,
    daysAgo: 30,
    content: BASE_NOTICE.replace(
      '## Your rights',
      '## Retention\n- Each purpose lists how long we keep data after you stop using it.\n- Expired consents are paused automatically until you renew them.\n\n## Your rights',
    ),
  },
  {
    version: 4,
    title: 'Personalisation and analytics update',
    status: 'PUBLISHED',
    forceReconsent: true,
    daysAgo: 4,
    content: BASE_NOTICE.replace(
      '## Retention',
      '## Personalisation\n- Recommendations use browsing and purchase history only when you opt in.\n- Analytics events are hashed on the device before they reach our servers.\n\n## Retention',
    ).replace('## Your rights', '## Your rights\n- Receive a consent receipt and verify it on our public verify page.'),
  },
  {
    version: 5,
    title: 'Draft: children\u2019s data safeguards',
    status: 'DRAFT',
    forceReconsent: false,
    daysAgo: null,
    content: BASE_NOTICE.replace(
      '## Your rights',
      '## Children\u2019s data\n- We do not offer targeted advertising to anyone under 18.\n- Verifiable parental consent is required before any optional purpose for a child.\n\n## Your rights',
    ),
  },
];

/** 21 data principals plus the four demo accounts = 25 users. */
export const SEED_PEOPLE: { name: string; city: string; language: string }[] = [
  { name: 'Priya Nair', city: 'Kochi', language: 'en' },
  { name: 'Vikram Singh', city: 'Jaipur', language: 'hi' },
  { name: 'Meera Krishnan', city: 'Chennai', language: 'en' },
  { name: 'Aditya Joshi', city: 'Pune', language: 'en' },
  { name: 'Sneha Reddy', city: 'Hyderabad', language: 'en' },
  { name: 'Karthik Subramanian', city: 'Bengaluru', language: 'kn' },
  { name: 'Fatima Sheikh', city: 'Mumbai', language: 'hi' },
  { name: 'Rahul Verma', city: 'Delhi', language: 'hi' },
  { name: 'Ishita Banerjee', city: 'Kolkata', language: 'en' },
  { name: 'Sanjay Gupta', city: 'Ahmedabad', language: 'hi' },
  { name: 'Neha Kulkarni', city: 'Pune', language: 'en' },
  { name: 'Harsh Patel', city: 'Ahmedabad', language: 'en' },
  { name: 'Lakshmi Iyengar', city: 'Mysuru', language: 'kn' },
  { name: 'Tanvi Shah', city: 'Mumbai', language: 'en' },
  { name: 'Mohammed Irfan', city: 'Hyderabad', language: 'en' },
  { name: 'Divya Hegde', city: 'Bengaluru', language: 'kn' },
  { name: 'Rajesh Kumar', city: 'Lucknow', language: 'hi' },
  { name: 'Pooja Desai', city: 'Surat', language: 'en' },
  { name: 'Amit Chatterjee', city: 'Kolkata', language: 'en' },
  { name: 'Nisha Thomas', city: 'Kochi', language: 'en' },
  { name: 'Gaurav Malhotra', city: 'Chandigarh', language: 'hi' },
];

/** Demo API key shown in the Developer Hub. Only seeded when SEED_DEMO_DATA is true. */
export const DEMO_API_KEY = 'cg_live_demo5e1f0c9a7b3d2e8f4a6c1b9d';

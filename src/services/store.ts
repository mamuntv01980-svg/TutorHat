import {
  User,
  AdminRoleLevel,
  TutorProfile,
  TutorCategoryType,
  GeneralTutorCvData,
  QawmiTutorCvData,
  AliaTutorCvData,
  TutorCategoryCvs,
  TuitionRequest,
  TuitionJob,
  TuitionJobStatus,
  JobApplication,
  DemoClass,
  TuitionConfirmation,
  AttendanceRecord,
  PaymentRecord,
  CertificateRecord,
  ReviewRecord,
  NotificationItem,
  NoticeItem,
  ContactMessage,
  ReferralRecord,
  AdminNote,
  ActivityLog,
  SystemSettings,
  ChatMessage,
  ChatConversation,
  StudentProgressReport
} from '../types';

import heroImg from '../assets/images/hero_bangladesh_tutoring_1791378378802.jpg';
import tutorProfileImg from '../assets/images/tutor_graduate_profile_1791378392899.jpg';
import guardianStudyImg from '../assets/images/guardian_student_study_1791378404986.jpg';

import {
  db,
  auth,
  testConnection,
  uploadTutorPhoto,
  uploadProfilePhoto,
  handleFirestoreError,
  OperationType
} from './firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  Unsubscribe
} from 'firebase/firestore';
import {
  isAuthorizedAdminEmail,
  ensureAdminRegistryDoc,
  getAdminServerToken
} from './adminAuth';

export { heroImg, tutorProfileImg, guardianStudyImg };

const DEFAULT_SETTINGS: SystemSettings = {
  appName: 'TutorHat',
  publicPhone: '+8801752617360',
  whatsAppRaw: '01752617360',
  whatsAppIntl: '+8801752617360',
  officeAddress: 'House 24, Road 10/A, Dhanmondi, Dhaka 1209, Bangladesh',
  supportEmail: 'support@tutorhat.com',
  noticeMarquee: 'স্বাগতম TutorHat-এ! সারাদেশে বিশ্বস্ত ও ভেরিফাইড জেনারেল, আলিয়া ও কওমি মাদ্রাসার টিউটর পেতে আজই ফ্রি রিকোয়েস্ট করুন। নতুন টিউশন সার্কুলার প্রতিদিন প্রকাশিত হয়।',
  requireTutorVerificationToPublish: true,
  allowDirectGuardianTutorCall: false,
  defaultCurrency: '৳',
  socialLinks: {
    facebook: 'https://facebook.com/tutorhatbd',
    whatsapp: 'https://wa.me/8801752617360',
    youtube: 'https://youtube.com/@tutorhatbd',
    linkedin: 'https://linkedin.com/company/tutorhatbd'
  },
  referralRules: 'Earn ৳200 bonus or discount voucher on your child’s tuition after successful demo completion by a referred student or tutor.',
  referralBonusText: '৳200 Credit per verified referral',
  jobAutoApprove: false,
  isDemoDataEnabled: false,
  paymentAccounts: {
    bkashNumber: '01610582917',
    bkashType: 'personal',
    nagadNumber: '01610582917',
    nagadType: 'personal',
    paymentInstructionsBn: 'বিকাশ অথবা নগদ "Send Money" (সেন্ড মানি) অপশন ব্যবহার করে 01610582917 নম্বরে পেমেন্ট করুন। রেফারেন্সে আপনার নাম বা জব আইডি দিন।'
  },
  adminSecurity: {
    requireStrongPassword: false,
    adminPasswordHash: '',
    adminPinHash: '',
    adminPinSalt: 'tutorhat_sec_salt_',
    biometricPasskeyRegistered: false,
    twoFactorEnabled: false,
    maxFailedAttempts: 5,
    lockoutDurationMinutes: 15,
    adminAccountConfigured: true,
    primaryAdminName: 'Super Admin Mamun',
    primaryAdminEmail: 'mamuntv01980@gmail.com',
    primaryAdminPhone: '01752617360'
  }
};

const INITIAL_USERS: User[] = [
  {
    id: 'user_admin_01',
    name: 'Super Admin Mamun',
    email: 'mamuntv01980@gmail.com',
    phone: '01752617360',
    role: 'admin',
    adminRoleLevel: 'super_admin',
    gender: 'male',
    location: 'Dhanmondi, Dhaka',
    district: 'Dhaka',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z'
  }
];

const INITIAL_TUTORS: TutorProfile[] = [];

// Empty initial jobs, requests and applications so the platform starts completely fresh for real users
const INITIAL_REQUESTS: TuitionRequest[] = [];
const INITIAL_JOBS: TuitionJob[] = [];
const INITIAL_APPLICATIONS: JobApplication[] = [];

const INITIAL_DEMOS: DemoClass[] = [];
const INITIAL_CONFIRMATIONS: TuitionConfirmation[] = [];
const INITIAL_ATTENDANCE: AttendanceRecord[] = [];
const INITIAL_PAYMENTS: PaymentRecord[] = [];
const INITIAL_CERTIFICATES: CertificateRecord[] = [];
const INITIAL_REVIEWS: ReviewRecord[] = [];
const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

const INITIAL_NOTICES: NoticeItem[] = [
  {
    id: 'not_01',
    title: 'পবিত্র রমজান ও ঈদের টিউশন শিডিউল নির্দেশিকা',
    description: 'সকল গৃহশিক্ষক ও অভিভাবকদের পারস্পরিক সমঝোতার মাধ্যমে রমজানের সুবিধাজনক সময়সূচি নির্ধারণের অনুরোধ করা হচ্ছে। TutorHat সাপোর্ট টিম সার্বক্ষণিক সচল থাকবে।',
    category: 'general',
    publishedDate: '2026-03-01',
    status: 'published',
    createdBy: 'Master Admin'
  },
  {
    id: 'not_02',
    title: 'বুয়েট ও ঢাকা বিশ্ববিদ্যালয়ের শিক্ষার্থীদের জন্য প্রায়োরিটি ভেরিফিকেশন',
    description: 'পাবলিক বিশ্ববিদ্যালয়ের অধ্যয়নরত টিউটররা তাদের স্টুডেন্ট আইডি কার্ড আপলোড করে ২ ঘণ্টার মধ্যে জরুরি ভেরিফিকেশন সম্পন্ন করতে পারবেন।',
    category: 'tutors',
    publishedDate: '2026-03-04',
    status: 'published',
    createdBy: 'Master Admin'
  },
  {
    id: 'not_03',
    title: 'অভিভাবকদের জন্য বিনামূল্যে ডেমো ক্লাসের সুবিধা',
    description: 'সন্তানের জন্য গৃহশিক্ষক চূড়ান্ত করার পূর্বে ১ দিনের ফ্রি ডেমো ক্লাস নিয়ে শিক্ষকের পড়ানোর কৌশল যাচাই করুন। কোনো প্ল্যাটফর্ম চার্জ প্রযোজ্য নয়।',
    category: 'guardians',
    publishedDate: '2026-03-06',
    status: 'published',
    createdBy: 'Master Admin'
  }
];

const INITIAL_MESSAGES: ContactMessage[] = [];
const INITIAL_REFERRALS: ReferralRecord[] = [];
const INITIAL_ADMIN_NOTES: AdminNote[] = [];
const INITIAL_ACTIVITY_LOGS: ActivityLog[] = [];
const INITIAL_CONVERSATIONS: ChatConversation[] = [];
const INITIAL_CHAT_MESSAGES: ChatMessage[] = [];
const INITIAL_PROGRESS_REPORTS: StudentProgressReport[] = [];

const STORAGE_KEY = 'tutorhat_data_v10';

export interface StoreState {
  settings: SystemSettings;
  users: User[];
  tutors: TutorProfile[];
  requests: TuitionRequest[];
  jobs: TuitionJob[];
  applications: JobApplication[];
  demos: DemoClass[];
  confirmations: TuitionConfirmation[];
  attendance: AttendanceRecord[];
  payments: PaymentRecord[];
  certificates: CertificateRecord[];
  reviews: ReviewRecord[];
  notifications: NotificationItem[];
  notices: NoticeItem[];
  messages: ContactMessage[];
  referrals: ReferralRecord[];
  adminNotes: AdminNote[];
  activityLogs: ActivityLog[];
  shortlists: { guardianId: string; tutorId: string }[];
  conversations: ChatConversation[];
  chatMessages: ChatMessage[];
  progressReports: StudentProgressReport[];
  _freshCleanV10?: boolean;
}

export const TUTOR_CATEGORY_ORDER: TutorCategoryType[] = ['general', 'qawmi_madrasa', 'alia_madrasa'];

export function getTutorSelectedCategories(tutor?: Partial<TutorProfile> | null): TutorCategoryType[] {
  if (!tutor) return [];
  if (Array.isArray(tutor.selectedCategories)) {
    const valid = tutor.selectedCategories.filter(
      (c): c is TutorCategoryType => c === 'general' || c === 'qawmi_madrasa' || c === 'alia_madrasa'
    );
    return Array.from(new Set(valid));
  }

  // Legacy single-category support only if the profile already contains legacy CV/category data
  const hasLegacyCvData = Boolean(
    tutor.university?.trim() ||
    tutor.department?.trim() ||
    tutor.ssc?.schoolOrCollege?.trim() ||
    tutor.hsc?.schoolOrCollege?.trim() ||
    tutor.madrasaDetails?.highestSanadOrDegree?.trim() ||
    tutor.madrasaDetails?.currentKhidmatOrInstitution?.trim() ||
    (Array.isArray(tutor.preferredSubjects) && tutor.preferredSubjects.length > 0) ||
    (Array.isArray(tutor.preferredClasses) && tutor.preferredClasses.length > 0) ||
    (tutor.expectedSalary || 0) > 0
  );

  if (tutor.tutorCategory && (hasLegacyCvData || tutor.verificationStatus !== 'draft')) {
    return [tutor.tutorCategory];
  }
  if (hasLegacyCvData) {
    return ['general'];
  }
  return [];
}

export function getCategoryCvData(
  tutor: Partial<TutorProfile> | null | undefined,
  category: 'general'
): GeneralTutorCvData;
export function getCategoryCvData(
  tutor: Partial<TutorProfile> | null | undefined,
  category: 'qawmi_madrasa'
): QawmiTutorCvData;
export function getCategoryCvData(
  tutor: Partial<TutorProfile> | null | undefined,
  category: 'alia_madrasa'
): AliaTutorCvData;
export function getCategoryCvData(
  tutor: Partial<TutorProfile> | null | undefined,
  category: TutorCategoryType
): GeneralTutorCvData | QawmiTutorCvData | AliaTutorCvData;
export function getCategoryCvData(
  tutor: Partial<TutorProfile> | null | undefined,
  category: TutorCategoryType
): GeneralTutorCvData | QawmiTutorCvData | AliaTutorCvData {
  const existing = tutor?.categoryCvs?.[category];
  if (category === 'general') {
    const g = existing as GeneralTutorCvData | undefined;
    const isLegacyGeneral = !g && (tutor?.tutorCategory === 'general' || !tutor?.tutorCategory);
    return {
      institution: g?.institution ?? (isLegacyGeneral ? tutor?.university || tutor?.institution || '' : ''),
      department: g?.department ?? (isLegacyGeneral ? tutor?.department || '' : ''),
      programDegree: g?.programDegree ?? (isLegacyGeneral ? tutor?.programDegree || '' : ''),
      currentYearSemester: g?.currentYearSemester ?? (isLegacyGeneral ? tutor?.currentYearSemester || '' : ''),
      ssc: g?.ssc ?? (isLegacyGeneral && tutor?.ssc ? tutor.ssc : { schoolOrCollege: '', board: 'Dhaka', gpa: '', passingYear: '' }),
      hsc: g?.hsc ?? (isLegacyGeneral && tutor?.hsc ? tutor.hsc : { schoolOrCollege: '', board: 'Dhaka', gpa: '', passingYear: '' }),
      preferredMediums: Array.isArray(g?.preferredMediums) ? g.preferredMediums : (isLegacyGeneral && Array.isArray(tutor?.preferredMediums) ? tutor.preferredMediums : []),
      preferredClasses: Array.isArray(g?.preferredClasses) ? g.preferredClasses : (isLegacyGeneral && Array.isArray(tutor?.preferredClasses) ? tutor.preferredClasses : []),
      preferredSubjects: Array.isArray(g?.preferredSubjects) ? g.preferredSubjects : (isLegacyGeneral && Array.isArray(tutor?.preferredSubjects) ? tutor.preferredSubjects : []),
      teachingExperienceYears: g?.teachingExperienceYears ?? (isLegacyGeneral ? (tutor?.teachingExperienceYears || 0) : 0),
      preferredAreas: Array.isArray(g?.preferredAreas) ? g.preferredAreas : (isLegacyGeneral && Array.isArray(tutor?.preferredAreas) ? tutor.preferredAreas : []),
      expectedSalary: g?.expectedSalary ?? (isLegacyGeneral ? (tutor?.expectedSalary || 0) : 0),
      teachingMethod: g?.teachingMethod ?? (isLegacyGeneral ? tutor?.teachingMethod || '' : ''),
      homeTuition: g?.homeTuition ?? (isLegacyGeneral ? tutor?.homeTuition ?? false : false),
      onlineTuition: g?.onlineTuition ?? (isLegacyGeneral ? tutor?.onlineTeaching ?? false : false),
      coachingTuition: g?.coachingTuition ?? (isLegacyGeneral ? tutor?.coachingGroupTuition ?? false : false),
      availableDays: Array.isArray(g?.availableDays) ? g.availableDays : (isLegacyGeneral && Array.isArray(tutor?.availableDays) ? tutor.availableDays : []),
      availableTime: g?.availableTime ?? (isLegacyGeneral ? tutor?.availableTime || '' : ''),
      preferredStudentGender: g?.preferredStudentGender ?? (isLegacyGeneral ? tutor?.preferredStudentGender || 'any' : 'any'),
      updatedAt: g?.updatedAt
    };
  }

  if (category === 'qawmi_madrasa') {
    const q = existing as QawmiTutorCvData | undefined;
    const isLegacyQawmi = !q && tutor?.tutorCategory === 'qawmi_madrasa';
    return {
      madrasaName: q?.madrasaName ?? (isLegacyQawmi ? (tutor?.madrasaDetails?.currentKhidmatOrInstitution || tutor?.university || '') : ''),
      educationLevel: q?.educationLevel ?? (isLegacyQawmi ? (tutor?.madrasaDetails?.highestSanadOrDegree || tutor?.programDegree || '') : ''),
      madrasaBoard: q?.madrasaBoard ?? (isLegacyQawmi ? (tutor?.madrasaDetails?.madrasaBoard || '') : ''),
      examDivisionOrResult: q?.examDivisionOrResult ?? (isLegacyQawmi ? (tutor?.madrasaDetails?.sanadDivisionOrGpa || '') : ''),
      passingYear: q?.passingYear ?? (isLegacyQawmi ? (tutor?.madrasaDetails?.sanadPassingYear || '') : ''),
      isHafiz: q?.isHafiz ?? (isLegacyQawmi ? Boolean(tutor?.madrasaDetails?.isHafiz) : false),
      hifzDetails: q?.hifzDetails ?? '',
      tajweedQiratSkill: q?.tajweedQiratSkill ?? (isLegacyQawmi ? (tutor?.madrasaDetails?.qiratTajweedCertificate || '') : ''),
      quranArabicSkills: q?.quranArabicSkills ?? (isLegacyQawmi ? (tutor?.madrasaDetails?.specializationDept || tutor?.department || '') : ''),
      qawmiSubjects: Array.isArray(q?.qawmiSubjects) ? q.qawmiSubjects : (isLegacyQawmi && Array.isArray(tutor?.preferredSubjects) ? tutor.preferredSubjects : []),
      teachingExperienceYears: q?.teachingExperienceYears ?? (isLegacyQawmi ? (tutor?.teachingExperienceYears || 0) : 0),
      preferredAreas: Array.isArray(q?.preferredAreas) ? q.preferredAreas : (isLegacyQawmi && Array.isArray(tutor?.preferredAreas) ? tutor.preferredAreas : []),
      expectedSalary: q?.expectedSalary ?? (isLegacyQawmi ? (tutor?.expectedSalary || 0) : 0),
      tuitionPreferences: q?.tuitionPreferences ?? (isLegacyQawmi ? (tutor?.availableTime || tutor?.teachingMethod || '') : ''),
      homeTuition: q?.homeTuition ?? (isLegacyQawmi ? tutor?.homeTuition ?? false : false),
      onlineTuition: q?.onlineTuition ?? (isLegacyQawmi ? tutor?.onlineTeaching ?? false : false),
      availableDays: Array.isArray(q?.availableDays) ? q.availableDays : (isLegacyQawmi && Array.isArray(tutor?.availableDays) ? tutor.availableDays : []),
      availableTime: q?.availableTime ?? (isLegacyQawmi ? tutor?.availableTime || '' : ''),
      updatedAt: q?.updatedAt
    };
  }

  const a = existing as AliaTutorCvData | undefined;
  const isLegacyAlia = !a && tutor?.tutorCategory === 'alia_madrasa';
  return {
    madrasaName: a?.madrasaName ?? (isLegacyAlia ? (tutor?.madrasaDetails?.currentKhidmatOrInstitution || tutor?.university || '') : ''),
    educationLevel: a?.educationLevel ?? (isLegacyAlia ? (tutor?.madrasaDetails?.highestSanadOrDegree || '') : ''),
    highestDegree: a?.highestDegree ?? (isLegacyAlia ? (tutor?.madrasaDetails?.highestSanadOrDegree || tutor?.programDegree || '') : ''),
    boardName: a?.boardName ?? (isLegacyAlia ? (tutor?.madrasaDetails?.madrasaBoard || '') : ''),
    examYear: a?.examYear ?? (isLegacyAlia ? (tutor?.madrasaDetails?.sanadPassingYear || tutor?.hsc?.passingYear || '') : ''),
    examResult: a?.examResult ?? (isLegacyAlia ? (tutor?.madrasaDetails?.sanadDivisionOrGpa || tutor?.hsc?.gpa || '') : ''),
    dakhilInfo: a?.dakhilInfo ?? (isLegacyAlia && tutor?.ssc ? tutor.ssc : { schoolOrCollege: '', board: 'Madrasa', gpa: '', passingYear: '' }),
    alimInfo: a?.alimInfo ?? (isLegacyAlia && tutor?.hsc ? tutor.hsc : { schoolOrCollege: '', board: 'Madrasa', gpa: '', passingYear: '' }),
    teachingSubjects: Array.isArray(a?.teachingSubjects) ? a.teachingSubjects : (isLegacyAlia && Array.isArray(tutor?.preferredSubjects) ? tutor.preferredSubjects : []),
    teachingExperienceYears: a?.teachingExperienceYears ?? (isLegacyAlia ? (tutor?.teachingExperienceYears || 0) : 0),
    preferredAreas: Array.isArray(a?.preferredAreas) ? a.preferredAreas : (isLegacyAlia && Array.isArray(tutor?.preferredAreas) ? tutor.preferredAreas : []),
    expectedSalary: a?.expectedSalary ?? (isLegacyAlia ? (tutor?.expectedSalary || 0) : 0),
    tuitionPreferences: a?.tuitionPreferences ?? (isLegacyAlia ? (tutor?.availableTime || tutor?.teachingMethod || '') : ''),
    homeTuition: a?.homeTuition ?? (isLegacyAlia ? tutor?.homeTuition ?? false : false),
    onlineTuition: a?.onlineTuition ?? (isLegacyAlia ? tutor?.onlineTeaching ?? false : false),
    availableDays: Array.isArray(a?.availableDays) ? a.availableDays : (isLegacyAlia && Array.isArray(tutor?.availableDays) ? tutor.availableDays : []),
    availableTime: a?.availableTime ?? (isLegacyAlia ? tutor?.availableTime || '' : ''),
    updatedAt: a?.updatedAt
  };
}

export interface CategoryCvCompletionResult {
  category: TutorCategoryType;
  percent: number;
  missing: string[];
  completedCount: number;
  totalRequired: number;
}

export function calculateCategoryCvCompletion(
  tutor: Partial<TutorProfile> | null | undefined,
  category: TutorCategoryType
): CategoryCvCompletionResult {
  if (!tutor) {
    return { category, percent: 0, missing: ['Profile Data'], completedCount: 0, totalRequired: 1 };
  }

  let checks: { label: string; ok: boolean }[] = [];

  if (category === 'general') {
    const g = getCategoryCvData(tutor, 'general');
    checks = [
      { label: 'Institution / University Name', ok: !!g.institution?.trim() },
      { label: 'Department / Major', ok: !!g.department?.trim() },
      { label: 'SSC Examination Details (School, GPA, Year)', ok: !!g.ssc?.schoolOrCollege?.trim() && !!g.ssc?.gpa?.trim() && !!g.ssc?.passingYear?.trim() },
      { label: 'HSC Examination Details (College, GPA, Year)', ok: !!g.hsc?.schoolOrCollege?.trim() && !!g.hsc?.gpa?.trim() && !!g.hsc?.passingYear?.trim() },
      { label: 'Mediums (Bangla / English Medium / English Version)', ok: Array.isArray(g.preferredMediums) && g.preferredMediums.length > 0 },
      { label: 'Class Levels', ok: Array.isArray(g.preferredClasses) && g.preferredClasses.length > 0 },
      { label: 'Subjects', ok: Array.isArray(g.preferredSubjects) && g.preferredSubjects.length > 0 },
      { label: 'Teaching Experience (Years)', ok: (g.teachingExperienceYears || 0) > 0 },
      { label: 'Preferred Tuition Areas', ok: Array.isArray(g.preferredAreas) && g.preferredAreas.length > 0 },
      { label: 'Expected Monthly Salary', ok: (g.expectedSalary || 0) > 0 }
    ];
  } else if (category === 'qawmi_madrasa') {
    const q = getCategoryCvData(tutor, 'qawmi_madrasa');
    checks = [
      { label: 'Qawmi Madrasa / Jamiah Name', ok: !!q.madrasaName?.trim() },
      { label: 'Education Level (e.g. Dawra-e-Hadith / Fazilat)', ok: !!q.educationLevel?.trim() },
      { label: 'Madrasa Board & Exam Result / Division', ok: !!q.madrasaBoard?.trim() && !!q.examDivisionOrResult?.trim() },
      { label: 'Hifz / Tajweed & Qirat Skills', ok: Boolean(q.isHafiz) || !!q.tajweedQiratSkill?.trim() },
      { label: 'Quran & Arabic Mastery Details', ok: !!q.quranArabicSkills?.trim() },
      { label: 'Qawmi Subjects', ok: Array.isArray(q.qawmiSubjects) && q.qawmiSubjects.length > 0 },
      { label: 'Teaching Experience (Years)', ok: (q.teachingExperienceYears || 0) > 0 },
      { label: 'Preferred Teaching Areas', ok: Array.isArray(q.preferredAreas) && q.preferredAreas.length > 0 },
      { label: 'Expected Salary / Tuition Preferences', ok: (q.expectedSalary || 0) > 0 || !!q.tuitionPreferences?.trim() }
    ];
  } else {
    const a = getCategoryCvData(tutor, 'alia_madrasa');
    checks = [
      { label: 'Alia Madrasa Name', ok: !!a.madrasaName?.trim() },
      { label: 'Education Level', ok: !!a.educationLevel?.trim() },
      { label: 'Qualification (Dakhil / Alim / Fazil / Kamil)', ok: !!a.highestDegree?.trim() },
      { label: 'Madrasa / Islamic Arabic Board', ok: !!a.boardName?.trim() },
      { label: 'Examination Year & Results', ok: !!a.examYear?.trim() && !!a.examResult?.trim() },
      { label: 'Teaching Subjects', ok: Array.isArray(a.teachingSubjects) && a.teachingSubjects.length > 0 },
      { label: 'Teaching Experience (Years)', ok: (a.teachingExperienceYears || 0) > 0 },
      { label: 'Preferred Tuition Areas', ok: Array.isArray(a.preferredAreas) && a.preferredAreas.length > 0 },
      { label: 'Expected Salary / Tuition Preferences', ok: (a.expectedSalary || 0) > 0 || !!a.tuitionPreferences?.trim() }
    ];
  }

  const completedCount = checks.filter(c => c.ok).length;
  const totalRequired = checks.length;
  const missing = checks.filter(c => !c.ok).map(c => c.label);
  const rawPct = totalRequired > 0 ? Math.round((completedCount / totalRequired) * 100) : 0;
  // Guarantee 100% ONLY when every single required field is complete
  const percent = completedCount === totalRequired ? 100 : Math.min(99, rawPct);

  return {
    category,
    percent,
    missing,
    completedCount,
    totalRequired
  };
}

export interface OverallTutorCompletionResult {
  percent: number;
  missing: string[];
  basicPercent: number;
  basicMissing: string[];
  selectedCategories: TutorCategoryType[];
  categoriesProgress: Record<TutorCategoryType, CategoryCvCompletionResult>;
}

export function calculateOverallTutorProfileCompletion(
  tutor?: Partial<TutorProfile> | null
): OverallTutorCompletionResult {
  const emptyProgress: Record<TutorCategoryType, CategoryCvCompletionResult> = {
    general: calculateCategoryCvCompletion(tutor, 'general'),
    qawmi_madrasa: calculateCategoryCvCompletion(tutor, 'qawmi_madrasa'),
    alia_madrasa: calculateCategoryCvCompletion(tutor, 'alia_madrasa')
  };

  if (!tutor) {
    return {
      percent: 0,
      missing: ['Profile Data'],
      basicPercent: 0,
      basicMissing: ['Profile Data'],
      selectedCategories: [],
      categoriesProgress: emptyProgress
    };
  }

  const cleanName = tutor.fullName?.trim() || '';
  const hasRealName = Boolean(cleanName && cleanName !== 'New User');

  const basicChecks = [
    { label: 'Profile Photo', ok: !!tutor.photo?.trim() },
    { label: 'Full Name', ok: hasRealName },
    { label: 'Mobile, Gender, District & Present Area', ok: !!tutor.gender && !!tutor.phone?.trim() && !!tutor.district?.trim() && !!tutor.area?.trim() },
    { label: 'About Me Bio (min 20 chars)', ok: (tutor.aboutMe?.trim().length || 0) >= 20 }
  ];

  const basicDone = basicChecks.filter(c => c.ok).length;
  const basicTotal = basicChecks.length;
  const basicMissing = basicChecks.filter(c => !c.ok).map(c => c.label);
  const basicPercent = basicDone === basicTotal ? 100 : Math.min(99, Math.round((basicDone / basicTotal) * 100));

  const selectedCategories = getTutorSelectedCategories(tutor);

  let totalDone = basicDone;
  let totalReq = basicTotal;
  const allMissing: string[] = [...basicMissing];

  if (selectedCategories.length === 0) {
    // At least one category must be selected & completed before overall can reach 100%
    totalReq += 1;
    allMissing.push('Select at least one Tutor Category (General / Qawmi / Alia)');
  } else {
    const catNameMap: Record<TutorCategoryType, string> = {
      general: 'General CV',
      qawmi_madrasa: 'Qawmi CV',
      alia_madrasa: 'Alia CV'
    };
    for (const cat of selectedCategories) {
      const catProg = emptyProgress[cat];
      totalDone += catProg.completedCount;
      totalReq += catProg.totalRequired;
      for (const m of catProg.missing) {
        allMissing.push(`[${catNameMap[cat]}] ${m}`);
      }
    }
  }

  const rawOverall = totalReq > 0 ? Math.round((totalDone / totalReq) * 100) : 0;
  const percent = totalDone === totalReq ? 100 : Math.min(99, rawOverall);

  return {
    percent,
    missing: allMissing,
    basicPercent,
    basicMissing,
    selectedCategories,
    categoriesProgress: emptyProgress
  };
}

export function calculateCvCompletion(tutor?: Partial<TutorProfile> | null): { percent: number; missing: string[] } {
  const overall = calculateOverallTutorProfileCompletion(tutor);
  return {
    percent: overall.percent,
    missing: overall.missing
  };
}

export function calculateGuardianCompletion(user?: Partial<User> | null): { percent: number; missing: string[] } {
  if (!user) {
    return { percent: 0, missing: ['Account Data'] };
  }
  const missing: string[] = [];
  let score = 0;

  const cleanName = user.name?.trim() || '';
  const hasRealName = Boolean(cleanName && cleanName !== 'New User');

  const weights = [
    { field: 'avatar', name: 'Profile Photo', weight: 20, check: () => !!user.avatar?.trim() },
    { field: 'name', name: 'Full Name', weight: 20, check: () => hasRealName },
    {
      field: 'address',
      name: 'District & Present Address',
      weight: 20,
      check: () => !!user.district?.trim() && !!user.location?.trim()
    },
    {
      field: 'contact',
      name: 'Mobile Number & Gmail',
      weight: 20,
      check: () => !!user.phone?.trim() && !!user.email?.trim()
    },
    {
      field: 'studentBio',
      name: 'Student Class, Medium & Notes',
      weight: 20,
      check: () => !!user.studentInfo?.trim() || !!user.preferredMedium?.trim() || !!user.bio?.trim()
    }
  ];

  for (const item of weights) {
    if (item.check()) {
      score += item.weight;
    } else {
      missing.push(item.name);
    }
  }

  return {
    percent: Math.min(100, score),
    missing
  };
}

class Store {
  private state: StoreState;
  private listeners: Set<() => void> = new Set();

  private isFirestoreInitialized = false;
  private publicListenersAttached = false;
  private publicUnsubs: Unsubscribe[] = [];
  private roleUnsubs: Unsubscribe[] = [];
  private currentAuthUid: string | null = null;
  private currentIsAdmin = false;

  // Scoped caches for seamless merging without losing private owner fields
  private publicVerifiedTutors: TutorProfile[] = [];
  private privateOwnTutors: TutorProfile[] = [];
  private publicPublishedJobs: TuitionJob[] = [];
  private ownJobs: TuitionJob[] = [];
  private tutorOwnApps: JobApplication[] = [];
  private guardianOwnApps: JobApplication[] = [];
  private publicApprovedReviews: ReviewRecord[] = [];
  private ownReviews: ReviewRecord[] = [];

  private firestoreSynced: Record<string, boolean> = {
    requests: false,
    tutors: false,
    public_tutors: false,
    jobs: false,
    applications: false,
    users: false,
    demos: false,
    confirmations: false,
    attendance: false,
    payments: false,
    certificates: false,
    reviews: false,
    notices: false,
    messages: false,
    notifications: false,
    referrals: false,
    progress_reports: false,
    chat_conversations: false,
    chat_messages: false,
    settings: false
  };

  constructor() {
    this.state = this.loadState();
    // Guarantee fresh clean state is persisted to v10
    this.state._freshCleanV10 = true;
    this.saveState();

    if (typeof window !== 'undefined') {
      // 1. Initialize real-time Firebase Firestore synchronization (Source of Truth)
      this.initFirestoreSync();

      // 2. Sync public/authorized server fallback only when Firestore has not yet delivered data
      this.syncWithServer();
      setInterval(() => this.syncWithServer(), 20000);
      window.addEventListener('focus', () => this.syncWithServer());
    }
  }

  private getAuthHeaders(): Record<string, string> {
    const token = getAdminServerToken();
    return token
      ? { 'Content-Type': 'application/json', 'x-admin-token': token }
      : { 'Content-Type': 'application/json' };
  }

  private resolveFirebaseUid(appUserId?: string): string | undefined {
    if (!appUserId) return auth.currentUser?.uid || undefined;
    const foundUser = this.state.users.find(u => u.id === appUserId || u.firebaseUid === appUserId);
    if (foundUser?.firebaseUid) return foundUser.firebaseUid;
    if (appUserId === auth.currentUser?.uid) return auth.currentUser.uid;
    const foundTutor = this.state.tutors.find(t => t.id === appUserId || t.userId === appUserId);
    if (foundTutor?.firebaseUid) return foundTutor.firebaseUid;
    return undefined;
  }

  public toPublicTutorProjection(tutor: TutorProfile): Partial<TutorProfile> {
    return {
      id: tutor.id,
      userId: tutor.userId,
      fullName: tutor.fullName || '',
      photo: tutor.photo || '',
      gender: tutor.gender || 'male',
      district: tutor.district || '',
      area: tutor.area || '',
      preferredAreas: Array.isArray(tutor.preferredAreas) ? tutor.preferredAreas : [],
      aboutMe: tutor.aboutMe || '',
      tutorCategory: tutor.tutorCategory || 'general',
      selectedCategories: Array.isArray(tutor.selectedCategories) ? tutor.selectedCategories : [],
      categoryCompletion: tutor.categoryCompletion || {},
      madrasaDetails: tutor.madrasaDetails,
      university: tutor.university || '',
      department: tutor.department || '',
      programDegree: tutor.programDegree || '',
      admissionYear: tutor.admissionYear || '',
      currentYearSemester: tutor.currentYearSemester || '',
      institution: tutor.institution || '',
      ssc: tutor.ssc,
      hsc: tutor.hsc,
      teachingExperienceYears: Number(tutor.teachingExperienceYears || 0),
      teachingMethod: tutor.teachingMethod || '',
      preferredClasses: Array.isArray(tutor.preferredClasses) ? tutor.preferredClasses : [],
      preferredSubjects: Array.isArray(tutor.preferredSubjects) ? tutor.preferredSubjects : [],
      preferredMediums: Array.isArray(tutor.preferredMediums) ? tutor.preferredMediums : [],
      categories: Array.isArray(tutor.categories) ? tutor.categories : [],
      onlineTeaching: Boolean(tutor.onlineTeaching),
      homeTuition: Boolean(tutor.homeTuition),
      coachingGroupTuition: Boolean(tutor.coachingGroupTuition),
      availableDays: Array.isArray(tutor.availableDays) ? tutor.availableDays : [],
      availableTime: tutor.availableTime || '',
      expectedSalary: Number(tutor.expectedSalary || 0),
      preferredStudentGender: tutor.preferredStudentGender || 'any',
      preferredClassLevel: tutor.preferredClassLevel || '',
      verificationStatus: tutor.verificationStatus,
      completionPercentage: Number(tutor.completionPercentage || 0),
      rating: Number(tutor.rating || 5.0),
      totalReviews: Number(tutor.totalReviews || 0),
      featured: Boolean(tutor.featured),
      badgeLevel: tutor.badgeLevel,
      trustScore: tutor.trustScore,
      isNidVerified: Boolean(tutor.isNidVerified),
      isStudentIdVerified: Boolean(tutor.isStudentIdVerified),
      isAcademicVerified: Boolean(tutor.isAcademicVerified),
      verifiedDate: tutor.verifiedDate,
      createdAt: tutor.createdAt
    };
  }

  private normalizeTutorDoc(id: string, data: any): TutorProfile {
    return {
      ...data,
      id: id || data.id,
      preferredAreas: Array.isArray(data.preferredAreas) ? data.preferredAreas : [],
      preferredSubjects: Array.isArray(data.preferredSubjects) ? data.preferredSubjects : [],
      preferredClasses: Array.isArray(data.preferredClasses) ? data.preferredClasses : [],
      preferredMediums: Array.isArray(data.preferredMediums) ? data.preferredMediums : [],
      categories: Array.isArray(data.categories) ? data.categories : [],
      availableDays: Array.isArray(data.availableDays) ? data.availableDays : [],
      selectedCategories: Array.isArray(data.selectedCategories) ? data.selectedCategories : undefined,
      categoryCvs: data.categoryCvs && typeof data.categoryCvs === 'object' ? data.categoryCvs : undefined,
      categoryCompletion: data.categoryCompletion && typeof data.categoryCompletion === 'object' ? data.categoryCompletion : undefined,
      customSubjects: Array.isArray(data.customSubjects) ? data.customSubjects : [],
      customClasses: Array.isArray(data.customClasses) ? data.customClasses : [],
      customMediums: Array.isArray(data.customMediums) ? data.customMediums : []
    } as TutorProfile;
  }

  private normalizeRequestDoc(id: string, data: any): TuitionRequest {
    return {
      ...data,
      id: id || data.id,
      subjects: Array.isArray(data.subjects) ? data.subjects : [],
      preferredDays: Array.isArray(data.preferredDays) ? data.preferredDays : [],
      customSubjects: Array.isArray(data.customSubjects) ? data.customSubjects : [],
      guardianName: data.guardianName || 'Guardian',
      phone: data.phone || data.guardianPhone || '',
      studentClass: data.studentClass || 'Class 9',
      medium: data.medium || 'Bangla Medium',
      area: data.area || 'Dhanmondi',
      location: data.location || data.area || 'Dhaka',
      monthlyBudget: typeof data.monthlyBudget === 'number' ? data.monthlyBudget : (Number(data.monthlyBudget) || 0),
      status: data.status || 'pending',
      createdAt: data.createdAt || new Date().toISOString()
    } as TuitionRequest;
  }

  private normalizeJobDoc(id: string, data: any): TuitionJob {
    return {
      ...data,
      id: id || data.id,
      subjects: Array.isArray(data.subjects) ? data.subjects : [],
      classLevel: data.classLevel || 'Class 9',
      medium: data.medium || 'Bangla Medium',
      area: data.area || 'Dhanmondi',
      district: data.district || 'Dhaka',
      status: data.status || 'published',
      salary: typeof data.salary === 'number' ? data.salary : (Number(data.salary) || 0),
      totalApplications: typeof data.totalApplications === 'number' ? data.totalApplications : 0
    } as TuitionJob;
  }

  private mergeScopedTutors(): void {
    const map = new Map<string, TutorProfile>();
    this.publicVerifiedTutors.forEach(t => map.set(t.id, t));
    // Private own tutor record always takes precedence over public summary
    this.privateOwnTutors.forEach(t => map.set(t.id, t));
    this.state.tutors = Array.from(map.values());
    this.saveState();
  }

  private mergeScopedJobs(): void {
    const map = new Map<string, TuitionJob>();
    this.publicPublishedJobs.forEach(j => map.set(j.id, j));
    this.ownJobs.forEach(j => map.set(j.id, j));
    this.state.jobs = Array.from(map.values());
    this.saveState();
  }

  private mergeScopedApplications(): void {
    const map = new Map<string, JobApplication>();
    this.tutorOwnApps.forEach(a => map.set(a.id, a));
    this.guardianOwnApps.forEach(a => map.set(a.id, a));
    this.state.applications = Array.from(map.values());
    this.saveState();
  }

  private mergeScopedReviews(): void {
    const map = new Map<string, ReviewRecord>();
    this.publicApprovedReviews.forEach(r => map.set(r.id, r));
    this.ownReviews.forEach(r => map.set(r.id, r));
    this.state.reviews = Array.from(map.values());
    this.saveState();
  }

  // Real-time Firebase Firestore Synchronizer
  public initFirestoreSync(): void {
    if (typeof window === 'undefined' || this.isFirestoreInitialized) return;
    this.isFirestoreInitialized = true;

    testConnection().then((connected) => {
      console.log('[Store] Firebase Firestore status:', connected ? 'Connected' : 'Offline/Initial');
      this.setupRealtimeListeners();
    }).catch((err) => {
      console.warn('[Store] Firestore connection check:', err);
      this.setupRealtimeListeners();
    });
  }

  private attachPublicListeners(): void {
    if (this.publicListenersAttached) return;
    this.publicListenersAttached = true;

    // 1. Public Settings (phone, WhatsApp, payment numbers, marquee — ZERO adminSecurity)
    this.publicUnsubs.push(
      onSnapshot(
        doc(db, 'settings', 'public'),
        (snap) => {
          if (snap.exists()) {
            const pubData = { ...(snap.data() as any) };
            delete pubData.adminSecurity;
            this.firestoreSynced.settings = true;
            this.state.settings = {
              ...this.state.settings,
              ...pubData,
              adminSecurity: this.state.settings.adminSecurity
            };
            this.saveState();
          }
        },
        (err) => {
          console.warn('[Firestore] public settings listener note:', err?.code || err?.message);
        }
      )
    );

    // 2. Public Published Jobs
    this.publicUnsubs.push(
      onSnapshot(
        query(collection(db, 'jobs'), where('status', '==', 'published'), limit(100)),
        (snapshot) => {
          if (this.currentIsAdmin) return;
          this.firestoreSynced.jobs = true;
          this.publicPublishedJobs = snapshot.docs.map(d => this.normalizeJobDoc(d.id, d.data()));
          this.mergeScopedJobs();
        },
        (err) => {
          console.warn('[Firestore] public jobs listener note:', err?.code || err?.message);
        }
      )
    );

    // 3. Public Verified Tutors (sanitized projection without phone/email/NID/KYC)
    this.publicUnsubs.push(
      onSnapshot(
        query(collection(db, 'public_tutors'), where('verificationStatus', '==', 'verified'), limit(100)),
        (snapshot) => {
          if (this.currentIsAdmin) return;
          this.firestoreSynced.public_tutors = true;
          this.publicVerifiedTutors = snapshot.docs.map(d => this.normalizeTutorDoc(d.id, d.data()));
          this.mergeScopedTutors();
        },
        (err) => {
          console.warn('[Firestore] public_tutors listener note:', err?.code || err?.message);
        }
      )
    );

    // 4. Public Published Notices
    this.publicUnsubs.push(
      onSnapshot(
        query(collection(db, 'notices'), where('status', '==', 'published'), limit(50)),
        (snapshot) => {
          if (this.currentIsAdmin) return;
          this.firestoreSynced.notices = true;
          const pubNotices = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as NoticeItem));
          if (pubNotices.length > 0) {
            this.state.notices = pubNotices;
            this.saveState();
          }
        },
        (err) => {
          console.warn('[Firestore] public notices listener note:', err?.code || err?.message);
        }
      )
    );

    // 5. Public Approved Reviews
    this.publicUnsubs.push(
      onSnapshot(
        query(collection(db, 'reviews'), where('status', '==', 'approved'), limit(100)),
        (snapshot) => {
          if (this.currentIsAdmin) return;
          this.firestoreSynced.reviews = true;
          this.publicApprovedReviews = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as ReviewRecord));
          this.mergeScopedReviews();
        },
        (err) => {
          console.warn('[Firestore] public reviews listener note:', err?.code || err?.message);
        }
      )
    );
  }

  private clearRoleListeners(): void {
    this.roleUnsubs.forEach(unsub => {
      try {
        unsub();
      } catch {}
    });
    this.roleUnsubs = [];
  }

  private setupRealtimeListeners(): void {
    try {
      this.attachPublicListeners();

      onAuthStateChanged(auth, async (fbUser: FirebaseUser | null) => {
        this.clearRoleListeners();

        if (!fbUser) {
          this.currentAuthUid = null;
          this.currentIsAdmin = false;
          this.privateOwnTutors = [];
          this.ownJobs = [];
          this.tutorOwnApps = [];
          this.guardianOwnApps = [];
          this.ownReviews = [];
          return;
        }

        let isAdmin = false;
        if (isAuthorizedAdminEmail(fbUser.email) && fbUser.emailVerified) {
          await ensureAdminRegistryDoc(fbUser);
          isAdmin = true;
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
            if (adminSnap.exists() && adminSnap.data()?.active !== false) {
              isAdmin = true;
            }
          } catch {
            isAdmin = false;
          }
        }

        this.currentAuthUid = fbUser.uid;
        this.currentIsAdmin = isAdmin;

        if (isAdmin) {
          this.attachAdminListeners();
        } else {
          this.attachUserScopedListeners(fbUser.uid);
        }
      });
    } catch (err) {
      console.warn('[Firestore] setupRealtimeListeners failed:', err);
    }
  }

  private attachAdminListeners(): void {
    // 1. All Tuition Requests
    this.roleUnsubs.push(
      onSnapshot(collection(db, 'requests'), (snapshot) => {
        const firestoreReqs = snapshot.docs.map(d => this.normalizeRequestDoc(d.id, d.data()));
        this.firestoreSynced.requests = true;
        this.state.requests = firestoreReqs.sort((a, b) =>
          new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        this.saveState();
      }, (err) => console.warn('[Firestore] admin requests listener note:', err))
    );

    // 2. All Tutor Profiles & CVs (auto-sync public_tutors mirror for verified tutors)
    this.roleUnsubs.push(
      onSnapshot(collection(db, 'tutors'), (snapshot) => {
        const firestoreTutors = snapshot.docs.map(d => this.normalizeTutorDoc(d.id, d.data()));
        this.firestoreSynced.tutors = true;
        this.state.tutors = firestoreTutors;
        this.saveState();

        // Keep public_tutors mirror synchronized when Admin views dashboard
        firestoreTutors.forEach(t => {
          if (t.verificationStatus === 'verified') {
            this.saveDocToFirestore('public_tutors', t.id, this.toPublicTutorProjection(t));
          }
        });
      }, (err) => console.warn('[Firestore] admin tutors listener note:', err))
    );

    // 3. All Jobs
    this.roleUnsubs.push(
      onSnapshot(collection(db, 'jobs'), (snapshot) => {
        this.firestoreSynced.jobs = true;
        this.state.jobs = snapshot.docs.map(d => this.normalizeJobDoc(d.id, d.data()));
        this.saveState();
      }, (err) => console.warn('[Firestore] admin jobs listener note:', err))
    );

    // 4. All Applications
    this.roleUnsubs.push(
      onSnapshot(collection(db, 'applications'), (snapshot) => {
        this.firestoreSynced.applications = true;
        this.state.applications = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as JobApplication));
        this.saveState();
      }, (err) => console.warn('[Firestore] admin applications listener note:', err))
    );

    // 5. All Users
    this.roleUnsubs.push(
      onSnapshot(collection(db, 'users'), (snapshot) => {
        const firestoreUsers = snapshot.docs.map(d => ({ ...(d.data() as any), id: (d.data() as any).id || d.id } as User));
        const hasAdmin = firestoreUsers.some(u => u.role === 'admin');
        this.firestoreSynced.users = true;
        this.state.users = hasAdmin ? firestoreUsers : [INITIAL_USERS[0], ...firestoreUsers];
        this.saveState();
      }, (err) => console.warn('[Firestore] admin users listener note:', err))
    );

    // 6. All Remaining Operational Collections
    const adminSimpleCols: Array<{
      col: string;
      apply: (docs: any[]) => void;
    }> = [
      { col: 'demos', apply: (docs) => { this.state.demos = docs; } },
      { col: 'confirmations', apply: (docs) => { this.state.confirmations = docs; } },
      { col: 'attendance', apply: (docs) => { this.state.attendance = docs; } },
      { col: 'payments', apply: (docs) => { this.state.payments = docs; } },
      { col: 'certificates', apply: (docs) => { this.state.certificates = docs; } },
      { col: 'reviews', apply: (docs) => { this.state.reviews = docs; } },
      { col: 'notices', apply: (docs) => { if (docs.length > 0 || this.firestoreSynced.notices) this.state.notices = docs; } },
      { col: 'messages', apply: (docs) => { this.state.messages = docs; } },
      { col: 'notifications', apply: (docs) => { this.state.notifications = docs; } },
      { col: 'referrals', apply: (docs) => { this.state.referrals = docs; } },
      { col: 'progress_reports', apply: (docs) => { this.state.progressReports = docs; } },
      { col: 'chat_conversations', apply: (docs) => { this.state.conversations = docs; } },
      { col: 'chat_messages', apply: (docs) => { this.state.chatMessages = docs; } }
    ];

    adminSimpleCols.forEach(({ col, apply }) => {
      this.roleUnsubs.push(
        onSnapshot(collection(db, col), (snapshot) => {
          this.firestoreSynced[col] = true;
          apply(snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id })));
          this.saveState();
        }, () => {})
      );
    });

    // 7. Admin Security Settings (strictly admin-only document)
    this.roleUnsubs.push(
      onSnapshot(doc(db, 'settings', 'adminSecurity'), (snap) => {
        if (snap.exists()) {
          const LEGACY_DEFAULT_HASH = '9ba5b4d71a7b4455e4230a991e795c0fd2d91c179ee0671b7add49cf9be962fb';
          const incomingSec = snap.data() as any;
          this.state.settings = {
            ...this.state.settings,
            adminSecurity: {
              ...this.state.settings.adminSecurity,
              ...incomingSec,
              adminPasswordHash:
                incomingSec.adminPasswordHash === '5078' || incomingSec.adminPasswordHash === LEGACY_DEFAULT_HASH
                  ? ''
                  : (incomingSec.adminPasswordHash || ''),
              adminPinHash:
                incomingSec.adminPinHash === LEGACY_DEFAULT_HASH
                  ? ''
                  : (incomingSec.adminPinHash || '')
            }
          };
          this.saveState();
        }
      }, () => {})
    );

    // Ensure settings/public doc is initialized in Firestore on first admin visit
    getDoc(doc(db, 'settings', 'public')).then((snap) => {
      if (!snap.exists()) {
        const { adminSecurity: _omit, ...publicSettings } = this.state.settings;
        this.saveDocToFirestore('settings', 'public', publicSettings);
      }
    }).catch(() => {});
  }

  private attachUserScopedListeners(uid: string): void {
    // 1. Own User profile(s)
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'users'), where('firebaseUid', '==', uid), limit(5)),
        (snapshot) => {
          this.firestoreSynced.users = true;
          const ownUsers = snapshot.docs.map(d => ({ ...(d.data() as any), id: (d.data() as any).id || d.id } as User));
          const map = new Map<string, User>();
          this.state.users.forEach(u => {
            if (u.role === 'admin') map.set(u.id, u);
          });
          ownUsers.forEach(u => map.set(u.id, u));
          this.state.users = Array.from(map.values());
          this.saveState();
        },
        () => {}
      )
    );

    // 2. Own Tutor profile (merged with public_tutors)
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'tutors'), where('firebaseUid', '==', uid), limit(5)),
        (snapshot) => {
          this.firestoreSynced.tutors = true;
          this.privateOwnTutors = snapshot.docs.map(d => this.normalizeTutorDoc(d.id, d.data()));
          this.mergeScopedTutors();
        },
        () => {}
      )
    );

    // 3. Own Requests
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'requests'), where('guardianFirebaseUid', '==', uid), limit(50)),
        (snapshot) => {
          this.firestoreSynced.requests = true;
          this.state.requests = snapshot.docs
            .map(d => this.normalizeRequestDoc(d.id, d.data()))
            .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
          this.saveState();
        },
        () => {}
      )
    );

    // 4. Own Jobs (merged with public published jobs)
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'jobs'), where('guardianFirebaseUid', '==', uid), limit(50)),
        (snapshot) => {
          this.ownJobs = snapshot.docs.map(d => this.normalizeJobDoc(d.id, d.data()));
          this.mergeScopedJobs();
        },
        () => {}
      )
    );

    // 5. Own Applications (as tutor or guardian)
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'applications'), where('tutorFirebaseUid', '==', uid), limit(100)),
        (snapshot) => {
          this.firestoreSynced.applications = true;
          this.tutorOwnApps = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as JobApplication));
          this.mergeScopedApplications();
        },
        () => {}
      )
    );
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'applications'), where('guardianFirebaseUid', '==', uid), limit(100)),
        (snapshot) => {
          this.firestoreSynced.applications = true;
          this.guardianOwnApps = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as JobApplication));
          this.mergeScopedApplications();
        },
        () => {}
      )
    );

    // 6. Participant-scoped collections
    const participantCollections: Array<{ col: string; apply: (docs: any[]) => void }> = [
      { col: 'demos', apply: (docs) => { this.state.demos = docs; } },
      { col: 'confirmations', apply: (docs) => { this.state.confirmations = docs; } },
      { col: 'attendance', apply: (docs) => { this.state.attendance = docs; } },
      { col: 'payments', apply: (docs) => { this.state.payments = docs; } },
      { col: 'chat_conversations', apply: (docs) => { this.state.conversations = docs; } },
      { col: 'chat_messages', apply: (docs) => { this.state.chatMessages = docs; } },
      { col: 'progress_reports', apply: (docs) => { this.state.progressReports = docs; } }
    ];

    participantCollections.forEach(({ col, apply }) => {
      this.roleUnsubs.push(
        onSnapshot(
          query(collection(db, col), where('participantUids', 'array-contains', uid), limit(100)),
          (snapshot) => {
            this.firestoreSynced[col] = true;
            apply(snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id })));
            this.saveState();
          },
          () => {}
        )
      );
    });

    // 7. Own Certificates, Notifications, Referrals & Own Reviews
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'certificates'), where('tutorFirebaseUid', '==', uid), limit(50)),
        (snapshot) => {
          this.firestoreSynced.certificates = true;
          this.state.certificates = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as CertificateRecord));
          this.saveState();
        },
        () => {}
      )
    );
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('firebaseUid', '==', uid), limit(100)),
        (snapshot) => {
          this.firestoreSynced.notifications = true;
          this.state.notifications = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as NotificationItem));
          this.saveState();
        },
        () => {}
      )
    );
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'referrals'), where('referrerFirebaseUid', '==', uid), limit(50)),
        (snapshot) => {
          this.firestoreSynced.referrals = true;
          this.state.referrals = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as ReferralRecord));
          this.saveState();
        },
        () => {}
      )
    );
    this.roleUnsubs.push(
      onSnapshot(
        query(collection(db, 'reviews'), where('participantUids', 'array-contains', uid), limit(100)),
        (snapshot) => {
          this.ownReviews = snapshot.docs.map(d => ({ ...(d.data() as any), id: d.id } as ReviewRecord));
          this.mergeScopedReviews();
        },
        () => {}
      )
    );
  }

  public clearPrivateSessionData(): void {
    this.privateOwnTutors = [];
    this.ownJobs = [];
    this.tutorOwnApps = [];
    this.guardianOwnApps = [];
    this.ownReviews = [];

    this.state = {
      ...this.state,
      users: this.state.users.filter(u => u.role === 'admin').map(u => ({
        ...u,
        passwordHash: undefined,
        passwordSalt: undefined,
        adminPinHash: undefined,
        adminPinSalt: undefined
      })),
      tutors: this.publicVerifiedTutors.length > 0 ? this.publicVerifiedTutors : [],
      requests: [],
      jobs: this.publicPublishedJobs.length > 0 ? this.publicPublishedJobs : [],
      applications: [],
      demos: [],
      confirmations: [],
      attendance: [],
      payments: [],
      certificates: [],
      reviews: this.publicApprovedReviews.length > 0 ? this.publicApprovedReviews : [],
      notifications: [],
      messages: [],
      referrals: [],
      conversations: [],
      chatMessages: [],
      progressReports: []
    };
    this.saveState();
  }

  public hydrateSignedInUser(user: User, tutor?: TutorProfile | null): void {
    const cleanUser: User = { ...user };
    const existingUsers = this.state.users.filter(u => u.id !== cleanUser.id);
    this.state.users = [...existingUsers, cleanUser];

    if (tutor) {
      const normalized = this.normalizeTutorDoc(tutor.id, tutor);
      this.privateOwnTutors = [normalized, ...this.privateOwnTutors.filter(t => t.id !== normalized.id)];
      this.mergeScopedTutors();
    } else {
      this.saveState();
    }
  }

  // Firestore Document Write & Delete Helpers
  public async saveDocToFirestore(col: string, id: string, data: any): Promise<void> {
    try {
      const sanitized = JSON.parse(JSON.stringify(data));
      if (col === 'users' && sanitized && typeof sanitized === 'object') {
        delete sanitized.password;
        delete sanitized.adminPinHash;
        delete sanitized.adminPinSalt;
        if (sanitized.firebaseAuthSynced === true) {
          delete sanitized.passwordHash;
          delete sanitized.passwordSalt;
        }
      }
      if (col === 'tutors' && sanitized && typeof sanitized === 'object') {
        delete sanitized.password;
        delete sanitized.passwordHash;
        delete sanitized.passwordSalt;
        if (!sanitized.firebaseUid && auth.currentUser?.uid && sanitized.userId === this.state.users.find(u => u.firebaseUid === auth.currentUser?.uid)?.id) {
          sanitized.firebaseUid = auth.currentUser.uid;
        }
      }
      await setDoc(doc(db, col, id), sanitized);
      if (col === 'tutors' && sanitized?.verificationStatus === 'verified') {
        const pubProj = JSON.parse(JSON.stringify(this.toPublicTutorProjection(sanitized as TutorProfile)));
        await setDoc(doc(db, 'public_tutors', id), pubProj).catch(() => {});
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `${col}/${id}`);
      } catch {
        // Error already logged in structured JSON format via handleFirestoreError
      }
    }
  }

  public async deleteDocFromFirestore(col: string, id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, col, id));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `${col}/${id}`);
      } catch {
        // Error already logged cleanly
      }
    }
  }

  public async syncWithServer(): Promise<void> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      const res = await fetch('/api/sync', {
        signal: controller.signal,
        headers: this.getAuthHeaders()
      });
      clearTimeout(timeoutId);

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          return;
        }

        const json = await res.json();
        if (json.success && json.data) {
          const s = json.data;
          let changed = false;

          // Only use server fallback if Firestore listener has NOT synced yet (prevents resurrecting deleted docs)
          if (!this.firestoreSynced.requests && Array.isArray(s.requests) && s.requests.length > 0 && this.state.requests.length === 0) {
            this.state.requests = s.requests.map((r: any) => ({
              ...r,
              subjects: Array.isArray(r.subjects) ? r.subjects : [],
              preferredDays: Array.isArray(r.preferredDays) ? r.preferredDays : []
            }));
            changed = true;
          }
          if (!this.firestoreSynced.jobs && Array.isArray(s.jobs) && s.jobs.length > 0 && this.state.jobs.length === 0) {
            this.state.jobs = s.jobs.map((j: any) => ({
              ...j,
              subjects: Array.isArray(j.subjects) ? j.subjects : []
            }));
            changed = true;
          }
          if (!this.firestoreSynced.applications && Array.isArray(s.applications) && s.applications.length > 0 && this.state.applications.length === 0) {
            this.state.applications = s.applications;
            changed = true;
          }
          if (!this.firestoreSynced.tutors && !this.firestoreSynced.public_tutors && Array.isArray(s.tutors) && s.tutors.length > 0 && this.state.tutors.length === 0) {
            this.state.tutors = s.tutors;
            changed = true;
          }
          if (!this.firestoreSynced.users && Array.isArray(s.users) && s.users.length > 0 && this.state.users.length === 0) {
            this.state.users = s.users;
            changed = true;
          }
          if (s.settings && !this.firestoreSynced.settings) {
            const { adminSecurity: _omit, ...pubSettings } = s.settings;
            this.state.settings = {
              ...this.state.settings,
              ...pubSettings,
              adminSecurity: this.state.settings.adminSecurity
            };
            changed = true;
          }

          if (changed) {
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
            } catch {}
            this.notify();
          }
        }
      }
    } catch {
      // offline / static Netlify hosting
    }
  }

  private loadState(): StoreState {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        const isFreshClean = parsed._freshCleanV10 === true;
        if (isFreshClean) {
          const rawUsers = (Array.isArray(parsed.users) && parsed.users.length > 0)
            ? parsed.users.filter((u: User) => !u.id.startsWith('user_tutor_') && u.id !== 'user_guardian_01')
            : INITIAL_USERS;
          const hasAdmin = rawUsers.some((u: User) => u.role === 'admin');
          const finalUsers = hasAdmin ? rawUsers : [INITIAL_USERS[0], ...rawUsers];

          const cleanTutors = (Array.isArray(parsed.tutors) ? parsed.tutors : [])
            .filter((t: TutorProfile) => !t.id.startsWith('tut_01') && !t.id.startsWith('tut_02') && !t.id.startsWith('tut_03') && !t.id.startsWith('tut_04'));

          const rawAdminSec = parsed.settings?.adminSecurity || {};
          const loadedSettings = {
            ...DEFAULT_SETTINGS,
            ...(parsed.settings || {}),
            publicPhone: (parsed.settings?.publicPhone && parsed.settings.publicPhone !== '+8809638284290') ? parsed.settings.publicPhone : '+8801752617360',
            whatsAppRaw: (parsed.settings?.whatsAppRaw && parsed.settings.whatsAppRaw !== '01610582917') ? parsed.settings.whatsAppRaw : '01752617360',
            whatsAppIntl: (parsed.settings?.whatsAppIntl && parsed.settings.whatsAppIntl !== '+8801610582917') ? parsed.settings.whatsAppIntl : '+8801752617360',
            socialLinks: {
              ...DEFAULT_SETTINGS.socialLinks,
              ...(parsed.settings?.socialLinks || {}),
              whatsapp: 'https://wa.me/8801752617360'
            },
            paymentAccounts: {
              ...DEFAULT_SETTINGS.paymentAccounts,
              ...(parsed.settings?.paymentAccounts || {}),
              bkashNumber: '01610582917',
              nagadNumber: '01610582917'
            },
            adminSecurity: {
              ...DEFAULT_SETTINGS.adminSecurity,
              ...rawAdminSec,
              adminPasswordHash:
                rawAdminSec.adminPasswordHash === '5078' ||
                rawAdminSec.adminPasswordHash === '9ba5b4d71a7b4455e4230a991e795c0fd2d91c179ee0671b7add49cf9be962fb'
                  ? ''
                  : (rawAdminSec.adminPasswordHash || ''),
              adminPinHash:
                rawAdminSec.adminPinHash === '9ba5b4d71a7b4455e4230a991e795c0fd2d91c179ee0671b7add49cf9be962fb'
                  ? ''
                  : (rawAdminSec.adminPinHash || '')
            }
          };

          return {
            settings: loadedSettings,
            users: finalUsers,
            tutors: cleanTutors.map((t: TutorProfile) => ({
              ...t,
              preferredAreas: Array.isArray(t.preferredAreas) ? t.preferredAreas : [],
              preferredSubjects: Array.isArray(t.preferredSubjects) ? t.preferredSubjects : [],
              preferredClasses: Array.isArray(t.preferredClasses) ? t.preferredClasses : [],
              preferredMediums: Array.isArray(t.preferredMediums) ? t.preferredMediums : [],
              availableDays: Array.isArray(t.availableDays) ? t.availableDays : [],
              selectedCategories: Array.isArray(t.selectedCategories) ? t.selectedCategories : undefined,
              categoryCvs: t.categoryCvs && typeof t.categoryCvs === 'object' ? t.categoryCvs : undefined
            })),
            requests: (Array.isArray(parsed.requests) ? parsed.requests : []).map((r: TuitionRequest) => ({
              ...r,
              subjects: Array.isArray(r.subjects) ? r.subjects : [],
              preferredDays: Array.isArray(r.preferredDays) ? r.preferredDays : [],
              customSubjects: Array.isArray(r.customSubjects) ? r.customSubjects : []
            })),
            jobs: (Array.isArray(parsed.jobs) ? parsed.jobs : []).map((j: TuitionJob) => ({
              ...j,
              subjects: Array.isArray(j.subjects) ? j.subjects : []
            })),
            applications: Array.isArray(parsed.applications) ? parsed.applications : [],
            _freshCleanV10: true,
            demos: Array.isArray(parsed.demos) ? parsed.demos : [],
            confirmations: Array.isArray(parsed.confirmations) ? parsed.confirmations : [],
            attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
            payments: Array.isArray(parsed.payments) ? parsed.payments : [],
            certificates: Array.isArray(parsed.certificates) ? parsed.certificates : [],
            reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
            notices: Array.isArray(parsed.notices) && parsed.notices.length > 0 ? parsed.notices : INITIAL_NOTICES,
            messages: Array.isArray(parsed.messages) ? parsed.messages : [],
            referrals: Array.isArray(parsed.referrals) ? parsed.referrals : [],
            adminNotes: Array.isArray(parsed.adminNotes) ? parsed.adminNotes : [],
            activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
            shortlists: Array.isArray(parsed.shortlists) ? parsed.shortlists : [],
            conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
            chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
            progressReports: Array.isArray(parsed.progressReports) ? parsed.progressReports : []
          };
        }
      }
    } catch {
      // ignore corrupt data
    }

    return {
      settings: DEFAULT_SETTINGS,
      users: INITIAL_USERS,
      tutors: INITIAL_TUTORS,
      requests: INITIAL_REQUESTS,
      jobs: INITIAL_JOBS,
      applications: INITIAL_APPLICATIONS,
      demos: INITIAL_DEMOS,
      confirmations: INITIAL_CONFIRMATIONS,
      attendance: INITIAL_ATTENDANCE,
      payments: INITIAL_PAYMENTS,
      certificates: INITIAL_CERTIFICATES,
      reviews: INITIAL_REVIEWS,
      notifications: INITIAL_NOTIFICATIONS,
      notices: INITIAL_NOTICES,
      messages: INITIAL_MESSAGES,
      referrals: INITIAL_REFERRALS,
      adminNotes: INITIAL_ADMIN_NOTES,
      activityLogs: INITIAL_ACTIVITY_LOGS,
      shortlists: [],
      conversations: INITIAL_CONVERSATIONS,
      chatMessages: INITIAL_CHAT_MESSAGES,
      progressReports: INITIAL_PROGRESS_REPORTS,
      _freshCleanV10: true
    };
  }

  private saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // storage full or disabled
    }
    this.notify();
  }

  public ensureAdminUser(): User {
    let admin = this.state.users.find(u => u.role === 'admin');
    if (!admin) {
      admin = INITIAL_USERS[0];
      this.state.users = [admin, ...this.state.users];
      this.saveState();
      this.notify();
    }
    return admin;
  }

  public subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(fn => fn());
  }

  public getState(): StoreState {
    return this.state;
  }

  public getSettings(): SystemSettings {
    return this.state.settings;
  }

  public updateSettings(newSettings: Partial<SystemSettings>) {
    this.state.settings = { ...this.state.settings, ...newSettings };
    if (newSettings.whatsAppRaw) {
      const raw = newSettings.whatsAppRaw.replace(/[^0-9]/g, '');
      const intl = raw.startsWith('880') ? `+${raw}` : raw.startsWith('0') ? `+88${raw}` : `+880${raw}`;
      this.state.settings.whatsAppIntl = intl;
    }
    this.logActivity('SETTINGS_UPDATED', 'Updated central platform configuration.');
    this.saveState();

    // Always write non-sensitive public fields to settings/public (strip adminSecurity)
    const { adminSecurity: _omitSecurity, ...publicSettings } = this.state.settings;
    if (auth.currentUser) {
      this.saveDocToFirestore('settings', 'public', publicSettings);
    }

    if (newSettings.adminSecurity) {
      if (auth.currentUser) {
        this.saveDocToFirestore('settings', 'adminSecurity', {
          ...this.state.settings.adminSecurity,
          updatedAt: new Date().toISOString()
        });
      }
      fetch('/api/admin/security', {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(newSettings.adminSecurity)
      }).catch(() => {});
    }
  }

  // Users & Auth
  public createUser(userData: Omit<User, 'id' | 'createdAt'>): User {
    // Hard security block: public registration flow can never create an admin role
    const safeRole: User['role'] = userData.role === 'tutor' ? 'tutor' : 'guardian';
    if (userData.role === 'admin') {
      throw new Error('Unauthorized role assignment: admin accounts cannot be self-registered.');
    }

    const id = `user_${Date.now()}`;
    const namePrefix = (userData.name || '').trim().split(' ')[0].replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'TH';
    const referralCode = `${namePrefix}-TH${Math.floor(10 + Math.random() * 90)}`;
    const newUser: User = {
      ...userData,
      role: safeRole,
      id,
      status: 'active',
      referralCode,
      createdAt: new Date().toISOString()
    };
    this.state.users = [...this.state.users, newUser];

    if (safeRole === 'tutor') {
      const tutorId = `tut_${Date.now()}`;
      const baseTutor: TutorProfile = {
        id: tutorId,
        userId: id,
        firebaseUid: userData.firebaseUid || auth.currentUser?.uid,
        fullName: userData.name || '',
        photo: '',
        gender: userData.gender === 'female' ? 'female' : 'male',
        phone: userData.phone || '',
        email: userData.email || '',
        currentAddress: userData.location || '',
        permanentAddress: '',
        district: userData.district || '',
        area: '',
        preferredAreas: [],
        aboutMe: '',
        university: '',
        department: '',
        programDegree: '',
        admissionYear: '',
        currentYearSemester: '',
        institution: '',
        ssc: { schoolOrCollege: '', gpa: '', passingYear: '' },
        hsc: { schoolOrCollege: '', gpa: '', passingYear: '' },
        teachingExperienceYears: 0,
        teachingMethod: '',
        preferredClasses: [],
        preferredSubjects: [],
        preferredMediums: [],
        categories: [],
        onlineTeaching: false,
        homeTuition: false,
        coachingGroupTuition: false,
        availableDays: [],
        availableTime: '',
        expectedSalary: 0,
        preferredStudentGender: 'any',
        preferredClassLevel: '',
        selectedCategories: [],
        categoryCvs: {},
        categoryCompletion: {},
        verificationStatus: 'draft',
        completionPercentage: 0,
        rating: 5.0,
        totalReviews: 0
      };
      baseTutor.completionPercentage = calculateCvCompletion(baseTutor).percent;
      this.state.tutors = [baseTutor, ...this.state.tutors];

      fetch('/api/tutors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(baseTutor)
      }).catch(() => {});

      // Central Firestore Real-Time Sync for Tutor
      this.saveDocToFirestore('tutors', baseTutor.id, baseTutor);
    }

    this.logActivity('USER_REGISTERED', `Created account ${newUser.name || newUser.email || newUser.phone || newUser.id} as ${newUser.role}`);
    this.saveState();

    // Central Firestore Real-Time Sync for User
    this.saveDocToFirestore('users', newUser.id, newUser);

    fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newUser)
    }).catch(() => {});

    return newUser;
  }

  public updateUser(userId: string, updates: Partial<User>): User | undefined {
    let updatedUser: User | undefined;
    this.state.users = this.state.users.map(u => {
      if (u.id === userId) {
        // Prevent escalating a non-admin account into an admin via profile update
        const safeUpdates: Partial<User> = { ...updates };
        if (u.role !== 'admin' && safeUpdates.role === 'admin') {
          delete safeUpdates.role;
        }
        updatedUser = { ...u, ...safeUpdates };
        return updatedUser;
      }
      return u;
    });
    if (updatedUser) {
      this.logActivity('USER_UPDATED', `Updated user details for ${updatedUser.name || updatedUser.id} (${userId})`);
      this.saveState();
      this.saveDocToFirestore('users', userId, updatedUser);
    }
    return updatedUser;
  }

  public findUserByPhoneOrEmail(identifier: string): User | undefined {
    const clean = identifier.trim().toLowerCase();
    if (!clean) return undefined;

    const normalizeDigits = (val: string): string => {
      const d = (val || '').replace(/[^0-9]/g, '');
      if (d.startsWith('8801') && d.length === 13) return d.slice(2);
      if (d.startsWith('1') && d.length === 10) return `0${d}`;
      return d;
    };

    const cleanDigits = normalizeDigits(clean);
    const isEmailQuery = clean.includes('@');

    return this.state.users.find(u => {
      if (u.email && u.email.trim().toLowerCase() === clean) return true;
      if (u.authEmail && u.authEmail.trim().toLowerCase() === clean) return true;
      if (!isEmailQuery && cleanDigits.length >= 10) {
        const userDigits = normalizeDigits(u.phone || '');
        if (userDigits.length >= 10 && userDigits === cleanDigits) {
          return true;
        }
      }
      return false;
    });
  }

  public getGuardians(): User[] {
    return this.state.users.filter(u => u.role === 'guardian');
  }

  public updateGuardianStatus(guardianId: string, status: 'active' | 'suspended') {
    this.state.users = this.state.users.map(u => u.id === guardianId ? { ...u, status } : u);
    this.logActivity('GUARDIAN_STATUS_UPDATED', `Set guardian ${guardianId} status to ${status}`);
    this.saveState();
    const updated = this.getUserById(guardianId);
    if (updated) {
      this.saveDocToFirestore('users', guardianId, updated);
    }
  }

  public deleteGuardian(guardianId: string, performedBy: string = 'Admin') {
    const guardian = this.getUserById(guardianId);
    const linkedRequests = this.state.requests.filter(r => r.guardianId === guardianId);
    const linkedJobs = this.state.jobs.filter(j => j.guardianId === guardianId);
    const linkedDemos = this.state.demos.filter(d => d.guardianId === guardianId);
    const linkedConfs = this.state.confirmations.filter(c => c.guardianId === guardianId);
    const linkedAtt = this.state.attendance.filter(a => a.guardianId === guardianId);
    const linkedPays = this.state.payments.filter(p => p.guardianId === guardianId);
    const linkedRevs = this.state.reviews.filter(r => r.guardianId === guardianId);
    const linkedConvs = this.state.conversations.filter(c => c.guardianId === guardianId);

    // Cascade-delete linked requests & their converted live jobs first
    linkedRequests.forEach(req => this.deleteTuitionRequest(req.id, performedBy));
    linkedJobs.forEach(job => {
      if (this.state.jobs.some(j => j.id === job.id)) {
        this.deleteJob(job.id, performedBy);
      }
    });

    this.state.users = this.state.users.filter(u => u.id !== guardianId);
    this.state.demos = this.state.demos.filter(d => d.guardianId !== guardianId);
    this.state.confirmations = this.state.confirmations.filter(c => c.guardianId !== guardianId);
    this.state.attendance = this.state.attendance.filter(a => a.guardianId !== guardianId);
    this.state.payments = this.state.payments.filter(p => p.guardianId !== guardianId);
    this.state.reviews = this.state.reviews.filter(r => r.guardianId !== guardianId);
    linkedConvs.forEach(c => this.deleteConversation(c.id));

    this.logActivity('GUARDIAN_DELETED', `Deleted guardian ${guardian?.name || guardianId} and all linked records`, performedBy);
    this.saveState();

    this.deleteDocFromFirestore('users', guardianId);
    const hdrs = this.getAuthHeaders();
    linkedDemos.forEach(d => {
      this.deleteDocFromFirestore('demos', d.id);
      fetch(`/api/demos/${d.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedConfs.forEach(c => {
      this.deleteDocFromFirestore('confirmations', c.id);
      fetch(`/api/confirmations/${c.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedAtt.forEach(a => this.deleteDocFromFirestore('attendance', a.id));
    linkedPays.forEach(p => {
      this.deleteDocFromFirestore('payments', p.id);
      fetch(`/api/payments/${p.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedRevs.forEach(r => {
      this.deleteDocFromFirestore('reviews', r.id);
      fetch(`/api/reviews/${r.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });

    fetch(`/api/users/${guardianId}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
  }

  // Tutors
  public getTutors(): TutorProfile[] {
    return this.state.tutors;
  }

  public getTutorById(id: string): TutorProfile | undefined {
    return this.state.tutors.find(t => t.id === id);
  }

  public getTutorByUserId(userId: string): TutorProfile | undefined {
    return this.state.tutors.find(t => t.userId === userId);
  }

  public deleteTutor(tutorId: string, performedBy: string = 'Admin') {
    const tutor = this.getTutorById(tutorId);
    const linkedApps = this.state.applications.filter(a => a.tutorId === tutorId);
    const linkedDemos = this.state.demos.filter(d => d.tutorId === tutorId);
    const linkedConfs = this.state.confirmations.filter(c => c.tutorId === tutorId);
    const linkedAtt = this.state.attendance.filter(a => a.tutorId === tutorId);
    const linkedPays = this.state.payments.filter(p => p.tutorId === tutorId);
    const linkedRevs = this.state.reviews.filter(r => r.tutorId === tutorId);
    const linkedCerts = this.state.certificates.filter(c => c.tutorId === tutorId);
    const linkedConvs = this.state.conversations.filter(c => c.tutorId === tutorId);

    // Update jobs that had applications from this tutor or had this tutor assigned
    const affectedJobs: TuitionJob[] = [];
    this.state.jobs = this.state.jobs.map(j => {
      const appCountForTutor = linkedApps.filter(a => a.jobId === j.id).length;
      const isAssigned = j.assignedTutorId === tutorId;
      if (appCountForTutor > 0 || isAssigned) {
        const updatedJob: TuitionJob = {
          ...j,
          totalApplications: Math.max(0, (j.totalApplications || 0) - appCountForTutor),
          ...(isAssigned ? {
            status: 'published',
            assignedTutorId: undefined,
            assignedTutorName: undefined,
            assignedDate: undefined
          } : {})
        };
        affectedJobs.push(updatedJob);
        return updatedJob;
      }
      return j;
    });

    this.state.tutors = this.state.tutors.filter(t => t.id !== tutorId);
    if (tutor?.userId) {
      this.state.users = this.state.users.filter(u => u.id !== tutor.userId);
    }
    this.state.applications = this.state.applications.filter(a => a.tutorId !== tutorId);
    this.state.demos = this.state.demos.filter(d => d.tutorId !== tutorId);
    this.state.confirmations = this.state.confirmations.filter(c => c.tutorId !== tutorId);
    this.state.attendance = this.state.attendance.filter(a => a.tutorId !== tutorId);
    this.state.payments = this.state.payments.filter(p => p.tutorId !== tutorId);
    this.state.reviews = this.state.reviews.filter(r => r.tutorId !== tutorId);
    this.state.certificates = this.state.certificates.filter(c => c.tutorId !== tutorId);
    linkedConvs.forEach(c => this.deleteConversation(c.id));

    this.logActivity('TUTOR_DELETED', `Deleted tutor ${tutor?.fullName || tutorId} (${tutorId}) and all linked records`, performedBy);
    this.saveState();

    // Cascade delete from Firestore & Express
    const hdrs = this.getAuthHeaders();
    this.deleteDocFromFirestore('tutors', tutorId);
    this.deleteDocFromFirestore('public_tutors', tutorId);
    fetch(`/api/tutors/${tutorId}`, { method: 'DELETE', headers: hdrs }).catch(() => {});

    if (tutor?.userId) {
      this.deleteDocFromFirestore('users', tutor.userId);
      fetch(`/api/users/${tutor.userId}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    }

    linkedApps.forEach(a => {
      this.deleteDocFromFirestore('applications', a.id);
      fetch(`/api/applications/${a.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedDemos.forEach(d => {
      this.deleteDocFromFirestore('demos', d.id);
      fetch(`/api/demos/${d.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedConfs.forEach(c => {
      this.deleteDocFromFirestore('confirmations', c.id);
      fetch(`/api/confirmations/${c.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedAtt.forEach(a => this.deleteDocFromFirestore('attendance', a.id));
    linkedPays.forEach(p => {
      this.deleteDocFromFirestore('payments', p.id);
      fetch(`/api/payments/${p.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedRevs.forEach(r => {
      this.deleteDocFromFirestore('reviews', r.id);
      fetch(`/api/reviews/${r.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedCerts.forEach(c => {
      this.deleteDocFromFirestore('certificates', c.id);
      fetch(`/api/certificates/${c.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    affectedJobs.forEach(j => {
      this.saveDocToFirestore('jobs', j.id, j);
    });
  }

  public updateTutorProfile(tutorId: string, updates: Partial<TutorProfile>) {
    // Strip any accidental sensitive auth fields so passwords/hashes never enter Tutor CV documents
    const safeUpdates: Record<string, any> = { ...updates };
    delete safeUpdates.password;
    delete safeUpdates.passwordHash;
    delete safeUpdates.passwordSalt;
    delete safeUpdates.adminPinHash;
    delete safeUpdates.adminPinSalt;

    this.state.tutors = this.state.tutors.map(t => {
      if (t.id === tutorId) {
        const merged: TutorProfile = { ...t, ...(safeUpdates as Partial<TutorProfile>) };
        const overall = calculateOverallTutorProfileCompletion(merged);
        merged.completionPercentage = overall.percent;
        merged.categoryCompletion = {
          general: overall.categoriesProgress.general.percent,
          qawmi_madrasa: overall.categoriesProgress.qawmi_madrasa.percent,
          alia_madrasa: overall.categoriesProgress.alia_madrasa.percent
        };
        return merged;
      }
      return t;
    });
    this.saveState();

    const currentTutor = this.getTutorById(tutorId);
    if (currentTutor) {
      // Sync basic profile fields onto linked User record without elevating role
      if (currentTutor.userId) {
        const linkedUser = this.getUserById(currentTutor.userId);
        if (linkedUser && linkedUser.role !== 'admin') {
          this.updateUser(linkedUser.id, {
            name: currentTutor.fullName || linkedUser.name,
            phone: currentTutor.phone || linkedUser.phone,
            email: currentTutor.email || linkedUser.email,
            district: currentTutor.district || linkedUser.district,
            location: currentTutor.area
              ? `${currentTutor.area}${currentTutor.district ? `, ${currentTutor.district}` : ''}`
              : (currentTutor.currentAddress || linkedUser.location),
            avatar: currentTutor.photo !== undefined ? currentTutor.photo : linkedUser.avatar,
            gender: currentTutor.gender || linkedUser.gender
          });
        }
      }

      // 1. Central Firestore Real-Time Sync
      this.saveDocToFirestore('tutors', tutorId, currentTutor);

      // 2. Dual-sync with Express server
      fetch('/api/tutors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentTutor)
      }).catch(() => {});
    }
  }

  public toggleTutorCategory(tutorId: string, category: TutorCategoryType, enabled: boolean): TutorProfile | undefined {
    const tutor = this.getTutorById(tutorId);
    if (!tutor) return undefined;

    const currentSelected = getTutorSelectedCategories(tutor);
    const nextSelected = enabled
      ? Array.from(new Set([...currentSelected, category]))
      : currentSelected.filter(c => c !== category);

    // Preserve any existing CV data in categoryCvs[category] when toggling
    const nextPrimary: TutorCategoryType = nextSelected.includes(tutor.tutorCategory || 'general')
      ? (tutor.tutorCategory || 'general')
      : (nextSelected[0] || 'general');

    this.updateTutorProfile(tutorId, {
      selectedCategories: nextSelected,
      tutorCategory: nextPrimary
    });

    return this.getTutorById(tutorId);
  }

  public saveCategoryCv(
    tutorId: string,
    category: TutorCategoryType,
    categoryData: GeneralTutorCvData | QawmiTutorCvData | AliaTutorCvData,
    basicUpdates?: Partial<TutorProfile>
  ): TutorProfile | undefined {
    const tutor = this.getTutorById(tutorId);
    if (!tutor) return undefined;

    const currentSelected = getTutorSelectedCategories(tutor);
    const nextSelected = Array.from(new Set([...currentSelected, category]));
    const nextCategoryCvs: TutorCategoryCvs = {
      ...(tutor.categoryCvs || {}),
      [category]: {
        ...categoryData,
        updatedAt: new Date().toISOString()
      }
    };

    // Build synchronized summary fields across all selected categories so FindTutor / Job Matching remain unified
    const mergedSubjects = new Set<string>();
    const mergedAreas = new Set<string>();
    const mergedMediums = new Set<string>();
    const mergedClasses = new Set<string>();
    let maxExp = 0;
    let repSalary = 0;
    let anyHome = false;
    let anyOnline = false;

    const catsToSummarize = nextSelected.length > 0 ? nextSelected : [category];
    for (const cat of catsToSummarize) {
      const cv = cat === category ? categoryData : (nextCategoryCvs[cat] || getCategoryCvData(tutor, cat));
      if (cat === 'general') {
        const g = cv as GeneralTutorCvData;
        (g.preferredSubjects || []).forEach(s => mergedSubjects.add(s));
        (g.preferredAreas || []).forEach(a => mergedAreas.add(a));
        (g.preferredMediums || []).forEach(m => mergedMediums.add(m));
        (g.preferredClasses || []).forEach(c => mergedClasses.add(c));
        maxExp = Math.max(maxExp, Number(g.teachingExperienceYears || 0));
        if ((g.expectedSalary || 0) > 0 && repSalary === 0) repSalary = Number(g.expectedSalary);
        if (g.homeTuition) anyHome = true;
        if (g.onlineTuition) anyOnline = true;
      } else if (cat === 'qawmi_madrasa') {
        const q = cv as QawmiTutorCvData;
        (q.qawmiSubjects || []).forEach(s => mergedSubjects.add(s));
        (q.preferredAreas || []).forEach(a => mergedAreas.add(a));
        mergedMediums.add('Quran & Arabic Learning');
        if (q.isHafiz || q.tajweedQiratSkill) mergedMediums.add('Hifz & Tajweed');
        maxExp = Math.max(maxExp, Number(q.teachingExperienceYears || 0));
        if ((q.expectedSalary || 0) > 0 && repSalary === 0) repSalary = Number(q.expectedSalary);
        if (q.homeTuition) anyHome = true;
        if (q.onlineTuition) anyOnline = true;
      } else {
        const al = cv as AliaTutorCvData;
        (al.teachingSubjects || []).forEach(s => mergedSubjects.add(s));
        (al.preferredAreas || []).forEach(a => mergedAreas.add(a));
        mergedMediums.add('Madrasa / Islamic Curriculum');
        maxExp = Math.max(maxExp, Number(al.teachingExperienceYears || 0));
        if ((al.expectedSalary || 0) > 0 && repSalary === 0) repSalary = Number(al.expectedSalary);
        if (al.homeTuition) anyHome = true;
        if (al.onlineTuition) anyOnline = true;
      }
    }

    const genCv = nextCategoryCvs.general;
    const qawCv = nextCategoryCvs.qawmi_madrasa;
    const aliCv = nextCategoryCvs.alia_madrasa;

    const primaryCategory = tutor.tutorCategory && nextSelected.includes(tutor.tutorCategory)
      ? tutor.tutorCategory
      : category;

    const summaryUniversity =
      (category === 'general' ? (categoryData as GeneralTutorCvData).institution : '') ||
      genCv?.institution ||
      (category === 'alia_madrasa' ? (categoryData as AliaTutorCvData).madrasaName : aliCv?.madrasaName) ||
      (category === 'qawmi_madrasa' ? (categoryData as QawmiTutorCvData).madrasaName : qawCv?.madrasaName) ||
      tutor.university ||
      '';

    const summaryDepartment =
      (category === 'general' ? (categoryData as GeneralTutorCvData).department : '') ||
      genCv?.department ||
      (category === 'alia_madrasa' ? (categoryData as AliaTutorCvData).highestDegree : aliCv?.highestDegree) ||
      (category === 'qawmi_madrasa' ? (categoryData as QawmiTutorCvData).educationLevel : qawCv?.educationLevel) ||
      tutor.department ||
      '';

    const madrasaSource = category === 'qawmi_madrasa'
      ? (categoryData as QawmiTutorCvData)
      : qawCv;
    const aliaSource = category === 'alia_madrasa'
      ? (categoryData as AliaTutorCvData)
      : aliCv;

    const updatedMadrasaDetails = madrasaSource
      ? {
          category: 'qawmi_madrasa' as TutorCategoryType,
          isHafiz: Boolean(madrasaSource.isHafiz),
          qiratTajweedCertificate: madrasaSource.tajweedQiratSkill || '',
          madrasaBoard: madrasaSource.madrasaBoard || '',
          highestSanadOrDegree: madrasaSource.educationLevel || '',
          sanadPassingYear: madrasaSource.passingYear || '',
          sanadDivisionOrGpa: madrasaSource.examDivisionOrResult || '',
          specializationDept: madrasaSource.quranArabicSkills || '',
          currentKhidmatOrInstitution: madrasaSource.madrasaName || ''
        }
      : aliaSource
      ? {
          category: 'alia_madrasa' as TutorCategoryType,
          madrasaBoard: aliaSource.boardName || '',
          highestSanadOrDegree: aliaSource.highestDegree || aliaSource.educationLevel || '',
          sanadPassingYear: aliaSource.examYear || '',
          sanadDivisionOrGpa: aliaSource.examResult || '',
          currentKhidmatOrInstitution: aliaSource.madrasaName || ''
        }
      : tutor.madrasaDetails;

    this.updateTutorProfile(tutorId, {
      ...(basicUpdates || {}),
      selectedCategories: nextSelected,
      tutorCategory: primaryCategory,
      categoryCvs: nextCategoryCvs,
      university: summaryUniversity,
      institution: summaryUniversity,
      department: summaryDepartment,
      programDegree: genCv?.programDegree || aliaSource?.highestDegree || madrasaSource?.educationLevel || tutor.programDegree,
      currentYearSemester: genCv?.currentYearSemester || tutor.currentYearSemester,
      ssc: genCv?.ssc || aliaSource?.dakhilInfo || tutor.ssc,
      hsc: genCv?.hsc || aliaSource?.alimInfo || tutor.hsc,
      madrasaDetails: updatedMadrasaDetails,
      preferredSubjects: Array.from(mergedSubjects),
      preferredAreas: Array.from(mergedAreas),
      preferredMediums: Array.from(mergedMediums),
      preferredClasses: Array.from(mergedClasses),
      teachingExperienceYears: maxExp || tutor.teachingExperienceYears || 0,
      expectedSalary: repSalary || tutor.expectedSalary || 0,
      homeTuition: anyHome || tutor.homeTuition,
      onlineTeaching: anyOnline || tutor.onlineTeaching
    });

    this.logActivity('TUTOR_CATEGORY_CV_SAVED', `Saved ${category} CV for tutor ${tutor.fullName || tutorId}`);
    return this.getTutorById(tutorId);
  }

  // Dedicated Tutor Profile Photo management with Cloud Storage
  public async updateTutorPhoto(tutorId: string, photoDataUrlOrUrl: string): Promise<string> {
    let finalUrl = photoDataUrlOrUrl;
    if (photoDataUrlOrUrl && photoDataUrlOrUrl.startsWith('data:')) {
      finalUrl = await uploadTutorPhoto(tutorId, photoDataUrlOrUrl);
    }
    this.updateTutorProfile(tutorId, { photo: finalUrl });
    return finalUrl;
  }

  public removeTutorPhoto(tutorId: string) {
    this.updateTutorProfile(tutorId, { photo: '' });
  }

  // Dedicated Guardian Profile Photo management with Cloud Storage
  public async updateGuardianPhoto(userId: string, photoDataUrlOrUrl: string): Promise<string> {
    let finalUrl = photoDataUrlOrUrl;
    if (photoDataUrlOrUrl && photoDataUrlOrUrl.startsWith('data:')) {
      finalUrl = await uploadProfilePhoto('guardian_photos', userId, photoDataUrlOrUrl);
    }
    this.updateUser(userId, { avatar: finalUrl });
    return finalUrl;
  }

  public removeGuardianPhoto(userId: string) {
    this.updateUser(userId, { avatar: '' });
  }

  public submitTutorForVerification(tutorId: string) {
    const tutor = this.getTutorById(tutorId);
    if (!tutor) return;
    const overall = calculateOverallTutorProfileCompletion(tutor);
    const catsLabel = overall.selectedCategories.length > 0
      ? overall.selectedCategories.join(', ')
      : (tutor.tutorCategory || 'general');

    this.updateTutorProfile(tutorId, {
      verificationStatus: 'pending',
      verificationSubmittedDate: new Date().toISOString(),
      completionPercentage: overall.percent
    });

    this.addNotification({
      userId: 'user_admin_01',
      title: 'নতুন টিউটর সিভি আবেদন (New Tutor CV)',
      message: `${tutor.fullName || tutor.phone || 'নতুন টিউটর'} (${catsLabel}) তার সিভি অনুমোদনের জন্য পাঠিয়েছেন। সামগ্রিক সম্পন্ন: ${overall.percent}%`,
      type: 'verification'
    });

    this.logActivity('TUTOR_CV_SUBMITTED', `Tutor ${tutor.fullName} submitted CV (${catsLabel}) for verification (${overall.percent}% complete)`);
    this.syncWithServer().catch(() => {});
  }

  public setTutorVerificationStatus(
    tutorId: string, 
    status: 'verified' | 'rejected' | 'suspended' | 'pending' | 'draft', 
    rejectionReason?: string
  ) {
    const tutor = this.getTutorById(tutorId);
    if (!tutor) return;

    this.state.tutors = this.state.tutors.map(t => {
      if (t.id === tutorId) {
        return {
          ...t,
          verificationStatus: status,
          rejectionReason: rejectionReason || undefined
        };
      }
      return t;
    });

    let notifTitle = 'Profile Verification Update';
    let notifMsg = `Your tutor profile status is now: ${status.toUpperCase()}.`;
    if (status === 'verified') {
      notifTitle = 'Congratulations! Profile Verified ✓';
      notifMsg = 'Your TutorHat profile has been verified! You now have the verified badge and can receive direct tuition requests.';
    } else if (status === 'rejected') {
      notifTitle = 'Profile Needs Revision';
      notifMsg = `Verification could not be approved. Reason: ${rejectionReason || 'Please update educational documents.'}`;
    }

    this.addNotification({
      userId: tutor.userId,
      title: notifTitle,
      message: notifMsg,
      type: 'verification'
    });

    this.logActivity('TUTOR_VERIFICATION_STATUS', `Tutor ${tutor.fullName} status updated to ${status}`);
    this.saveState();

    const updatedTutor = this.getTutorById(tutorId);
    if (updatedTutor) {
      this.saveDocToFirestore('tutors', tutorId, updatedTutor);
      if (status !== 'verified') {
        this.deleteDocFromFirestore('public_tutors', tutorId);
      }
      fetch('/api/tutors', {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(updatedTutor)
      }).catch(() => {});
    }
  }

  // Feature 1: Tutor KYC Document Submission & Review
  public submitTutorKycDocuments(
    tutorId: string,
    docs: {
      nidNumber?: string;
      nidFrontPhoto?: string;
      nidBackPhoto?: string;
      studentIdCardPhoto?: string;
      certificatePhoto?: string;
    }
  ) {
    const tutor = this.getTutorById(tutorId);
    if (!tutor) return;

    this.state.tutors = this.state.tutors.map(t => {
      if (t.id === tutorId) {
        return {
          ...t,
          ...docs,
          verificationStatus: 'pending' as const,
          verificationSubmittedDate: new Date().toISOString().split('T')[0],
          rejectionReason: undefined
        };
      }
      return t;
    });

    this.addNotification({
      userId: 'user_admin_01',
      title: 'নতুন টিউটর KYC ভেরিফিকেশন আবেদন',
      message: `${tutor.fullName} তাদের NID, আইডি কার্ড ও শিক্ষাগত সনদপত্র ভেরিফিকেশনের জন্য সাবমিট করেছেন।`,
      type: 'verification'
    });

    this.logActivity('TUTOR_KYC_SUBMITTED', `Tutor ${tutor.fullName} submitted KYC documents for admin review.`);
    this.saveState();

    const updatedTutor = this.getTutorById(tutorId);
    if (updatedTutor) {
      this.saveDocToFirestore('tutors', tutorId, updatedTutor);
      fetch('/api/tutors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedTutor)
      }).catch(() => {});
    }
  }

  public reviewTutorKycVerification(
    tutorId: string,
    params: {
      status: 'verified' | 'rejected' | 'suspended';
      isNidVerified?: boolean;
      isStudentIdVerified?: boolean;
      isAcademicVerified?: boolean;
      badgeLevel?: 'standard' | 'verified_pro' | 'golden_star' | 'none';
      rejectionReason?: string;
      verificationNotes?: string;
      performedBy?: string;
    }
  ) {
    const tutor = this.getTutorById(tutorId);
    if (!tutor) return;

    const isVerified = params.status === 'verified';
    let checksPassed = 0;
    if (params.isNidVerified) checksPassed++;
    if (params.isStudentIdVerified) checksPassed++;
    if (params.isAcademicVerified) checksPassed++;
    const trustScore = isVerified ? (checksPassed === 3 ? 100 : checksPassed === 2 ? 85 : 70) : 40;

    this.state.tutors = this.state.tutors.map(t => {
      if (t.id === tutorId) {
        return {
          ...t,
          verificationStatus: params.status,
          rejectionReason: params.rejectionReason,
          isNidVerified: isVerified ? !!params.isNidVerified : false,
          isStudentIdVerified: isVerified ? !!params.isStudentIdVerified : false,
          isAcademicVerified: isVerified ? !!params.isAcademicVerified : false,
          verifiedDate: isVerified ? new Date().toISOString().split('T')[0] : t.verifiedDate,
          badgeLevel: isVerified ? (params.badgeLevel || 'verified_pro') : 'none',
          trustScore: trustScore,
          verificationNotes: params.verificationNotes
        };
      }
      return t;
    });

    this.addNotification({
      userId: tutor.userId,
      title: isVerified ? '🎉 অভিনন্দন! আপনার KYC ভেরিফিকেশন সফল হয়েছে' : '⚠️ KYC ভেরিফিকেশন পুনর্বিবেচনা প্রয়োজন',
      message: isVerified
        ? `আপনার জাতীয় পরিচয়পত্র, স্টুডেন্ট আইডি ও সনদপত্র যাচাই সম্পন্ন হয়েছে। ট্রাস্ট স্কোর: ${trustScore}%`
        : `রিজেকশনের কারণ: ${params.rejectionReason || 'সঠিক ডকুমেন্ট আপলোড করুন'}`,
      type: 'verification'
    });

    this.logActivity('TUTOR_KYC_REVIEWED', `Tutor ${tutor.fullName} KYC set to ${params.status} (Score: ${trustScore}%) by ${params.performedBy || 'Admin'}`);
    this.saveState();

    const updatedTutor = this.getTutorById(tutorId);
    if (updatedTutor) {
      this.saveDocToFirestore('tutors', tutorId, updatedTutor);
      if (!isVerified) {
        this.deleteDocFromFirestore('public_tutors', tutorId);
      }
      fetch('/api/tutors', {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(updatedTutor)
      }).catch(() => {});
    }
  }

  // Tuition Requests (Guardians)
  public createTuitionRequest(request: Omit<TuitionRequest, 'id' | 'createdAt' | 'status'>): TuitionRequest {
    const id = `req_${Date.now()}`;
    const newReq: TuitionRequest = {
      ...request,
      guardianFirebaseUid: request.guardianFirebaseUid || this.resolveFirebaseUid(request.guardianId) || auth.currentUser?.uid,
      id,
      status: 'pending',
      createdAt: new Date().toISOString()
    };
    this.state.requests = [newReq, ...this.state.requests];

    this.addNotification({
      userId: 'user_admin_01',
      title: 'New Tuition Requirement Received',
      message: `${newReq.guardianName} requested a tutor for ${newReq.studentClass} in ${newReq.area}. Budget: ৳${newReq.monthlyBudget}`,
      type: 'job'
    });

    this.logActivity('TUITION_REQUEST_SUBMITTED', `New requirement ${id} submitted by ${newReq.guardianName}`);
    this.saveState();

    // 1. Central Real-Time Cloud Firestore Sync (Instantly delivers to Admin Dashboard on all devices)
    this.saveDocToFirestore('requests', newReq.id, newReq);

    // 2. Dual-sync with Express server
    fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newReq)
    }).catch(() => {});

    return newReq;
  }

  public convertRequestToJob(requestId: string, jobOverrides?: Partial<TuitionJob>): TuitionJob {
    const req = this.state.requests.find(r => r.id === requestId);
    if (!req) throw new Error('Request not found');

    const jobId = `JOB-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const newJob: TuitionJob = {
      id: jobId,
      title: `${req.studentClass} (${req.medium}) Tutor Needed in ${req.area}`,
      category: req.medium.includes('English Medium') ? 'English Medium' : req.medium.includes('Quran') ? 'Arabic & Quran' : 'Bangla Medium',
      classLevel: req.studentClass,
      medium: req.medium,
      subjects: Array.isArray(req.subjects) && req.subjects.length > 0 ? req.subjects : ['সব বিষয়'],
      district: req.location || 'Dhaka',
      area: req.area,
      daysPerWeek: req.daysPerWeek,
      preferredTime: req.preferredTime,
      teachingType: req.teachingType === 'both' ? 'home' : req.teachingType,
      salary: req.monthlyBudget,
      tutorGenderPreference: req.tutorGenderPreference,
      studentGender: req.studentGender,
      description: req.additionalRequirements || `Looking for an experienced and caring tutor for ${req.studentClass}. Weekly ${req.daysPerWeek} days.`,
      postedDate: new Date().toISOString().split('T')[0],
      deadline: new Date(Date.now() + 20 * 86400000).toISOString().split('T')[0],
      status: 'published',
      guardianRequestId: req.id,
      guardianId: req.guardianId,
      guardianFirebaseUid: req.guardianFirebaseUid || this.resolveFirebaseUid(req.guardianId),
      guardianName: req.guardianName,
      totalApplications: 0,
      ...jobOverrides
    };

    this.state.jobs = [newJob, ...this.state.jobs];
    this.state.requests = this.state.requests.map(r => r.id === requestId ? { ...r, status: 'converted_to_job' } : r);

    this.addNotification({
      userId: req.guardianId,
      title: 'Tuition Requirement Published to Job Board',
      message: `Your request has been approved and published as ${newJob.id}! Tutors are now applying.`,
      type: 'job'
    });

    this.notifyMatchingTutorsForJob(newJob);

    this.logActivity('REQUEST_CONVERTED_TO_JOB', `Converted request ${requestId} to job ${jobId}`);
    this.saveState();

    // 1. Central Firestore Sync for Job and updated Request
    this.saveDocToFirestore('jobs', newJob.id, newJob);
    this.saveDocToFirestore('requests', requestId, { ...req, status: 'converted_to_job' });

    // 2. Dual-sync with Express server
    fetch(`/api/requests/${requestId}`, {
      method: 'PUT',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({ status: 'converted_to_job', createdJob: newJob })
    }).catch(() => {});

    return newJob;
  }

  public updateTuitionRequest(requestId: string, updates: Partial<TuitionRequest>, performedBy: string = 'Admin') {
    let updatedReq: TuitionRequest | undefined;
    this.state.requests = this.state.requests.map(r => {
      if (r.id === requestId) {
        updatedReq = { ...r, ...updates };
        return updatedReq;
      }
      return r;
    });
    this.logActivity('REQUEST_UPDATED', `Updated tuition requirement ${requestId}`, performedBy);
    this.saveState();

    if (updatedReq) {
      this.saveDocToFirestore('requests', requestId, updatedReq);
    }

    fetch(`/api/requests/${requestId}`, {
      method: 'PUT',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(updates)
    }).catch(() => {});
  }

  public deleteTuitionRequest(requestId: string, performedBy: string = 'Admin') {
    const linkedJobs = this.state.jobs.filter(j => j.guardianRequestId === requestId);
    this.state.requests = this.state.requests.filter(r => r.id !== requestId);
    this.logActivity('REQUEST_DELETED', `Deleted tuition requirement ${requestId} (and ${linkedJobs.length} linked live jobs)`, performedBy);
    this.saveState();

    this.deleteDocFromFirestore('requests', requestId);

    fetch(`/api/requests/${requestId}`, {
      method: 'DELETE',
      headers: this.getAuthHeaders()
    }).catch(() => {});

    // Cascade-delete any live job circulars created from this guardian request
    linkedJobs.forEach(job => {
      this.deleteJob(job.id, performedBy, true);
    });
  }

  // Automatic Notification to matching tutors based on their preferred areas and location (Requirement 3)
  public notifyMatchingTutorsForJob(job: TuitionJob): number {
    if (!job || job.status !== 'published') return 0;

    const jobArea = (job.area || '').toLowerCase().trim();
    const jobDistrict = (job.district || '').toLowerCase().trim();

    const matchingTutors = this.state.tutors.filter(t => {
      // 1. Preferred tutoring areas array
      const areaMatches = Array.isArray(t.preferredAreas) && t.preferredAreas.some(area => {
        const a = (area || '').toLowerCase().trim();
        return a && (a === jobArea || jobArea.includes(a) || a.includes(jobArea));
      });
      // 2. Primary area of tutor
      const ownAreaMatches = t.area && jobArea && (
        t.area.toLowerCase().trim() === jobArea ||
        jobArea.includes(t.area.toLowerCase().trim()) ||
        t.area.toLowerCase().trim().includes(jobArea)
      );
      // 3. District match
      const districtMatches = t.district && jobDistrict && (
        t.district.toLowerCase().trim() === jobDistrict ||
        jobDistrict.includes(t.district.toLowerCase().trim()) ||
        t.district.toLowerCase().trim().includes(jobDistrict)
      );
      // 4. Current address mention
      const addressMatches = t.currentAddress && jobArea && t.currentAddress.toLowerCase().includes(jobArea);

      return areaMatches || ownAreaMatches || districtMatches || addressMatches;
    });

    let notifiedCount = 0;
    matchingTutors.forEach(tutor => {
      const alreadyNotified = this.state.notifications.some(
        n => n.userId === tutor.userId && (n.message.includes(job.id) || n.title.includes(job.id))
      );
      if (!alreadyNotified) {
        this.addNotification({
          userId: tutor.userId,
          title: `🔔 নতুন টিউশন সার্কুলার: ${job.area || job.district}`,
          message: `আপনার পছন্দের এলাকা "${job.area}, ${job.district}"-এ নতুন টিউশন সার্কুলার [${job.id}] প্রকাশিত হয়েছে: ${job.title} (শ্রেণী: ${job.classLevel || 'সকল শ্রেণী'}, সম্মানী: ৳${job.salary.toLocaleString()}/মাস)। লোকেশন ও ডিরেকশন দেখে এখনই আবেদন করুন!`,
          type: 'job',
          actionUrl: 'job-detail'
        });
        notifiedCount++;
      }
    });

    if (notifiedCount > 0) {
      this.logActivity('JOB_AUTO_NOTIFIED', `Auto-notified ${notifiedCount} tutors for job ${job.id} in ${job.area}, ${job.district}`);
    }

    return notifiedCount;
  }

  // Jobs Management (Admin Section 33)
  public createJob(jobData: Omit<TuitionJob, 'id' | 'totalApplications'>): TuitionJob {
    const id = `JOB-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const newJob: TuitionJob = {
      ...jobData,
      guardianFirebaseUid: jobData.guardianFirebaseUid || this.resolveFirebaseUid(jobData.guardianId),
      id,
      totalApplications: 0
    };
    this.state.jobs = [newJob, ...this.state.jobs];
    this.logActivity('JOB_CREATED', `Created tuition job ${id}`);
    
    if (newJob.status === 'published') {
      this.notifyMatchingTutorsForJob(newJob);
    }

    this.saveState();
    this.saveDocToFirestore('jobs', newJob.id, newJob);
    fetch('/api/jobs', {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(newJob)
    }).catch(() => {});
    return newJob;
  }

  public editJob(jobId: string, updates: Partial<TuitionJob>) {
    this.state.jobs = this.state.jobs.map(j => j.id === jobId ? { ...j, ...updates } : j);
    this.logActivity('JOB_EDITED', `Updated tuition job ${jobId}`);

    const updatedJob = this.state.jobs.find(j => j.id === jobId);
    if (updatedJob && updatedJob.status === 'published') {
      this.notifyMatchingTutorsForJob(updatedJob);
    }

    this.saveState();
    if (updatedJob) {
      this.saveDocToFirestore('jobs', jobId, updatedJob);
      fetch(`/api/jobs/${jobId}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify(updates)
      }).catch(() => {});
    }
  }

  public updateJobStatus(jobId: string, status: TuitionJobStatus) {
    this.state.jobs = this.state.jobs.map(j => j.id === jobId ? { ...j, status } : j);
    this.logActivity('JOB_STATUS_UPDATED', `Set job ${jobId} status to ${status}`);

    const updatedJob = this.state.jobs.find(j => j.id === jobId);
    if (status === 'published' && updatedJob) {
      this.notifyMatchingTutorsForJob(updatedJob);
    }

    this.saveState();
    if (updatedJob) {
      this.saveDocToFirestore('jobs', jobId, updatedJob);
      fetch(`/api/jobs/${jobId}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({ status })
      }).catch(() => {});
    }
  }

  public deleteJob(jobId: string, performedBy: string = 'Admin', skipRequestUpdate: boolean = false) {
    const targetJob = this.state.jobs.find(j => j.id === jobId);
    const linkedApps = this.state.applications.filter(a => a.jobId === jobId);
    const linkedDemos = this.state.demos.filter(d => d.jobId === jobId);
    const linkedConfs = this.state.confirmations.filter(c => c.jobId === jobId);
    const linkedConvs = this.state.conversations.filter(c => c.jobId === jobId);

    this.state.jobs = this.state.jobs.filter(j => j.id !== jobId);
    this.state.applications = this.state.applications.filter(a => a.jobId !== jobId);
    this.state.demos = this.state.demos.filter(d => d.jobId !== jobId);
    this.state.confirmations = this.state.confirmations.filter(c => c.jobId !== jobId);
    linkedConvs.forEach(c => this.deleteConversation(c.id));

    const hdrs = this.getAuthHeaders();

    // If this job was created from a guardian request and the request wasn't itself deleted, mark it rejected/unlisted
    if (!skipRequestUpdate && targetJob?.guardianRequestId) {
      const linkedReq = this.state.requests.find(r => r.id === targetJob.guardianRequestId);
      if (linkedReq && linkedReq.status === 'converted_to_job') {
        const updatedReq: TuitionRequest = { ...linkedReq, status: 'rejected' };
        this.state.requests = this.state.requests.map(r => r.id === linkedReq.id ? updatedReq : r);
        this.saveDocToFirestore('requests', linkedReq.id, updatedReq);
        fetch(`/api/requests/${linkedReq.id}`, {
          method: 'PUT',
          headers: hdrs,
          body: JSON.stringify({ status: 'rejected' })
        }).catch(() => {});
      }
    }

    this.logActivity('JOB_DELETED', `Deleted tuition job ${jobId} (and ${linkedApps.length} linked applications)`, performedBy);
    this.saveState();

    this.deleteDocFromFirestore('jobs', jobId);
    fetch(`/api/jobs/${jobId}`, { method: 'DELETE', headers: hdrs }).catch(() => {});

    linkedApps.forEach(a => {
      this.deleteDocFromFirestore('applications', a.id);
      fetch(`/api/applications/${a.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedDemos.forEach(d => {
      this.deleteDocFromFirestore('demos', d.id);
      fetch(`/api/demos/${d.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
    linkedConfs.forEach(c => {
      this.deleteDocFromFirestore('confirmations', c.id);
      fetch(`/api/confirmations/${c.id}`, { method: 'DELETE', headers: hdrs }).catch(() => {});
    });
  }

  public assignTutorToJob(jobId: string, tutorId: string, tutorName: string) {
    this.state.jobs = this.state.jobs.map(j => {
      if (j.id === jobId) {
        return {
          ...j,
          status: 'filled',
          assignedTutorId: tutorId,
          assignedTutorName: tutorName,
          assignedDate: new Date().toISOString().split('T')[0]
        };
      }
      return j;
    });

    const tutor = this.getTutorById(tutorId);
    if (tutor) {
      this.addNotification({
        userId: tutor.userId,
        title: 'Appointed for Tuition Job!',
        message: `Congratulations! You have been officially assigned as tutor for ${jobId}.`,
        type: 'confirmation'
      });
    }

    this.logActivity('JOB_TUTOR_ASSIGNED', `Assigned ${tutorName} to job ${jobId}`);
    this.saveState();

    const updatedJob = this.state.jobs.find(j => j.id === jobId);
    if (updatedJob) {
      this.saveDocToFirestore('jobs', jobId, updatedJob);
      fetch(`/api/jobs/${jobId}`, {
        method: 'PUT',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          status: 'filled',
          assignedTutorId: tutorId,
          assignedTutorName: tutorName,
          assignedDate: updatedJob.assignedDate
        })
      }).catch(() => {});
    }
  }

  // Applications
  public applyToJob(params: {
    jobId: string;
    tutorId: string;
    expectedSalary: number;
    coverNote: string;
  }): JobApplication {
    const existing = this.state.applications.find(a => a.jobId === params.jobId && a.tutorId === params.tutorId);
    if (existing) {
      throw new Error('You have already applied for this tuition job.');
    }

    const tutor = this.getTutorById(params.tutorId);
    if (!tutor) throw new Error('Tutor profile not found.');

    const job = this.state.jobs.find(j => j.id === params.jobId);
    if (!job) throw new Error('Job not found.');

    const tutorUid = tutor.firebaseUid || this.resolveFirebaseUid(tutor.userId) || auth.currentUser?.uid;
    const guardianUid = job.guardianFirebaseUid || this.resolveFirebaseUid(job.guardianId);
    const participantUids = [tutorUid, guardianUid].filter((v): v is string => Boolean(v));

    const appId = `app_${Date.now()}`;
    const newApp: JobApplication = {
      id: appId,
      jobId: params.jobId,
      tutorId: params.tutorId,
      tutorFirebaseUid: tutorUid,
      guardianFirebaseUid: guardianUid,
      participantUids,
      tutorName: tutor.fullName,
      tutorPhoto: tutor.photo,
      tutorUniversity: tutor.university,
      tutorDepartment: tutor.department,
      tutorPhone: tutor.phone,
      expectedSalary: params.expectedSalary,
      coverNote: params.coverNote,
      appliedDate: new Date().toISOString().split('T')[0],
      status: 'applied'
    };

    this.state.applications = [newApp, ...this.state.applications];
    this.state.jobs = this.state.jobs.map(j => j.id === params.jobId ? { ...j, totalApplications: j.totalApplications + 1 } : j);

    if (job.guardianId) {
      this.addNotification({
        userId: job.guardianId,
        title: 'New Tutor Applied',
        message: `${tutor.fullName} (${tutor.university}) applied for tuition ${job.id}.`,
        type: 'application'
      });
    }

    this.addNotification({
      userId: 'user_admin_01',
      title: 'New Job Application',
      message: `${tutor.fullName} applied for ${job.id}.`,
      type: 'application'
    });

    this.logActivity('APPLICATION_SUBMITTED', `${tutor.fullName} applied for job ${job.id}`);
    this.saveState();

    // 1. Central Firestore Real-Time Sync
    this.saveDocToFirestore('applications', newApp.id, newApp);
    const targetJob = this.state.jobs.find(j => j.id === params.jobId);
    if (targetJob) {
      this.saveDocToFirestore('jobs', targetJob.id, targetJob);
    }

    // 2. Dual-sync with Express server
    fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newApp)
    }).catch(() => {});

    return newApp;
  }

  public updateApplicationStatus(appId: string, status: JobApplication['status'], adminNote?: string, guardianNote?: string) {
    let targetApp: JobApplication | undefined;
    this.state.applications = this.state.applications.map(a => {
      if (a.id === appId) {
        targetApp = { ...a, status, adminNote: adminNote ?? a.adminNote, guardianNote: guardianNote ?? a.guardianNote };
        return targetApp;
      }
      return a;
    });

    if (targetApp) {
      const tutor = this.getTutorById(targetApp.tutorId);
      if (tutor) {
        this.addNotification({
          userId: tutor.userId,
          title: `Application Update: ${status.replace('_', ' ').toUpperCase()}`,
          message: `Your application for ${targetApp.jobId} has been updated to: ${status.replace('_', ' ')}.`,
          type: 'application'
        });
      }

      // Central Firestore Real-Time Sync
      this.saveDocToFirestore('applications', appId, targetApp);
    }

    this.saveState();

    fetch(`/api/applications/${appId}`, {
      method: 'PUT',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({ status, adminNote, guardianNote })
    }).catch(() => {});
  }

  public editApplication(appId: string, updates: Partial<JobApplication>, performedBy: string = 'Admin') {
    let updatedApp: JobApplication | undefined;
    this.state.applications = this.state.applications.map(a => {
      if (a.id === appId) {
        updatedApp = { ...a, ...updates };
        return updatedApp;
      }
      return a;
    });
    this.logActivity('APPLICATION_EDITED', `Updated application ${appId}`, performedBy);
    this.saveState();

    if (updatedApp) {
      this.saveDocToFirestore('applications', appId, updatedApp);
    }

    fetch(`/api/applications/${appId}`, {
      method: 'PUT',
      headers: this.getAuthHeaders(),
      body: JSON.stringify(updates)
    }).catch(() => {});
  }

  public deleteApplication(appId: string, performedBy: string = 'Admin') {
    const app = this.state.applications.find(a => a.id === appId);
    if (app) {
      this.state.applications = this.state.applications.filter(a => a.id !== appId);
      this.state.jobs = this.state.jobs.map(j => {
        if (j.id === app.jobId && j.totalApplications > 0) {
          return { ...j, totalApplications: j.totalApplications - 1 };
        }
        return j;
      });
      this.logActivity('APPLICATION_DELETED', `Deleted application ${appId} for job ${app.jobId}`, performedBy);
      this.saveState();

      // Central Firestore Real-Time Sync
      this.deleteDocFromFirestore('applications', appId);
      const affectedJob = this.state.jobs.find(j => j.id === app.jobId);
      if (affectedJob) {
        this.saveDocToFirestore('jobs', affectedJob.id, affectedJob);
      }

      fetch(`/api/applications/${appId}`, {
        method: 'DELETE',
        headers: this.getAuthHeaders()
      }).catch(() => {});
    }
  }

  public async cleanTestApplications(): Promise<number> {
    const identified = this.identifyTestData();
    for (const app of identified.testApplications) {
      await this.deleteDocFromFirestore('applications', app.id);
    }
    this.state.applications = identified.realApplications;
    this.saveState();
    this.notify();
    return identified.testApplications.length;
  }

  public clearAllRequestsAndApplications(performedBy: string = 'Admin') {
    // Safety check: protect real applications and requests
    const identified = this.identifyTestData();
    this.state.requests = identified.realRequests;
    this.state.jobs = identified.realJobs;
    this.state.applications = identified.realApplications;
    this.logActivity('DATA_RESET', `Purged demo items while preserving all real guardians, circulars and tutor applications`, performedBy);
    this.saveState();
    this.notify();
  }

  // Shortlisting
  public toggleShortlist(guardianId: string, tutorId: string) {
    const exists = this.state.shortlists.some(s => s.guardianId === guardianId && s.tutorId === tutorId);
    if (exists) {
      this.state.shortlists = this.state.shortlists.filter(s => !(s.guardianId === guardianId && s.tutorId === tutorId));
    } else {
      this.state.shortlists = [...this.state.shortlists, { guardianId, tutorId }];
      const tutor = this.getTutorById(tutorId);
      if (tutor) {
        this.addNotification({
          userId: tutor.userId,
          title: 'You Were Shortlisted!',
          message: 'A guardian has added your profile to their shortlist for tuition consideration.',
          type: 'application'
        });
      }
    }
    this.saveState();
  }

  public isShortlisted(guardianId: string, tutorId: string): boolean {
    return this.state.shortlists.some(s => s.guardianId === guardianId && s.tutorId === tutorId);
  }

  // Demo Classes (Feature 4: Free Demo Class Booking & Scheduling System)
  public scheduleDemoClass(demoData: Omit<DemoClass, 'id'>): DemoClass {
    const id = `demo_${Date.now()}`;
    const tutorObj = this.getTutorById(demoData.tutorId);
    const guardianUid = this.resolveFirebaseUid(demoData.guardianId);
    const tutorUid = tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || demoData.tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newDemo: DemoClass = { 
      ...demoData, 
      id,
      ...(guardianUid ? { guardianFirebaseUid: guardianUid } : {}),
      ...(tutorUid ? { tutorFirebaseUid: tutorUid } : {}),
      ...(participantUids.length > 0 ? { participantUids } : {}),
      meetingLink: demoData.meetingLink || (demoData.mode === 'online' ? `https://meet.google.com/tuh-${Math.random().toString(36).substring(2, 6)}-${Math.random().toString(36).substring(2, 5)}` : undefined),
      createdAt: demoData.createdAt || new Date().toISOString().split('T')[0]
    };
    this.state.demos = [newDemo, ...this.state.demos];

    const tutor = this.getTutorById(demoData.tutorId);
    if (tutor) {
      this.addNotification({
        userId: tutor.userId,
        title: 'নতুন ফ্রি ডেমো ক্লাস বুকিং! (New Demo Request)',
        message: `${demoData.guardianName} আপনার সাথে ${demoData.date} তারিখে ${demoData.time}-এ একটি ডেমো ক্লাস বুক করেছেন। বিষয়: ${demoData.subject || 'সাধারণ পাঠদান'}।`,
        type: 'demo'
      });
    }

    this.addNotification({
      userId: demoData.guardianId,
      title: 'ফ্রি ডেমো ক্লাস নিশ্চিতকরণ',
      message: `শিক্ষক ${demoData.tutorName}-এর সাথে আপনার ডেমো ক্লাস নির্ধারিত হয়েছে। তারিখ: ${demoData.date}, সময়: ${demoData.time}।`,
      type: 'demo'
    });

    this.logActivity('DEMO_SCHEDULED', `Scheduled demo for tutor ${demoData.tutorName} on ${demoData.date}`);
    this.saveState();
    this.saveDocToFirestore('demos', newDemo.id, newDemo);
    return newDemo;
  }

  public bookFreeDemo(data: {
    tutorId: string;
    tutorName: string;
    tutorPhone?: string;
    tutorPhoto?: string;
    tutorUniversity?: string;
    guardianId: string;
    guardianName: string;
    guardianPhone: string;
    studentName: string;
    studentGrade: string;
    subject: string;
    date: string;
    time: string;
    mode: 'home' | 'online';
    location?: string;
    notes?: string;
    jobId?: string;
    jobTitle?: string;
  }): DemoClass {
    const tutor = this.getTutorById(data.tutorId);
    const tutorPhoto = data.tutorPhoto || tutor?.photo;
    const tutorUniversity = data.tutorUniversity || tutor?.university;
    const tutorPhone = data.tutorPhone || tutor?.phone || '01711223344';

    return this.scheduleDemoClass({
      tutorId: data.tutorId,
      tutorName: data.tutorName,
      tutorPhone,
      tutorPhoto,
      tutorUniversity,
      guardianId: data.guardianId,
      guardianName: data.guardianName,
      guardianPhone: data.guardianPhone,
      jobId: data.jobId || `JOB-DEMO-${Date.now().toString().slice(-4)}`,
      jobTitle: data.jobTitle || `${data.studentGrade} - ${data.subject} ফ্রি ডেমো ক্লাস`,
      studentName: data.studentName,
      studentGrade: data.studentGrade,
      subject: data.subject,
      location: data.location || (data.mode === 'home' ? 'অভিভাবকের বাসা' : 'অনলাইন সেশন'),
      date: data.date,
      time: data.time,
      mode: data.mode,
      notes: data.notes || 'অভিভাবক কর্তৃক ফ্রি ট্রায়াল ডেমো ক্লাস বুকিং।',
      status: 'scheduled'
    });
  }

  public rescheduleDemo(demoId: string, newDate: string, newTime: string, reason?: string) {
    this.state.demos = this.state.demos.map(d => {
      if (d.id === demoId) {
        return {
          ...d,
          date: newDate,
          time: newTime,
          status: 'rescheduled',
          notes: reason ? `${d.notes || ''} [রি-শিডিউল কারণ: ${reason}]` : d.notes
        };
      }
      return d;
    });

    const targetDemo = this.state.demos.find(d => d.id === demoId);
    if (targetDemo) {
      const tutor = this.getTutorById(targetDemo.tutorId);
      if (tutor) {
        this.addNotification({
          userId: tutor.userId,
          title: 'ডেমো ক্লাসের সময় পরিবর্তন হয়েছে (Rescheduled)',
          message: `${targetDemo.guardianName}-এর ডেমো ক্লাসের নতুন সময়: ${newDate}, ${newTime}।`,
          type: 'demo'
        });
      }
      this.addNotification({
        userId: targetDemo.guardianId,
        title: 'ডেমো ক্লাসের সময় আপডেট হয়েছে',
        message: `শিক্ষক ${targetDemo.tutorName}-এর সাথে ডেমো ক্লাসের নতুন সময়: ${newDate}, ${newTime}।`,
        type: 'demo'
      });
    }

    this.logActivity('DEMO_RESCHEDULED', `Demo ${demoId} rescheduled to ${newDate} at ${newTime}`);
    this.saveState();
    if (targetDemo) {
      this.saveDocToFirestore('demos', demoId, targetDemo);
    }
  }

  public cancelDemo(demoId: string, reason?: string) {
    this.state.demos = this.state.demos.map(d => {
      if (d.id === demoId) {
        return {
          ...d,
          status: 'cancelled',
          notes: reason ? `${d.notes || ''} [বাতিলের কারণ: ${reason}]` : d.notes
        };
      }
      return d;
    });

    const targetDemo = this.state.demos.find(d => d.id === demoId);
    if (targetDemo) {
      const tutor = this.getTutorById(targetDemo.tutorId);
      if (tutor) {
        this.addNotification({
          userId: tutor.userId,
          title: 'ডেমো ক্লাস বাতিল হয়েছে',
          message: `${targetDemo.guardianName}-এর সাথে ডেমো ক্লাসটি বাতিল করা হয়েছে। কারণ: ${reason || 'অভিভাবকের অনুরোধ'}`,
          type: 'demo'
        });
      }
    }

    this.logActivity('DEMO_CANCELLED', `Demo ${demoId} was cancelled`);
    this.saveState();
    if (targetDemo) {
      this.saveDocToFirestore('demos', demoId, targetDemo);
    }
  }

  public deleteDemoClass(demoId: string, performedBy: string = 'Admin') {
    const demo = this.state.demos.find(d => d.id === demoId);
    this.state.demos = this.state.demos.filter(d => d.id !== demoId);
    this.logActivity('DEMO_DELETED', `Deleted demo class ${demoId} (${demo?.tutorName || ''})`, performedBy);
    this.saveState();

    this.deleteDocFromFirestore('demos', demoId);
    fetch(`/api/demos/${demoId}`, { method: 'DELETE', headers: this.getAuthHeaders() }).catch(() => {});
  }

  public updateDemoResult(
    demoId: string, 
    result: 'selected' | 'not_selected' | 'further_review', 
    guardianFeedback?: string, 
    tutorFeedback?: string
  ) {
    this.state.demos = this.state.demos.map(d => {
      if (d.id === demoId) {
        return {
          ...d,
          result,
          status: 'completed',
          guardianFeedback: guardianFeedback || d.guardianFeedback,
          tutorFeedback: tutorFeedback || d.tutorFeedback
        };
      }
      return d;
    });

    const targetDemo = this.state.demos.find(d => d.id === demoId);
    if (targetDemo) {
      const tutor = this.getTutorById(targetDemo.tutorId);
      if (tutor) {
        const msg = result === 'selected' 
          ? `অভিনন্দন! ডেমো ক্লাস সফল হয়েছে এবং অভিভাবক আপনাকে নির্বাচন করেছেন।`
          : `ডেমো ক্লাসের ফলাফল আপডেট হয়েছে: ${result}।`;
        this.addNotification({
          userId: tutor.userId,
          title: 'ডেমো ক্লাসের মূল্যায়ন ফলাফল',
          message: msg,
          type: 'demo'
        });
      }
    }

    this.logActivity('DEMO_RESULT_UPDATED', `Demo ${demoId} result updated to ${result}`);
    this.saveState();
    if (targetDemo) {
      this.saveDocToFirestore('demos', demoId, targetDemo);
    }
  }

  public hireTutorAfterDemo(
    demoId: string, 
    monthlyFee: number, 
    daysPerWeek: number, 
    startDate: string,
    location?: string,
    specialInstructions?: string
  ): TuitionConfirmation | null {
    const demo = this.state.demos.find(d => d.id === demoId);
    if (!demo) return null;

    // 1. Mark demo as completed and selected
    this.updateDemoResult(demoId, 'selected', 'অভিভাবক কর্তৃক ডেমো ক্লাসের পর সরাসরি টিউশন কনফার্ম করা হয়েছে।');

    // 2. Create official TuitionConfirmation
    const newConf = this.confirmTuition({
      tutorId: demo.tutorId,
      tutorName: demo.tutorName,
      guardianId: demo.guardianId,
      guardianName: demo.guardianName,
      studentName: demo.studentName || 'শিক্ষার্থী',
      jobId: demo.jobId,
      jobTitle: demo.jobTitle,
      startDate: startDate || new Date().toISOString().split('T')[0],
      monthlyFee: monthlyFee || 7000,
      daysPerWeek: daysPerWeek || 3,
      scheduleTime: demo.time || 'সন্ধ্যা ৬:০০ টা',
      location: location || demo.location || 'অভিভাবকের বাসা',
      teachingMode: demo.mode,
      specialInstructions: specialInstructions || 'ফ্রি ডেমো ক্লাসের সন্তোষজনক মূল্যায়নের ভিত্তিতে চূড়ান্ত টিউশন নিয়োগ।',
      status: 'confirmed'
    });

    return newConf;
  }

  // Tuition Confirmation
  public confirmTuition(confirmationData: Omit<TuitionConfirmation, 'id'>): TuitionConfirmation {
    const id = `conf_${Date.now()}`;
    const tutorObj = this.getTutorById(confirmationData.tutorId);
    const guardianUid = this.resolveFirebaseUid(confirmationData.guardianId);
    const tutorUid = tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || confirmationData.tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newConf: TuitionConfirmation = {
      ...confirmationData,
      id,
      ...(guardianUid ? { guardianFirebaseUid: guardianUid } : {}),
      ...(tutorUid ? { tutorFirebaseUid: tutorUid } : {}),
      ...(participantUids.length > 0 ? { participantUids } : {})
    };
    this.state.confirmations = [newConf, ...this.state.confirmations];

    const tutor = this.getTutorById(confirmationData.tutorId);
    if (tutor) {
      this.addNotification({
        userId: tutor.userId,
        title: 'Tuition Confirmed!',
        message: `Tuition with ${confirmationData.guardianName} for ${confirmationData.studentName} is confirmed! Start date: ${confirmationData.startDate}`,
        type: 'confirmation'
      });
    }

    this.logActivity('TUITION_CONFIRMED', `Confirmed tuition ${id} between tutor ${confirmationData.tutorName} and guardian ${confirmationData.guardianName}`);
    this.saveState();
    this.saveDocToFirestore('confirmations', newConf.id, newConf);
    return newConf;
  }

  // Feature 5: Tuition Agreement, Attendance Log, Salary Receipts & Verified Certificates
  public updateConfirmationStatus(confId: string, status: 'confirmed' | 'cancelled' | 'completed') {
    this.state.confirmations = this.state.confirmations.map(c => {
      if (c.id === confId) {
        return { ...c, status };
      }
      return c;
    });

    const target = this.state.confirmations.find(c => c.id === confId);
    if (target) {
      const tutor = this.getTutorById(target.tutorId);
      if (tutor) {
        this.addNotification({
          userId: tutor.userId,
          title: `টিউশন স্ট্যাটাস আপডেট: ${status.toUpperCase()}`,
          message: `${target.guardianName}-এর সাথে "${target.jobTitle}" টিউশনের স্ট্যাটাস পরিবর্তিত হয়েছে: ${status}।`,
          type: 'confirmation'
        });
      }
      this.addNotification({
        userId: target.guardianId,
        title: `টিউশন চুক্তি স্ট্যাটাস আপডেট`,
        message: `শিক্ষক ${target.tutorName}-এর সাথে টিউশন স্ট্যাটাস: ${status}।`,
        type: 'confirmation'
      });
    }

    this.logActivity('CONFIRMATION_STATUS_UPDATED', `Tuition ${confId} status updated to ${status}`);
    this.saveState();
    if (target) {
      this.saveDocToFirestore('confirmations', confId, target);
    }
  }

  public deleteTuitionConfirmation(confId: string, performedBy: string = 'Admin') {
    const conf = this.state.confirmations.find(c => c.id === confId);
    this.state.confirmations = this.state.confirmations.filter(c => c.id !== confId);
    this.logActivity('CONFIRMATION_DELETED', `Deleted tuition confirmation ${confId} (${conf?.jobTitle || ''})`, performedBy);
    this.saveState();

    this.deleteDocFromFirestore('confirmations', confId);
    fetch(`/api/confirmations/${confId}`, { method: 'DELETE', headers: this.getAuthHeaders() }).catch(() => {});
  }

  // Feature 5: Class Attendance & Study Log Tracker
  public logClassAttendance(record: Omit<AttendanceRecord, 'id'>): AttendanceRecord {
    const id = `att_${Date.now()}`;
    const tutorObj = this.getTutorById(record.tutorId);
    const guardianUid = this.resolveFirebaseUid(record.guardianId);
    const tutorUid = tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || record.tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newRecord: AttendanceRecord = {
      ...record,
      id,
      ...(participantUids.length > 0 ? { participantUids } : {}),
      durationMinutes: record.durationMinutes || 90,
      time: record.time || '০৫:৩০ PM',
      verifiedByGuardian: record.verifiedByGuardian || false
    };
    this.state.attendance = [newRecord, ...this.state.attendance];

    // Increment completed classes count in TuitionConfirmation if matching
    const updatedConfs: TuitionConfirmation[] = [];
    this.state.confirmations = this.state.confirmations.map(c => {
      if ((c.jobId && c.jobId === record.jobId) || (c.tutorId === record.tutorId && c.guardianId === record.guardianId)) {
        const updated = {
          ...c,
          completedClassesCount: (c.completedClassesCount || 0) + 1
        };
        updatedConfs.push(updated);
        return updated;
      }
      return c;
    });

    // Notify Guardian of class log
    this.addNotification({
      userId: record.guardianId,
      title: 'নতুন ক্লাস হাজিরা ও পড়া লগ করা হয়েছে',
      message: `শিক্ষক ${record.tutorName} আজকের ক্লাস সম্পন্ন করেছেন। শিক্ষার্থী: ${record.studentName}। বিষয়/পাঠ: ${record.topicsCovered || record.notes || 'সাধারণ পাঠদান'}। হাজিরা ভেরিফাই করুন।`,
      type: 'system'
    });

    this.logActivity('ATTENDANCE_LOGGED', `Tutor ${record.tutorName} logged attendance for ${record.studentName} on ${record.date}`);
    this.saveState();
    this.saveDocToFirestore('attendance', newRecord.id, newRecord);
    updatedConfs.forEach(c => this.saveDocToFirestore('confirmations', c.id, c));
    return newRecord;
  }

  public verifyAttendance(attendanceId: string, verified: boolean = true) {
    this.state.attendance = this.state.attendance.map(a => {
      if (a.id === attendanceId) {
        return {
          ...a,
          verifiedByGuardian: verified,
          verifiedDate: verified ? new Date().toISOString().split('T')[0] : undefined
        };
      }
      return a;
    });

    const target = this.state.attendance.find(a => a.id === attendanceId);
    if (target) {
      const tutor = this.getTutorById(target.tutorId);
      if (tutor && verified) {
        this.addNotification({
          userId: tutor.userId,
          title: 'ক্লাস হাজিরা সত্যায়িত হয়েছে ✓',
          message: `অভিভাবক ${target.date} তারিখের (${target.studentName}) ক্লাস উপস্থিতি ও পাঠ অনুমোদন করেছেন।`,
          type: 'system'
        });
      }
    }

    this.logActivity('ATTENDANCE_VERIFIED', `Attendance ${attendanceId} verified: ${verified}`);
    this.saveState();
    if (target) {
      this.saveDocToFirestore('attendance', attendanceId, target);
    }
  }

  public deleteAttendance(attendanceId: string) {
    this.state.attendance = this.state.attendance.filter(a => a.id !== attendanceId);
    this.logActivity('ATTENDANCE_DELETED', `Attendance ${attendanceId} removed`);
    this.saveState();
    this.deleteDocFromFirestore('attendance', attendanceId);
  }

  // Feature 5: Tuition Salary & Fee Payment Receipts
  public recordTuitionPayment(paymentData: {
    confId?: string;
    tutorId: string;
    tutorName: string;
    guardianId: string;
    guardianName: string;
    studentName?: string;
    jobId: string;
    amount: number;
    month: string;
    paymentMethod: 'bkash' | 'nagad' | 'rocket' | 'bank' | 'cash';
    transactionId?: string;
    notes?: string;
  }): PaymentRecord {
    const id = `PAY-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const receiptNumber = `TH-REC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const tutorObj = this.getTutorById(paymentData.tutorId);
    const guardianUid = this.resolveFirebaseUid(paymentData.guardianId);
    const tutorUid = tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || paymentData.tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newPayment: PaymentRecord = {
      id,
      tutorId: paymentData.tutorId,
      tutorName: paymentData.tutorName,
      guardianId: paymentData.guardianId,
      guardianName: paymentData.guardianName,
      ...(participantUids.length > 0 ? { participantUids } : {}),
      studentName: paymentData.studentName || 'শিক্ষার্থী',
      jobId: paymentData.jobId,
      amount: paymentData.amount,
      month: paymentData.month,
      paymentDate: new Date().toISOString().split('T')[0],
      status: 'paid',
      paymentMethod: paymentData.paymentMethod,
      transactionId: paymentData.transactionId || `TRX${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      receiptNumber,
      paidAt: new Date().toISOString(),
      acknowledgedByTutor: false,
      notes: paymentData.notes || `${paymentData.month} মাসের টিউশন ফি পরিশোধিত।`
    };

    // If there was an existing 'due' payment for the same tutor, guardian and month, update or replace it
    const existingDueIndex = this.state.payments.findIndex(
      p => p.tutorId === paymentData.tutorId && p.guardianId === paymentData.guardianId && p.month === paymentData.month && p.status === 'due'
    );

    let replacedDueId: string | null = null;
    if (existingDueIndex >= 0) {
      replacedDueId = this.state.payments[existingDueIndex].id;
      this.state.payments[existingDueIndex] = newPayment;
    } else {
      this.state.payments = [newPayment, ...this.state.payments];
    }

    const tutor = this.getTutorById(paymentData.tutorId);
    if (tutor) {
      this.addNotification({
        userId: tutor.userId,
        title: 'টিউশন ফি / বেতন জমা হয়েছে! ৳' + paymentData.amount.toLocaleString(),
        message: `${paymentData.guardianName} আপনার ${paymentData.month}-এর বেতন পরিশোধ করেছেন (${paymentData.paymentMethod.toUpperCase()} TrxID: ${newPayment.transactionId})। মানি রিসিট নং: ${receiptNumber}।`,
        type: 'payment'
      });
    }

    this.addNotification({
      userId: paymentData.guardianId,
      title: 'পেমেন্ট সফল ও ডিজিটাল মানি রিসিট প্রস্তুত',
      message: `শিক্ষক ${paymentData.tutorName}-কে ৳${paymentData.amount.toLocaleString()} সফলভাবে পরিশোধ হয়েছে। মানি রিসিট নং: ${receiptNumber}।`,
      type: 'payment'
    });

    this.logActivity('PAYMENT_RECORDED', `Payment of ৳${paymentData.amount} recorded by ${paymentData.guardianName} for tutor ${paymentData.tutorName} (Receipt: ${receiptNumber})`);
    this.saveState();
    if (replacedDueId && replacedDueId !== newPayment.id) {
      this.deleteDocFromFirestore('payments', replacedDueId);
    }
    this.saveDocToFirestore('payments', newPayment.id, newPayment);
    return newPayment;
  }

  public acknowledgePayment(paymentId: string) {
    this.state.payments = this.state.payments.map(p => {
      if (p.id === paymentId) {
        return { ...p, acknowledgedByTutor: true };
      }
      return p;
    });

    const target = this.state.payments.find(p => p.id === paymentId);
    if (target) {
      this.addNotification({
        userId: target.guardianId,
        title: 'শিক্ষক কর্তৃক বেতন প্রাপ্তি নিশ্চিতকরণ ✓',
        message: `শিক্ষক ${target.tutorName} ${target.month}-এর বেতন (৳${target.amount.toLocaleString()}) হস্তগত হওয়ার স্বীকৃতি দিয়েছেন।`,
        type: 'payment'
      });
    }

    this.logActivity('PAYMENT_ACKNOWLEDGED', `Payment ${paymentId} acknowledged by tutor`);
    this.saveState();
    if (target) {
      this.saveDocToFirestore('payments', paymentId, target);
    }
  }

  public requestSalaryInvoice(tutorId: string, guardianId: string, jobId: string, month: string, amount: number, notes?: string): PaymentRecord {
    const id = `PAY-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const tutor = this.getTutorById(tutorId);
    const guardian = this.getUserById(guardianId);
    const guardianUid = guardian?.firebaseUid || this.resolveFirebaseUid(guardianId);
    const tutorUid = tutor?.firebaseUid || this.resolveFirebaseUid(tutor?.userId || tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newBill: PaymentRecord = {
      id,
      tutorId,
      tutorName: tutor?.fullName || 'শিক্ষক',
      guardianId,
      guardianName: guardian?.name || 'অভিভাবক',
      ...(participantUids.length > 0 ? { participantUids } : {}),
      jobId,
      amount,
      month,
      paymentDate: new Date().toISOString().split('T')[0],
      status: 'due',
      notes: notes || `${month} মাসের নিয়মিত টিউশন ফি রিকুয়েস্ট।`
    };

    this.state.payments = [newBill, ...this.state.payments];

    this.addNotification({
      userId: guardianId,
      title: `টিউশন বেতনের বিল এসেছে: ${month}`,
      message: `শিক্ষক ${tutor?.fullName || 'টিউটর'} ${month} মাসের সম্মানী বাবদ ৳${amount.toLocaleString()} পরিশোধের অনুরোধ পাঠিয়েছেন। প্ল্যাটফর্মে বিকাশ/নগদে পরিশোধ করে রিসিট সংগ্রহ করুন।`,
      type: 'payment'
    });

    this.logActivity('INVOICE_REQUESTED', `Tutor ${tutor?.fullName} sent salary invoice of ৳${amount} for ${month} to guardian`);
    this.saveState();
    this.saveDocToFirestore('payments', newBill.id, newBill);
    return newBill;
  }

  // Legacy Attendance & Payment helpers (for backwards compatibility)
  public addAttendance(record: Omit<AttendanceRecord, 'id'>): AttendanceRecord {
    return this.logClassAttendance(record);
  }

  public addPayment(record: Omit<PaymentRecord, 'id'>): PaymentRecord {
    const id = `PAY-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const tutorObj = this.getTutorById(record.tutorId);
    const guardianUid = this.resolveFirebaseUid(record.guardianId);
    const tutorUid = tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || record.tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));
    const newRecord: PaymentRecord = {
      ...record,
      id,
      ...(participantUids.length > 0 ? { participantUids } : {})
    };
    this.state.payments = [newRecord, ...this.state.payments];
    this.saveState();
    this.saveDocToFirestore('payments', newRecord.id, newRecord);
    return newRecord;
  }

  public updatePaymentStatus(paymentId: string, status: PaymentRecord['status']) {
    let updated: PaymentRecord | undefined;
    this.state.payments = this.state.payments.map(p => {
      if (p.id === paymentId) {
        updated = { ...p, status };
        return updated;
      }
      return p;
    });
    this.saveState();
    if (updated) {
      this.saveDocToFirestore('payments', paymentId, updated);
    }
  }

  public deletePayment(paymentId: string, performedBy: string = 'Admin') {
    this.state.payments = this.state.payments.filter(p => p.id !== paymentId);
    this.logActivity('PAYMENT_DELETED', `Deleted payment record ${paymentId}`, performedBy);
    this.saveState();

    this.deleteDocFromFirestore('payments', paymentId);
    fetch(`/api/payments/${paymentId}`, { method: 'DELETE', headers: this.getAuthHeaders() }).catch(() => {});
  }

  // Feature 5: Experience Certificate Management
  public issueCertificate(cert: Omit<CertificateRecord, 'id' | 'verificationCode'>): CertificateRecord {
    const id = `CERT-TH-${Math.floor(1000 + Math.random() * 9000)}`;
    const verificationCode = `TH-VER-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const tutorObj = this.getTutorById(cert.tutorId);
    const tutorUid = cert.tutorFirebaseUid || tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || cert.tutorId);
    const newCert: CertificateRecord = {
      ...cert,
      id,
      verificationCode,
      ...(tutorUid ? { tutorFirebaseUid: tutorUid } : {}),
      gradeHonor: cert.gradeHonor || 'Outstanding Mentor',
      issuedBy: cert.issuedBy || 'TutorHat Academic Verification Board'
    };
    this.state.certificates = [newCert, ...this.state.certificates];

    const tutor = this.getTutorById(cert.tutorId);
    if (tutor) {
      this.addNotification({
        userId: tutor.userId,
        title: 'নতুন অফিসিয়াল সার্টিফিকেট প্রদান করা হয়েছে! 🎖️',
        message: `অভিনন্দন! আপনাকে "${cert.title}" প্রশংসাপত্র ও এক্সপেরিয়েন্স সার্টিফিকেট প্রদান করা হয়েছে। ভেরিফিকেশন আইডি: ${verificationCode}। ড্যাশবোর্ড থেকে সার্টিফিকেট ডাউনলোড/প্রিন্ট করুন।`,
        type: 'system'
      });
    }

    this.logActivity('CERTIFICATE_ISSUED', `Issued certificate "${cert.title}" to tutor ${cert.tutorName} (${verificationCode})`);
    this.saveState();
    this.saveDocToFirestore('certificates', newCert.id, newCert);
    return newCert;
  }

  public revokeCertificate(certId: string) {
    this.updateCertificateStatus(certId, 'revoked');
    this.logActivity('CERTIFICATE_REVOKED', `Certificate ${certId} was revoked`);
    this.saveState();
  }

  public updateCertificateStatus(certId: string, status: 'active' | 'revoked') {
    let updated: CertificateRecord | undefined;
    this.state.certificates = this.state.certificates.map(c => {
      if (c.id === certId) {
        updated = { ...c, status };
        return updated;
      }
      return c;
    });
    this.saveState();
    if (updated) {
      this.saveDocToFirestore('certificates', certId, updated);
    }
  }

  public deleteCertificate(certId: string, performedBy: string = 'Admin') {
    this.state.certificates = this.state.certificates.filter(c => c.id !== certId);
    this.logActivity('CERTIFICATE_DELETED', `Deleted certificate ${certId}`, performedBy);
    this.saveState();

    this.deleteDocFromFirestore('certificates', certId);
    fetch(`/api/certificates/${certId}`, { method: 'DELETE', headers: this.getAuthHeaders() }).catch(() => {});
  }

  public getUserById(userId: string): User | undefined {
    return this.state.users.find(u => u.id === userId);
  }

  // Feature 2: Reviews & Ratings System
  public submitReview(review: Omit<ReviewRecord, 'id' | 'date' | 'status'>): ReviewRecord {
    const id = `rev_${Date.now()}`;
    const tutorObj = this.getTutorById(review.tutorId);
    const guardianUid = this.resolveFirebaseUid(review.guardianId);
    const tutorUid = tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || review.tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newReview: ReviewRecord = {
      ...review,
      id,
      ...(guardianUid ? { guardianFirebaseUid: guardianUid } : {}),
      ...(participantUids.length > 0 ? { participantUids } : {}),
      date: new Date().toISOString().split('T')[0],
      status: 'pending',
      helpfulCount: review.helpfulCount || 0
    };
    this.state.reviews = [newReview, ...this.state.reviews];

    const tutor = this.getTutorById(review.tutorId);

    // Notify Admin for Moderation
    this.addNotification({
      userId: 'user_admin_01',
      title: 'নতুন টিউটর রিভিউ পেন্ডিং',
      message: `${review.guardianName} টিউটর ${tutor ? tutor.fullName : review.tutorId}-কে ${review.rating}★ রেটিং ও রিভিউ দিয়েছেন।`,
      type: 'system'
    });

    if (tutor) {
      this.addNotification({
        userId: tutor.userId,
        title: 'আপনার প্রোফাইলে নতুন রিভিউ এসেছে',
        message: `${review.guardianName} আপনাকে ${review.rating}★ রেটিং দিয়েছেন। অ্যাডমিন পর্যালোচনার পর এটি প্রদর্শিত হবে।`,
        type: 'system'
      });
    }

    this.logActivity('REVIEW_SUBMITTED', `Review submitted by ${review.guardianName} for tutor ${tutor?.fullName || review.tutorId}`);
    this.saveState();
    this.saveDocToFirestore('reviews', newReview.id, newReview);
    return newReview;
  }

  public moderateReview(reviewId: string, status: 'approved' | 'rejected' | 'pending', isVerifiedTuition?: boolean) {
    this.state.reviews = this.state.reviews.map(r => {
      if (r.id === reviewId) {
        return {
          ...r,
          status,
          ...(isVerifiedTuition !== undefined ? { isVerifiedTuition } : {})
        };
      }
      return r;
    });

    const target = this.state.reviews.find(r => r.id === reviewId);
    if (target) {
      const tutor = this.getTutorById(target.tutorId);
      const tutorApprovedReviews = this.state.reviews.filter(r => r.tutorId === target.tutorId && r.status === 'approved');
      
      if (tutorApprovedReviews.length > 0) {
        const avg = tutorApprovedReviews.reduce((sum, r) => sum + r.rating, 0) / tutorApprovedReviews.length;
        this.updateTutorProfile(target.tutorId, {
          rating: Number(avg.toFixed(1)),
          totalReviews: tutorApprovedReviews.length
        });
      } else if (tutor) {
        this.updateTutorProfile(target.tutorId, {
          totalReviews: 0
        });
      }

      if (status === 'approved' && tutor) {
        this.addNotification({
          userId: tutor.userId,
          title: 'রিভিউ অনুমোদিত ও প্রকাশিত হয়েছে',
          message: `${target.guardianName}-এর দেওয়া ${target.rating}★ রিভিউ আপনার প্রোফাইলে যুক্ত হয়েছে।`,
          type: 'system'
        });
      }
    }

    this.logActivity('REVIEW_MODERATED', `Review ${reviewId} was ${status}`);
    this.saveState();
    if (target) {
      this.saveDocToFirestore('reviews', reviewId, target);
    }
  }

  public replyToReview(reviewId: string, replyText: string, tutorName?: string) {
    const review = this.state.reviews.find(r => r.id === reviewId);
    if (!review) return;

    const tutor = this.getTutorById(review.tutorId);
    const resolvedName = tutorName || tutor?.fullName || 'শিক্ষক';

    let updatedReview: ReviewRecord | undefined;
    this.state.reviews = this.state.reviews.map(r => {
      if (r.id === reviewId) {
        updatedReview = {
          ...r,
          tutorReply: {
            tutorName: resolvedName,
            replyText,
            repliedAt: new Date().toISOString().split('T')[0]
          }
        };
        return updatedReview;
      }
      return r;
    });

    // Notify Guardian of Tutor's Reply
    this.addNotification({
      userId: review.guardianId,
      title: 'আপনার রিভিউতে টিউটর মন্তব্য করেছেন',
      message: `${resolvedName} আপনার রিভিউতে উত্তর দিয়েছেন: "${replyText.slice(0, 50)}..."`,
      type: 'system'
    });

    this.logActivity('REVIEW_REPLIED', `Tutor replied to review ${reviewId}`);
    this.saveState();
    if (updatedReview) {
      this.saveDocToFirestore('reviews', reviewId, updatedReview);
    }
  }

  public markReviewHelpful(reviewId: string) {
    let updated: ReviewRecord | undefined;
    this.state.reviews = this.state.reviews.map(r => {
      if (r.id === reviewId) {
        updated = {
          ...r,
          helpfulCount: (r.helpfulCount || 0) + 1
        };
        return updated;
      }
      return r;
    });
    this.saveState();
    if (updated) {
      this.saveDocToFirestore('reviews', reviewId, updated);
    }
  }

  public deleteReview(reviewId: string) {
    const target = this.state.reviews.find(r => r.id === reviewId);
    this.state.reviews = this.state.reviews.filter(r => r.id !== reviewId);
    
    if (target) {
      const tutorApprovedReviews = this.state.reviews.filter(r => r.tutorId === target.tutorId && r.status === 'approved');
      const avg = tutorApprovedReviews.length > 0 
        ? tutorApprovedReviews.reduce((sum, r) => sum + r.rating, 0) / tutorApprovedReviews.length
        : 5.0;
      this.updateTutorProfile(target.tutorId, {
        rating: Number(avg.toFixed(1)),
        totalReviews: tutorApprovedReviews.length
      });
    }

    this.logActivity('REVIEW_DELETED', `Deleted review ${reviewId}`);
    this.saveState();

    this.deleteDocFromFirestore('reviews', reviewId);
  }

  // Notice Board (Section 35)
  public createNotice(noticeData: Omit<NoticeItem, 'id' | 'publishedDate'>): NoticeItem {
    const id = `not_${Date.now()}`;
    const newNotice: NoticeItem = {
      ...noticeData,
      id,
      publishedDate: new Date().toISOString().split('T')[0]
    };
    this.state.notices = [newNotice, ...this.state.notices];
    this.logActivity('NOTICE_CREATED', `Created notice: "${newNotice.title}"`);
    this.saveState();
    this.saveDocToFirestore('notices', newNotice.id, newNotice);
    return newNotice;
  }

  public updateNotice(noticeId: string, updates: Partial<NoticeItem>) {
    let updated: NoticeItem | undefined;
    this.state.notices = this.state.notices.map(n => {
      if (n.id === noticeId) {
        updated = { ...n, ...updates };
        return updated;
      }
      return n;
    });
    this.saveState();
    if (updated) {
      this.saveDocToFirestore('notices', noticeId, updated);
    }
  }

  public deleteNotice(noticeId: string) {
    this.state.notices = this.state.notices.filter(n => n.id !== noticeId);
    this.saveState();
    this.deleteDocFromFirestore('notices', noticeId);
  }

  public getPublishedNotices(category?: string): NoticeItem[] {
    return this.state.notices.filter(n => {
      if (n.status !== 'published') return false;
      if (!category || category === 'all' || category === 'general') return true;
      return n.category === category || n.category === 'general';
    });
  }

  // Contact Messages (Section 37)
  public submitContactMessage(msgData: Omit<ContactMessage, 'id' | 'date' | 'status'>): ContactMessage {
    const id = `msg_${Date.now()}`;
    const newMsg: ContactMessage = {
      ...msgData,
      id,
      date: new Date().toISOString().split('T')[0],
      status: 'unread'
    };
    this.state.messages = [newMsg, ...this.state.messages];

    this.addNotification({
      userId: 'user_admin_01',
      title: 'New Contact Inquiry Received',
      message: `${newMsg.name} sent message: "${newMsg.subject}"`,
      type: 'system'
    });

    this.logActivity('CONTACT_MESSAGE_RECEIVED', `Inquiry received from ${newMsg.name} (${newMsg.mobile})`);
    this.saveState();
    this.saveDocToFirestore('messages', newMsg.id, newMsg);
    return newMsg;
  }

  public updateMessageStatus(msgId: string, status: ContactMessage['status']) {
    let updated: ContactMessage | undefined;
    this.state.messages = this.state.messages.map(m => {
      if (m.id === msgId) {
        updated = { ...m, status };
        return updated;
      }
      return m;
    });
    this.saveState();
    if (updated) {
      this.saveDocToFirestore('messages', msgId, updated);
    }
  }

  public deleteContactMessage(msgId: string, performedBy: string = 'Admin') {
    this.state.messages = this.state.messages.filter(m => m.id !== msgId);
    this.logActivity('CONTACT_MESSAGE_DELETED', `Deleted contact message ${msgId}`, performedBy);
    this.saveState();
    this.deleteDocFromFirestore('messages', msgId);
  }

  // Referral System (Section 36)
  public createReferral(data: Omit<ReferralRecord, 'id' | 'date'>): ReferralRecord {
    const id = `ref_${Date.now()}`;
    const referrerFirebaseUid = data.referrerFirebaseUid || this.resolveFirebaseUid(data.referrerId);
    const newRef: ReferralRecord = {
      ...data,
      id,
      ...(referrerFirebaseUid ? { referrerFirebaseUid } : {}),
      date: new Date().toISOString().split('T')[0]
    };
    this.state.referrals = [newRef, ...this.state.referrals];
    this.saveState();
    this.saveDocToFirestore('referrals', newRef.id, newRef);
    return newRef;
  }

  public getUserReferrals(userId: string): ReferralRecord[] {
    return this.state.referrals.filter(r => r.referrerId === userId || r.referredUserId === userId);
  }

  public updateReferralStatus(referralId: string, status: ReferralRecord['status'], rewardStatus?: ReferralRecord['rewardStatus']) {
    let updated: ReferralRecord | undefined;
    this.state.referrals = this.state.referrals.map(r => {
      if (r.id === referralId) {
        updated = {
          ...r,
          status,
          rewardStatus: rewardStatus || r.rewardStatus
        };
        return updated;
      }
      return r;
    });
    this.logActivity('REFERRAL_UPDATED', `Updated referral ${referralId} status to ${status}`);
    this.saveState();
    if (updated) {
      this.saveDocToFirestore('referrals', referralId, updated);
    }
  }

  public deleteReferral(referralId: string, performedBy: string = 'Admin') {
    this.state.referrals = this.state.referrals.filter(r => r.id !== referralId);
    this.logActivity('REFERRAL_DELETED', `Deleted referral record ${referralId}`, performedBy);
    this.saveState();
    this.deleteDocFromFirestore('referrals', referralId);
  }

  // Admin Notes (Section 34, 42)
  public addAdminNote(entityType: AdminNote['entityType'], entityId: string, note: string, createdBy: string) {
    const id = `anote_${Date.now()}`;
    const newNote: AdminNote = {
      id,
      entityType,
      entityId,
      note,
      createdBy,
      createdAt: new Date().toISOString()
    };
    this.state.adminNotes = [newNote, ...this.state.adminNotes];
    this.saveState();
    return newNote;
  }

  public getAdminNotes(entityType: AdminNote['entityType'], entityId: string): AdminNote[] {
    return this.state.adminNotes.filter(n => n.entityType === entityType && n.entityId === entityId);
  }

  // Activity Log
  public logActivity(action: string, details: string, performedBy: string = 'System') {
    const id = `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newLog: ActivityLog = {
      id,
      action,
      performedBy,
      timestamp: new Date().toISOString(),
      details
    };
    this.state.activityLogs = [newLog, ...this.state.activityLogs.slice(0, 199)];
    this.saveState();
  }

  // Admin Management (Section: Step 4)
  public getAdmins(): User[] {
    return this.state.users.filter(u => u.role === 'admin');
  }

  public createAdmin(data: {
    name: string;
    email: string;
    phone: string;
    adminRoleLevel?: AdminRoleLevel;
    pin?: string;
  }, performedBy: string = 'Super Admin'): User {
    const id = `admin_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newAdmin: User = {
      id,
      name: data.name,
      email: data.email,
      phone: data.phone,
      role: 'admin',
      adminRoleLevel: data.adminRoleLevel || 'moderator',
      gender: 'male',
      location: 'Dhaka, Bangladesh',
      district: 'Dhaka',
      status: 'active',
      createdAt: new Date().toISOString()
    };
    this.state.users = [newAdmin, ...this.state.users];
    this.logActivity('ADMIN_CREATED', `Created new admin account for ${newAdmin.name} (${newAdmin.email}) [${newAdmin.adminRoleLevel}]`, performedBy);
    this.saveState();
    this.saveDocToFirestore('users', newAdmin.id, newAdmin);
    return newAdmin;
  }

  public updateAdminRole(adminId: string, roleLevel: AdminRoleLevel, performedBy: string = 'Super Admin'): User | undefined {
    let updated: User | undefined;
    this.state.users = this.state.users.map(u => {
      if (u.id === adminId && u.role === 'admin') {
        updated = { ...u, adminRoleLevel: roleLevel };
        return updated;
      }
      return u;
    });
    if (updated) {
      this.logActivity('ADMIN_ROLE_UPDATED', `Updated admin ${updated.name} role to ${roleLevel}`, performedBy);
      this.saveState();
      this.saveDocToFirestore('users', adminId, updated);
    }
    return updated;
  }

  public updateAdminStatus(adminId: string, status: 'active' | 'suspended', performedBy: string = 'Super Admin'): User | undefined {
    let updated: User | undefined;
    this.state.users = this.state.users.map(u => {
      if (u.id === adminId && u.role === 'admin') {
        updated = { ...u, status };
        return updated;
      }
      return u;
    });
    if (updated) {
      this.logActivity('ADMIN_STATUS_UPDATED', `Changed admin ${updated.name} status to ${status}`, performedBy);
      this.saveState();
      this.saveDocToFirestore('users', adminId, updated);
    }
    return updated;
  }

  public deleteAdmin(adminId: string, currentAdminId: string, performedBy: string = 'Super Admin'): { success: boolean; message: string } {
    if (adminId === currentAdminId) {
      return { success: false, message: 'You cannot revoke or delete your own active admin account!' };
    }
    const adminCount = this.state.users.filter(u => u.role === 'admin').length;
    if (adminCount <= 1) {
      return { success: false, message: 'Cannot delete the only existing administrator account.' };
    }
    const target = this.state.users.find(u => u.id === adminId);
    if (!target) {
      return { success: false, message: 'Admin account not found.' };
    }
    this.state.users = this.state.users.filter(u => u.id !== adminId);
    this.logActivity('ADMIN_DELETED', `Revoked and deleted admin account ${target.name} (${target.email})`, performedBy);
    this.saveState();
    this.deleteDocFromFirestore('users', adminId);
    return { success: true, message: `Admin ${target.name} deleted successfully.` };
  }

  public clearActivityLogs(performedBy: string = 'Super Admin') {
    this.state.activityLogs = [{
      id: `act_${Date.now()}`,
      action: 'AUDIT_LOGS_RESET',
      performedBy,
      timestamp: new Date().toISOString(),
      details: 'Audit logs cleared and reset by administrator.'
    }];
    this.saveState();
  }

  public deleteActivityLog(logId: string, performedBy: string = 'Admin') {
    this.state.activityLogs = this.state.activityLogs.filter(l => l.id !== logId);
    this.saveState();
  }

  // Data Export (CSV with UTF-8 BOM for Google Sheets & Excel)
  public exportDataToCSV(type: 'jobs' | 'tutors' | 'guardians' | 'requests' | 'applications' | 'activityLogs' | 'all'): string {
    const sanitize = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    let csv = '\uFEFF'; // UTF-8 BOM for Excel and Google Sheets

    if (type === 'jobs' || type === 'all') {
      csv += '=== TUITION JOBS ===\n';
      const headers = ['Job ID', 'Title', 'Class Level', 'Medium', 'Subjects', 'District', 'Area', 'Salary (BDT)', 'Days/Week', 'Teaching Type', 'Tutor Gender', 'Status', 'Total Applications', 'Assigned Tutor', 'Deadline', 'Posted Date'];
      csv += headers.map(sanitize).join(',') + '\n';
      this.state.jobs.forEach(j => {
        csv += [
          j.id, j.title, j.classLevel, j.medium, (Array.isArray(j.subjects) ? j.subjects : []).join('; '), j.district, j.area,
          j.salary, j.daysPerWeek, j.teachingType, j.tutorGenderPreference, j.status,
          j.totalApplications, j.assignedTutorName || '', j.deadline, j.postedDate
        ].map(sanitize).join(',') + '\n';
      });
      csv += '\n';
    }

    if (type === 'tutors' || type === 'all') {
      csv += '=== TUTORS ===\n';
      const headers = ['Tutor ID', 'Full Name', 'Category', 'University', 'Department', 'Phone', 'Email', 'District', 'Area', 'Expected Salary', 'Verification Status', 'CV Completion %'];
      csv += headers.map(sanitize).join(',') + '\n';
      this.state.tutors.forEach(t => {
        csv += [
          t.id, t.fullName, t.tutorCategory || 'general', t.university, t.department,
          t.phone, t.email, t.district, t.area, t.expectedSalary, t.verificationStatus, t.completionPercentage
        ].map(sanitize).join(',') + '\n';
      });
      csv += '\n';
    }

    if (type === 'guardians' || type === 'all') {
      csv += '=== GUARDIANS ===\n';
      const headers = ['Guardian ID', 'Name', 'Phone', 'Email', 'Location', 'District', 'Status', 'Referral Code', 'Joined Date'];
      csv += headers.map(sanitize).join(',') + '\n';
      this.getGuardians().forEach(g => {
        csv += [
          g.id, g.name, g.phone, g.email, g.location, g.district, g.status || 'active', g.referralCode || '', g.createdAt
        ].map(sanitize).join(',') + '\n';
      });
      csv += '\n';
    }

    if (type === 'requests' || type === 'all') {
      csv += '=== TUITION REQUESTS ===\n';
      const headers = ['Request ID', 'Guardian Name', 'Phone', 'Student Class', 'Medium', 'Subjects', 'Area', 'Monthly Budget', 'Status', 'Created Date'];
      csv += headers.map(sanitize).join(',') + '\n';
      this.state.requests.forEach(r => {
        csv += [
          r.id, r.guardianName, r.phone, r.studentClass, r.medium, (Array.isArray(r.subjects) ? r.subjects : []).join('; '), r.area, r.monthlyBudget, r.status, r.createdAt
        ].map(sanitize).join(',') + '\n';
      });
      csv += '\n';
    }

    if (type === 'activityLogs' || type === 'all') {
      csv += '=== AUDIT TRAIL ACTIVITY LOGS ===\n';
      const headers = ['Log ID', 'Action', 'Performed By', 'Timestamp', 'Details'];
      csv += headers.map(sanitize).join(',') + '\n';
      this.state.activityLogs.forEach(l => {
        csv += [
          l.id, l.action, l.performedBy, l.timestamp, l.details
        ].map(sanitize).join(',') + '\n';
      });
      csv += '\n';
    }

    return csv;
  }

  // Notifications
  public addNotification(item: Omit<NotificationItem, 'id' | 'read' | 'date'>) {
    const id = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const firebaseUid = item.firebaseUid || this.resolveFirebaseUid(item.userId);
    const newNotif: NotificationItem = {
      ...item,
      id,
      ...(firebaseUid ? { firebaseUid } : {}),
      read: false,
      date: new Date().toISOString()
    };
    this.state.notifications = [newNotif, ...this.state.notifications];
    this.saveState();
    if (auth.currentUser) {
      this.saveDocToFirestore('notifications', newNotif.id, newNotif);
    }
  }

  public markNotificationAsRead(notifId: string) {
    let updated: NotificationItem | undefined;
    this.state.notifications = this.state.notifications.map(n => {
      if (n.id === notifId) {
        updated = { ...n, read: true };
        return updated;
      }
      return n;
    });
    this.saveState();
    if (updated && auth.currentUser) {
      this.saveDocToFirestore('notifications', notifId, updated);
    }
  }

  public markAllNotificationsAsRead(userId: string) {
    const changed: NotificationItem[] = [];
    this.state.notifications = this.state.notifications.map(n => {
      if (n.userId === userId && !n.read) {
        const next = { ...n, read: true };
        changed.push(next);
        return next;
      }
      return n;
    });
    this.saveState();
    if (auth.currentUser) {
      changed.forEach(n => this.saveDocToFirestore('notifications', n.id, n));
    }
  }

  // Real Database Statistics (Section 68)
  public getStatistics() {
    const totalTutors = this.state.tutors.length;
    const verifiedTutors = this.state.tutors.filter(t => t.verificationStatus === 'verified').length;
    const pendingTutors = this.state.tutors.filter(t => t.verificationStatus === 'pending').length;
    const totalGuardians = this.state.users.filter(u => u.role === 'guardian').length;
    const totalRequests = this.state.requests.length;
    const publishedJobs = this.state.jobs.filter(j => j.status === 'published').length;
    const totalApplications = this.state.applications.length;
    const confirmedTuitions = this.state.confirmations.filter(c => c.status === 'confirmed').length;
    const pendingReviews = this.state.reviews.filter(r => r.status === 'pending').length;
    const unreadMessages = this.state.messages.filter(m => m.status === 'unread').length;
    const activeNotices = this.state.notices.filter(n => n.status === 'published').length;

    return {
      totalTutors,
      verifiedTutors,
      pendingTutors,
      totalGuardians,
      totalRequests,
      publishedJobs,
      totalApplications,
      confirmedTuitions,
      pendingReviews,
      unreadMessages,
      activeNotices
    };
  }

  // =====================================================================
  // FEATURE 6: IN-APP DIRECT CHAT & LIVE MESSAGING HUB
  // =====================================================================
  public getConversationsForUser(userId: string): ChatConversation[] {
    return this.state.conversations.filter(c => c.participantIds.includes(userId));
  }

  public getMessagesForConversation(conversationId: string): ChatMessage[] {
    return this.state.chatMessages.filter(m => m.conversationId === conversationId);
  }

  public getOrCreateConversation(
    guardianUserId: string,
    tutorIdOrUserId: string,
    jobId?: string,
    jobTitle?: string,
    context?: string
  ): ChatConversation {
    // Find tutor profile or user
    const tutor = this.getTutorById(tutorIdOrUserId) || this.state.tutors.find(t => t.userId === tutorIdOrUserId) || this.state.tutors[0];
    const guardian = this.getUserById(guardianUserId) || this.state.users.find(u => u.id === guardianUserId);

    const tutorUserId = tutor.userId || tutorIdOrUserId;

    // Check if conversation already exists between these users
    const existing = this.state.conversations.find(c => 
      c.participantIds.includes(guardianUserId) && c.participantIds.includes(tutorUserId)
    );

    if (existing) {
      return existing;
    }

    const guardianUid = guardian?.firebaseUid || this.resolveFirebaseUid(guardianUserId);
    const tutorUid = tutor?.firebaseUid || this.resolveFirebaseUid(tutorUserId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newConv: ChatConversation = {
      id: `conv_${Date.now()}`,
      participantIds: [guardianUserId, tutorUserId],
      ...(participantUids.length > 0 ? { participantUids } : {}),
      guardianId: guardianUserId,
      guardianName: guardian?.name || 'অভিভাবক',
      guardianPhone: guardian?.phone || '',
      tutorId: tutor.id,
      tutorName: tutor.fullName || 'শিক্ষক',
      tutorPhone: tutor.phone || '',
      jobId: jobId || '',
      jobTitle: jobTitle || '',
      lastMessageText: 'চ্যাট সেশন শুরু হয়েছে',
      lastMessageTime: new Date().toISOString(),
      unreadCountGuardian: 0,
      unreadCountTutor: 0,
      status: 'active',
      subjectOrContext: context || jobTitle || `${tutor.fullName} ও ${guardian?.name || 'অভিভাবক'} টিউশন আলোচনা`
    };

    this.state.conversations = [newConv, ...this.state.conversations];
    this.saveState();
    this.saveDocToFirestore('chat_conversations', newConv.id, newConv);
    return newConv;
  }

  public sendChatMessage(params: {
    conversationId: string;
    senderId: string;
    senderName: string;
    senderRole: 'tutor' | 'guardian' | 'admin';
    receiverId: string;
    receiverName: string;
    text: string;
    messageType?: 'text' | 'template' | 'system' | 'proposal';
    receiverRole?: 'tutor' | 'guardian' | 'admin';
  }): ChatMessage {
    const conv = this.state.conversations.find(c => c.id === params.conversationId);
    const senderUid = this.resolveFirebaseUid(params.senderId);
    const receiverUid = this.resolveFirebaseUid(params.receiverId);
    const participantUids = Array.from(
      new Set([
        ...(conv?.participantUids || []),
        senderUid,
        receiverUid
      ].filter((u): u is string => Boolean(u)))
    );

    const newMsg: ChatMessage = {
      id: `msg_chat_${Date.now()}`,
      conversationId: params.conversationId,
      senderId: params.senderId,
      senderName: params.senderName,
      senderRole: params.senderRole,
      receiverId: params.receiverId,
      receiverName: params.receiverName,
      ...(participantUids.length > 0 ? { participantUids } : {}),
      text: params.text,
      createdAt: new Date().toISOString(),
      read: false,
      messageType: params.messageType || 'text'
    };

    this.state.chatMessages = [...this.state.chatMessages, newMsg];

    // Update conversation
    let updatedConv: ChatConversation | undefined;
    this.state.conversations = this.state.conversations.map(c => {
      if (c.id === params.conversationId) {
        const isReceiverGuardian = params.receiverRole === 'guardian' || params.senderRole === 'tutor' || c.guardianId === params.receiverId;
        updatedConv = {
          ...c,
          ...(participantUids.length > 0 ? { participantUids } : {}),
          lastMessageText: params.text,
          lastMessageTime: newMsg.createdAt,
          unreadCountGuardian: isReceiverGuardian ? c.unreadCountGuardian + 1 : c.unreadCountGuardian,
          unreadCountTutor: !isReceiverGuardian ? c.unreadCountTutor + 1 : c.unreadCountTutor
        };
        return updatedConv;
      }
      return c;
    });

    // Notify receiver
    this.addNotification({
      userId: params.receiverId,
      title: `নতুন মেসেজ: ${params.senderName}`,
      message: params.text.length > 50 ? params.text.substring(0, 50) + '...' : params.text,
      type: 'system'
    });

    this.logActivity('CHAT_MESSAGE_SENT', `Chat message sent from ${params.senderName} to ${params.receiverName}`);
    this.saveState();
    this.saveDocToFirestore('chat_messages', newMsg.id, newMsg);
    if (updatedConv) {
      this.saveDocToFirestore('chat_conversations', updatedConv.id, updatedConv);
    }
    return newMsg;
  }

  public markConversationAsRead(conversationId: string, currentUserId: string) {
    const readMsgs: ChatMessage[] = [];
    this.state.chatMessages = this.state.chatMessages.map(m => {
      if (m.conversationId === conversationId && m.receiverId === currentUserId && !m.read) {
        const next = { ...m, read: true };
        readMsgs.push(next);
        return next;
      }
      return m;
    });

    let updatedConv: ChatConversation | undefined;
    this.state.conversations = this.state.conversations.map(c => {
      if (c.id === conversationId) {
        if (c.guardianId === currentUserId) {
          updatedConv = { ...c, unreadCountGuardian: 0 };
        } else {
          updatedConv = { ...c, unreadCountTutor: 0 };
        }
        return updatedConv;
      }
      return c;
    });

    this.saveState();
    readMsgs.forEach(m => this.saveDocToFirestore('chat_messages', m.id, m));
    if (updatedConv) {
      this.saveDocToFirestore('chat_conversations', updatedConv.id, updatedConv);
    }
  }

  public getAllConversations(): ChatConversation[] {
    return this.state.conversations;
  }

  public deleteConversation(conversationId: string) {
    const msgsToDelete = this.state.chatMessages.filter(m => m.conversationId === conversationId);
    this.state.conversations = this.state.conversations.filter(c => c.id !== conversationId);
    this.state.chatMessages = this.state.chatMessages.filter(m => m.conversationId !== conversationId);
    this.logActivity('CONVERSATION_DELETED', `Conversation ${conversationId} deleted by admin`);
    this.saveState();
    this.deleteDocFromFirestore('chat_conversations', conversationId);
    msgsToDelete.forEach(m => this.deleteDocFromFirestore('chat_messages', m.id));
  }

  public getUnreadChatCountForUser(userId: string): number {
    const userConvs = this.getConversationsForUser(userId);
    return userConvs.reduce((acc, c) => {
      if (c.guardianId === userId) return acc + (c.unreadCountGuardian || 0);
      return acc + (c.unreadCountTutor || 0);
    }, 0);
  }

  public broadcastSystemMessage(conversationId: string, text: string): ChatMessage {
    const conv = this.state.conversations.find(c => c.id === conversationId);
    return this.sendChatMessage({
      conversationId,
      senderId: 'admin_sys',
      senderName: 'TutorHat Moderation',
      senderRole: 'admin',
      receiverId: conv?.guardianId || '',
      receiverName: conv?.guardianName || 'User',
      text,
      messageType: 'system'
    });
  }

  // =====================================================================
  // FEATURE 6: STUDENT PROGRESS & MONTHLY EVALUATION REPORTS
  // =====================================================================
  public submitProgressReport(report: Omit<StudentProgressReport, 'id' | 'reportCode' | 'createdAt'>): StudentProgressReport {
    const id = `rep_${Date.now()}`;
    const reportCode = `TH-REP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const tutorObj = this.getTutorById(report.tutorId);
    const guardianUid = this.resolveFirebaseUid(report.guardianId);
    const tutorUid = tutorObj?.firebaseUid || this.resolveFirebaseUid(tutorObj?.userId || report.tutorId);
    const participantUids = Array.from(new Set([guardianUid, tutorUid].filter((u): u is string => Boolean(u))));

    const newReport: StudentProgressReport = {
      ...report,
      id,
      reportCode,
      ...(participantUids.length > 0 ? { participantUids } : {}),
      createdAt: new Date().toISOString()
    };

    this.state.progressReports = [newReport, ...this.state.progressReports];

    // Notify guardian
    this.addNotification({
      userId: report.guardianId,
      title: `শিক্ষার্থী মাসিক অগ্রগতি রিপোর্ট: ${report.studentName}`,
      message: `শিক্ষক ${report.tutorName} ${report.studentName}-এর ${report.month} মাসের একাডেমিক অগ্রগতি রিপোর্ট প্রকাশ করেছেন। গ্রেড: ${report.overallGrade}`,
      type: 'confirmation'
    });

    this.logActivity('PROGRESS_REPORT_SUBMITTED', `Progress report submitted for ${report.studentName} (${reportCode})`);
    this.saveState();
    this.saveDocToFirestore('progress_reports', newReport.id, newReport);
    return newReport;
  }

  public getProgressReportsForTutor(tutorId: string): StudentProgressReport[] {
    return this.state.progressReports.filter(r => r.tutorId === tutorId);
  }

  public getProgressReportsForGuardian(guardianId: string): StudentProgressReport[] {
    return this.state.progressReports.filter(r => r.guardianId === guardianId);
  }

  public getAllProgressReports(): StudentProgressReport[] {
    return this.state.progressReports;
  }

  public deleteProgressReport(reportId: string) {
    this.state.progressReports = this.state.progressReports.filter(r => r.id !== reportId);
    this.logActivity('PROGRESS_REPORT_DELETED', `Progress report ${reportId} deleted`);
    this.saveState();
    this.deleteDocFromFirestore('progress_reports', reportId);
  }

  // Test & Demo Data Isolation & Safe Cleanup (Audited for Production)
  public identifyTestData() {
    const isTestItem = (item: {
      id?: string;
      name?: string;
      fullName?: string;
      guardianName?: string;
      email?: string;
      phone?: string;
      guardianPhone?: string;
      title?: string;
    }): boolean => {
      if (!item) return false;
      const id = (item.id || '').toLowerCase();
      const name = (item.name || item.fullName || item.guardianName || item.title || '').toLowerCase();
      const email = (item.email || '').toLowerCase();
      const phone = (item.phone || item.guardianPhone || '').trim();

      // ABSOLUTELY PROTECTED: Super Admin credentials and real administrative users
      if (
        id === 'user_admin_01' ||
        email === 'admin@tutorhat.com' ||
        email === 'mamuntv01980@gmail.com' ||
        phone === '01752617360'
      ) {
        return false;
      }

      // Test identifier signatures
      if (
        id.startsWith('test_') ||
        id.startsWith('test-') ||
        id.startsWith('tut_live_verify') ||
        id.startsWith('tut_e2e') ||
        id.startsWith('req_e2e') ||
        id.startsWith('app_e2e') ||
        id.startsWith('job_e2e') ||
        id.includes('_test_') ||
        id.includes('demo')
      ) {
        return true;
      }

      // Test wording in names or titles
      if (
        name.includes('test') ||
        name.includes('ডেমো') ||
        name.includes('পরীক্ষা') ||
        name.includes('verification') ||
        name.includes('e2e') ||
        name.includes('sample')
      ) {
        return true;
      }

      // Test domain emails
      if (
        email.endsWith('@example.com') ||
        email.includes('test@') ||
        email.includes('e2e@')
      ) {
        return true;
      }

      // Test phone signatures used during automated mock tests
      if (
        phone === '01700000000' || 
        phone === '01800000000' || 
        phone === '01711112222' || 
        phone === '01912345678' || 
        phone === '01812345678'
      ) {
        return true;
      }

      return false;
    };

    const testRequests = this.state.requests.filter(r => isTestItem({
      id: r.id,
      guardianName: r.guardianName,
      phone: r.phone
    }));
    const realRequests = this.state.requests.filter(r => !testRequests.some(tr => tr.id === r.id));

    const testTutors = this.state.tutors.filter(t => isTestItem({
      id: t.id,
      fullName: t.fullName,
      phone: t.phone,
      email: t.email
    }));
    const realTutors = this.state.tutors.filter(t => !testTutors.some(tt => tt.id === t.id));

    const testJobs = this.state.jobs.filter(j => isTestItem({
      id: j.id,
      title: j.title
    }));
    const realJobs = this.state.jobs.filter(j => !testJobs.some(tj => tj.id === j.id));

    const testApplications = this.state.applications.filter(a => 
      isTestItem({ id: a.id }) ||
      testTutors.some(t => t.id === a.tutorId) ||
      testJobs.some(j => j.id === a.jobId)
    );
    const realApplications = this.state.applications.filter(a => !testApplications.some(ta => ta.id === a.id));

    const testUsers = this.state.users.filter(u => u.role !== 'admin' && isTestItem({
      id: u.id,
      name: u.name,
      phone: u.phone,
      email: u.email
    }));
    const realUsers = this.state.users.filter(u => u.role === 'admin' || !testUsers.some(tu => tu.id === u.id));

    return {
      testRequests,
      realRequests,
      testTutors,
      realTutors,
      testJobs,
      realJobs,
      testApplications,
      realApplications,
      testUsers,
      realUsers,
      totalTestRecords: testRequests.length + testTutors.length + testJobs.length + testApplications.length + testUsers.length,
      totalRealRecords: realRequests.length + realTutors.length + realJobs.length + realApplications.length + realUsers.length
    };
  }

  // Safe purge: removes ONLY test records from Firestore and Local state, preserving 100% of real users
  public async cleanOnlyTestAndDemoData(): Promise<{
    deletedTestCount: number;
    preservedRealCount: number;
    details: {
      requestsPurged: number;
      tutorsPurged: number;
      jobsPurged: number;
      applicationsPurged: number;
      usersPurged: number;
    };
  }> {
    const identified = this.identifyTestData();

    // 1. Purge test requests from Firestore
    for (const req of identified.testRequests) {
      await this.deleteDocFromFirestore('requests', req.id);
    }

    // 2. Purge test tutors from Firestore (and public_tutors)
    for (const tut of identified.testTutors) {
      await this.deleteDocFromFirestore('tutors', tut.id);
      await this.deleteDocFromFirestore('public_tutors', tut.id);
    }

    // 3. Purge test jobs from Firestore
    for (const job of identified.testJobs) {
      await this.deleteDocFromFirestore('jobs', job.id);
    }

    // 4. Purge test applications from Firestore
    for (const app of identified.testApplications) {
      await this.deleteDocFromFirestore('applications', app.id);
    }

    // 5. Purge test users from Firestore (Super Admin is strictly guarded)
    for (const u of identified.testUsers) {
      if (u.id !== 'user_admin_01' && u.email !== 'admin@tutorhat.com' && u.email !== 'mamuntv01980@gmail.com' && u.phone !== '01752617360') {
        await this.deleteDocFromFirestore('users', u.id);
      }
    }

    // Retain only genuine real records in local state
    this.state = {
      ...this.state,
      requests: identified.realRequests,
      tutors: identified.realTutors,
      jobs: identified.realJobs,
      applications: identified.realApplications,
      users: identified.realUsers,
      settings: { ...this.state.settings, isDemoDataEnabled: false }
    };

    this.saveState();
    this.notify();

    return {
      deletedTestCount: identified.totalTestRecords,
      preservedRealCount: identified.totalRealRecords,
      details: {
        requestsPurged: identified.testRequests.length,
        tutorsPurged: identified.testTutors.length,
        jobsPurged: identified.testJobs.length,
        applicationsPurged: identified.testApplications.length,
        usersPurged: identified.testUsers.length
      }
    };
  }

  // Reset & Clear Demo Data (Section 43)
  public resetDemoData() {
    localStorage.removeItem(STORAGE_KEY);
    this.state = this.loadState();
    this.notify();
  }

  public async clearDemoData() {
    // Delete all non-admin records from Firestore as well as local state
    const nonAdminUsers = this.state.users.filter(
      u => u.role !== 'admin' && u.id !== 'user_admin_01' && u.email !== 'admin@tutorhat.com' && u.email !== 'mamuntv01980@gmail.com' && u.phone !== '01752617360'
    );
    const deletePromises: Promise<void>[] = [
      ...nonAdminUsers.map(u => this.deleteDocFromFirestore('users', u.id)),
      ...this.state.tutors.map(t => this.deleteDocFromFirestore('tutors', t.id)),
      ...this.state.tutors.map(t => this.deleteDocFromFirestore('public_tutors', t.id)),
      ...this.state.requests.map(r => this.deleteDocFromFirestore('requests', r.id)),
      ...this.state.jobs.map(j => this.deleteDocFromFirestore('jobs', j.id)),
      ...this.state.applications.map(a => this.deleteDocFromFirestore('applications', a.id)),
      ...this.state.demos.map(d => this.deleteDocFromFirestore('demos', d.id)),
      ...this.state.confirmations.map(c => this.deleteDocFromFirestore('confirmations', c.id)),
      ...this.state.attendance.map(a => this.deleteDocFromFirestore('attendance', a.id)),
      ...this.state.payments.map(p => this.deleteDocFromFirestore('payments', p.id)),
      ...this.state.certificates.map(c => this.deleteDocFromFirestore('certificates', c.id)),
      ...this.state.reviews.map(r => this.deleteDocFromFirestore('reviews', r.id)),
      ...this.state.notifications.map(n => this.deleteDocFromFirestore('notifications', n.id)),
      ...this.state.messages.map(m => this.deleteDocFromFirestore('messages', m.id)),
      ...this.state.referrals.map(r => this.deleteDocFromFirestore('referrals', r.id)),
      ...this.state.notices.map(n => this.deleteDocFromFirestore('notices', n.id)),
      ...this.state.progressReports.map(p => this.deleteDocFromFirestore('progress_reports', p.id)),
      ...this.state.conversations.map(c => this.deleteDocFromFirestore('chat_conversations', c.id)),
      ...this.state.chatMessages.map(m => this.deleteDocFromFirestore('chat_messages', m.id)),
    ];

    // Keep admins, clear all sample/application data
    const adminUsers = this.state.users.filter(
      u => u.role === 'admin' || u.id === 'user_admin_01' || u.email === 'admin@tutorhat.com' || u.email === 'mamuntv01980@gmail.com'
    );
    this.state = {
      ...this.state,
      users: adminUsers.length > 0 ? adminUsers : [INITIAL_USERS[0]],
      tutors: [],
      requests: [],
      jobs: [],
      applications: [],
      demos: [],
      confirmations: [],
      attendance: [],
      payments: [],
      certificates: [],
      reviews: [],
      notifications: [],
      messages: [],
      referrals: [],
      notices: [],
      progressReports: [],
      conversations: [],
      chatMessages: [],
      settings: { ...this.state.settings, isDemoDataEnabled: false }
    };
    this.saveState();
    this.notify();

    await Promise.allSettled(deletePromises);
    await fetch('/api/reset-demo', {
      method: 'POST',
      headers: this.getAuthHeaders()
    }).catch(() => {});
  }
}

export const store = new Store();


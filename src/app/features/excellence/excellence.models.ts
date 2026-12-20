export type CycleCode = 'PR' | 'CO' | 'LY' | 'ALL';
export type Language = 'fr' | 'ar';
export type CampaignState = 'DRAFT' | 'OPEN' | 'CLOSED' | 'PUBLISHED';
export type DistinctionKind = 'TEACHER' | 'STUDENT';
export interface Campaign {
  id: number; school_year_id: number; school_year: string; title_fr: string; title_ar: string;
  term: number; opens_at: string; closes_at: string; results_at: string; state: CampaignState; min_ratings: number;
}
export interface CampaignConfig {
  schoolYearId: number | null; titleFr: string; titleAr: string; term: number;
  opensAt: string; closesAt: string; resultsAt: string; minRatings: number;
}
export interface PublicStatus {
  campaignId?: number; titleFr?: string; titleAr?: string; term?: number;
  opensAt?: string; closesAt?: string; resultsAt: string; serverTime: string;
  open: boolean; published: boolean;
  surveyCodeRequired?: boolean;
  votePrivacy?: 'ADMIN_VISIBLE';
  voteDisclosureRequired?: boolean;
  voteNoticeFr?: string;
  voteNoticeAr?: string;
}
export interface SurveyAccessStatus { configured: boolean; generatedAt?: string | null; }
export interface GeneratedSurveyCode extends SurveyAccessStatus { code: string; }
export interface SurveyAccessGrant { accepted:boolean; accessToken:string; expiresAt:string; }
export interface SchoolClass {
  class_id: number; class_name: string; cycle_code: CycleCode; cycle_name: string;
  questions?: number; assigned_questions?: number;
}
export interface Question { id: number; subject_id?: number; subject_name: string; teacher_id?: number | null; teacher_name: string | null; }
export interface ServiceDefinition { code: string; labelFr: string; labelAr: string; }
export interface SurveyForm { classId: number; questions: Question[]; services: ServiceDefinition[]; minScore: number; maxScore: number; }
export interface SurveyAnswer { score: number | null; comment: string; }
export interface SurveyPayload {
  classId: number; respondent: 'PARENT' | 'STUDENT';
  ratings: Array<SurveyAnswer & { questionId: number }>; services: Array<SurveyAnswer & { serviceCode: string }>;
}
export interface Candidate {
  id: string; last_name: string; first_name: string; class_name: string; stream: string | null; cycle_code: CycleCode;
  active?: boolean; needs_review?: boolean;
}
export interface Page<T> { content: T[]; totalElements: number; page: number; size: number; }
export type PodiumPosition = 1 | 2 | 3;
export type VoteSource = 'ACCOUNT' | 'PUBLIC_CODE';
export interface TeacherVoteStatus extends PublicStatus {
  eligible: boolean; voted: boolean; cycles: CycleCode[]; votingCycle?: CycleCode | null;
}
export interface TeacherParticipationOverview {
  eligible_teachers: number; voted: number; not_voted: number;
  with_active_account: number; without_active_account: number; participation_percent: number;
}
export interface TeacherParticipation {
  teacher_id: number; last_name: string; first_name: string; employee_number: string;
  cycle_codes: string; voted: boolean; voting_cycle: CycleCode | null;
  vote_source: VoteSource | null; code_issued: boolean; code_revoked: boolean;
  has_active_account: boolean; active_teacher: boolean;
  choice_status?: 'NOT_VOTED' | 'ANONYMOUS_LEGACY' | 'ADMIN_VISIBLE';
  selected_candidate_id?: string | null;
  selected_candidate_last_name?: string | null;
  selected_candidate_first_name?: string | null;
  selected_candidate_class_name?: string | null;
  selected_candidate_stream?: string | null;
}
export interface TeacherParticipationPage extends Page<TeacherParticipation> { overview: TeacherParticipationOverview; }
export interface VoteCredentials { code: string; lastName: string; firstName: string; }
export interface VoteTeacher { teacher_id: number; last_name: string; first_name: string; employee_number: string; cycle_code: CycleCode; used: boolean | null; revoked: boolean | null; voting_cycle: CycleCode | null; code_issued?: boolean; vote_source?: VoteSource | null; }
export interface Voter { teacher_id: number; last_name: string; first_name: string; cycle_code: CycleCode; used: boolean; revoked: boolean; code_issued?: boolean; vote_source?: VoteSource | null; }
export interface IssuedCode { teacherId: number; lastName: string; firstName: string; cycleCode: CycleCode; code: string; }
export interface Participation { cycle_code: CycleCode; codes_issued: number; votes_cast: number; revoked: number; }
export interface Counts { responses: number; parents: number; students: number; }
export interface ClassCount extends Counts { class_id: number; class_name: string; cycle_code: CycleCode; cycle_name: string; }
export interface SubjectScore { class_id: number; class_name: string; cycle_code: CycleCode; question_id: number; subject_id: number; subject_name: string; teacher_id: number | null; teacher_name: string | null; ratings: number; average: number | null; }
export interface ServiceScore { service_code: string; ratings: number; average: number | null; }
export interface SatisfactionStatistics {
  overview: Counts; classes: ClassCount[]; subjects: SubjectScore[];
  teacherParticipation?: TeacherParticipationOverview; services: ServiceScore[]; serviceDefinitions: ServiceDefinition[]; teachingDistribution: {score: number; ratings: number}[];
}
export interface Comment { id: string; body: string; service_code: string | null; question_id: number | null; class_name: string; cycle_code: CycleCode; subject_name: string | null; teacher_name: string | null; }
export interface TeacherRank { teacher_id: number; teacher_name: string; cycle_code: CycleCode; ratings: number; average: number | null; eligible: boolean; rank: number | null; }
export interface StudentRank { candidate_id: string; last_name: string; first_name: string; cycle_code: CycleCode; class_name: string; stream: string | null; votes: number; rank: number | null; }
export interface VoteResults { participation: Participation[]; ranking: StudentRank[]; teacherParticipation?: TeacherParticipationOverview; }
export interface Winner { kind: DistinctionKind; cycle_code: CycleCode; display_name: string; detail: string; position?: PodiumPosition; }
export interface WinnerSelection { kind: DistinctionKind; cycleCode: CycleCode; teacherId?: number; candidateId?: string; authorized: boolean; position: PodiumPosition; }
export interface PublishedResults extends PublicStatus { winners: Winner[]; }
export const CYCLES: {code: CycleCode; fr: string; ar: string}[] = [
  {code:'PR',fr:'Primaire',ar:'الابتدائي'}, {code:'CO',fr:'Collège',ar:'المتوسط'},
  {code:'LY',fr:'Lycée',ar:'الثانوي'}, {code:'ALL',fr:'Tous cycles',ar:'جميع الأطوار'}
];
export const SERVICE_LABELS: Record<string, string> = {
  CANTEEN:'Restauration', HYGIENE:'Hygiène et propreté', ADMINISTRATION:'Accueil et administration',
  ORGANIZATION:'Organisation scolaire', DISCIPLINE:'Discipline et climat scolaire',
  COMMUNICATION:'Communication avec les familles', TRANSPORT:'Transport scolaire'
};
export function cycleName(code: string, language: Language = 'fr'): string {
  return CYCLES.find(c => c.code === code)?.[language] ?? code;
}
export function schoolDate(value: string | undefined, lang: Language = 'fr'): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : 'fr-FR',
    { dateStyle:'long', timeStyle:'short', timeZone:'Africa/Algiers' }).format(date);
}
export function algerianInput(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Africa/Algiers',year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);
  const p = (key: string) => parts.find(x => x.type === key)?.value ?? '';
  return p('year')+'-'+p('month')+'-'+p('day')+'T'+p('hour')+':'+p('minute');
}

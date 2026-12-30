export type MarkStatus = 'GRADED' | 'ABSENT' | 'EXEMPT' | 'MISSING';
export interface Mark { id?: number; component_code: string; label: string; display_order: number; max_score: number; score: number | null; mark_status: MarkStatus; }
export interface PreviewMark { code: string; label: string; order: number; maxScore: number; score: number | null; status: MarkStatus; }
export type Change = 'NEW' | 'UPDATED' | 'UNCHANGED' | 'BLOCKED';
export interface TeacherNote { source: string; evaluation_id: number; title: string; assessment_date: string | null; max_score: number; score: number | null; status: string; }
export interface PreviewRow {
  officialNumber: string; lastNameAr: string; firstNameAr: string; classLabel: string; classCode: string;
  term: number; officialSubject: string; subjectCode: string; studentId: number | null;
  studentLastName: string | null; studentFirstName: string | null; internalSubject: string | null; className: string | null;
  change: Change; error: string | null; components: PreviewMark[]; observation: string | null; advice: string | null;
  previousRevisionId: number | null; publishedRevisionId: number | null;
  previousComponents: Mark[]; publishedComponents: Mark[]; previousObservation: string | null; previousAdvice: string | null;
  teacherContext: { scope: 'TERM' | 'SCHOOL_YEAR'; from: string | null; to: string | null; notes: TeacherNote[] } | null;
}
export interface GradePreview {
  schoolYearId: number; fileName: string; rowCount: number; pupilCount: number; newCount: number; updatedCount: number;
  unchangedCount: number; blockedCount: number; missingCount: number; absentCount: number; exemptCount: number;
  clearedCount: number; clearedCommentCount: number; duplicateBatchId: number | null; canImport: boolean; previewToken: string | null;
  rows: PreviewRow[]; publicationRequired: boolean; teacherGradesModified: boolean;
}
export interface OfficialRevision {
  id: number; grade_id: number; batch_id: number; student_id: number; subject_id: number; school_year_id: number;
  class_group_id: number; last_name: string; first_name: string; class_name: string; subject_name: string;
  official_number: string; term: number; observation: string | null; advice: string | null;
  current_revision_id: number | null; published_revision_id: number | null; published_at: string | null;
  file_name: string; imported_by: string; imported_at: string; valid_mapping: boolean;
  components: Mark[]; previousComponents: Mark[]; publishedComponents: Mark[];
}
export interface GradeBatch { id: number; file_name: string; row_count: number; imported_by: string; imported_at: string; }
export interface GradeBatchSummary extends GradeBatch { current_count: number; published_count: number; valid_count: number; }
export interface GradeEvent { id: number; action: string; actor: string; affected_count: number; occurred_at: string; }
export interface ParentOfficialResult {
  school_year_id: number; school_year: string; term: number; subject_id: number; subject_name: string; class_name: string;
  published_at: string; published_date: string; observation: string | null; advice: string | null; components: Mark[];
}
export type BatchAction = 'publish' | 'unpublish' | 'restore';
export function markLabel(code: string, label: string): string {
  const names: Record<string, string> = {'01':'Contrôle continu','02':'Travaux pratiques / expression orale','03':'Devoir','05':'Projet','09':'Examen'};
  return names[code] || label || code;
}
export function markValue(score: number | null, max: number, status: string): string {
  if (status === 'ABSENT') return 'Absent';
  if (status === 'EXEMPT') return 'Dispensé';
  if (status === 'MISSING' || score == null) return 'Non renseigné';
  return score + ' / ' + max;
}
export function previewMarks(marks: PreviewMark[]): Mark[] {
  return (marks || []).map(m => ({component_code:m.code,label:m.label,display_order:m.order,max_score:m.maxScore,score:m.score,mark_status:m.status}));
}

export interface PendingGradeFile { id:number; school_year_id:number; file_name:string; row_count:number; imported_by:string; imported_at:string; integrated_batch_id:number|null; }
export interface GradeImportResult { batchId?:number; duplicate:boolean; rowCount?:number; pending?:boolean; pendingId?:number; }

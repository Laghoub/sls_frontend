export interface Page<T> {
  content: T[];
  totalElements: number;
  page: number;
  size: number;
}

export interface ExternalClass {
  id: number;
  class_label: string;
  stream_label: string | null;
  official_code: string | null;
  class_group_id: number | null;
  internal_class_name: string | null;
  students: number;
  associated: number;
  official_identifiers: number;
  valid_associations: number;
}

export interface InternalClass {
  id: number;
  code: string;
  name: string;
  status: string;
  level: string;
  cycle_code: string;
  cycle: string;
}

export type MappingStatus = 'CLASS_UNMAPPED' | 'UNLINKED' | 'ENROLLMENT_MISMATCH'
  | 'BIRTH_MISMATCH' | 'PROVISIONAL_LINK' | 'LINKED';

export interface RosterStudent {
  id: number;
  school_year_id: number;
  external_class_id: number;
  identity_id: number;
  official_number: string | null;
  last_name_ar: string;
  first_name_ar: string;
  birth_date: string | null;
  student_id: number | null;
  student_number: string | null;
  last_name_fr: string | null;
  first_name_fr: string | null;
  internal_birth_date: string | null;
  class_label: string;
  class_group_id: number | null;
  mapping_status: MappingStatus;
  linked_at: string | null;
  linked_by: string | null;
}

export interface StudentCandidate {
  id: number;
  student_number: string;
  last_name: string;
  first_name: string;
  birth_date: string | null;
  other_identity_id: number | null;
  other_official_number: string | null;
  suggestion_score: number;
  birth_match: boolean;
  birth_conflict: boolean;
}

export interface SubjectReference {
  id: number;
  external_class_id: number;
  term: number;
  official_subject_code: string;
  subject_label: string;
  teaching_assignment_id: number | null;
  internal_subject: string | null;
  teacher_last_name: string | null;
  teacher_first_name: string | null;
}

export interface InternalAssignment {
  id: number;
  teacher_id: number;
  subject_id: number;
  subject: string;
  last_name: string;
  first_name: string;
  status: string;
  start_date: string;
  end_date: string | null;
}

export interface PreviewClass {
  label: string;
  stream: string | null;
  officialCode: string | null;
  students: number;
  officialIdentifiers: number;
}

export interface ImportPreview {
  type: 'TXT' | 'XLSX';
  schoolYearId: number;
  classes: PreviewClass[];
  studentCount: number;
  officialIdentifierCount: number;
  missingOfficialIdentifierCount: number;
  subjectReferences: number;
  warnings: string[];
  previewOnly: boolean;
  gradesImported: boolean;
}

export interface ImportEntry {
  id: number;
  school_year_id: number;
  file_name: string;
  sha256: string;
  source_type: 'TXT' | 'XLSX';
  class_count: number;
  student_count: number;
  new_count: number;
  enriched_count: number;
  sheet_count: number;
  imported_by: string;
  imported_at: string;
}

export interface ImportResult {
  duplicate: boolean;
  import: ImportEntry;
  gradesImported: boolean;
  warnings?: string[];
}

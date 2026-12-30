import type { BulletinAnalysis } from './bulletin-analysis.models';
import { Mark, markValue } from './official-grades.models';

export interface BulletinRule { key:string; label:string; coefficient:number|null; included:boolean; blankExempt:boolean; }
export interface BulletinConfiguration {
  profile:string; roundSubject:boolean; includeBonus:boolean; bonusBlankZero:boolean;
  confirmed:boolean; subjects:BulletinRule[]; availableProfiles:string[];
}
export type DispenseChoice='AUTO'|'EXEMPT'|'REQUIRED';
export interface BulletinSubject {
  key:string; subject:string; officialSubject:string|null; coefficient:number|null;
  included:boolean; status:string; exempt:boolean; average:number|null;
  controlContinuous:Mark|null; practicalOrOral:Mark|null; tests:Mark[]; exam:Mark|null;
  components:Mark[]; observation:string|null; advice:string|null; dispenseChoice:DispenseChoice;
}
export interface Bulletin {
  externalClassId:number; schoolYearId:number; schoolYear?:string; className:string; term:number; profile:string;
  coefficientsConfirmed:boolean; complete:boolean; status:string; generalAverage:number|null;
  calculatedAverage?:number|null; partialAverage:number|null; coefficientTotal:number; bonusPoints:number|null;
  missingSubjects:number; subjects:BulletinSubject[];
  analysis?:BulletinAnalysis|null;
}
export interface AdminBulletin extends Bulletin {
  roster_id:number; identity_id:number; student_id:number|null; official_number:string|null;
  last_name_ar:string; first_name_ar:string; last_name:string|null; first_name:string|null;
}
export interface BulletinStatistics {
  id:number; class_label:string; class_name:string|null; cycle_code:string|null;
  studentCount:number; validatedCount:number; incompleteCount:number; average:number|null; passedCount:number;
  subjects:{subject:string; count:number; average:number}[];
}
export function displayMark(mark:Mark|null|undefined):string {
  return mark ? markValue(mark.score,mark.max_score,mark.mark_status) : '—';
}
export function subjectStatus(status:string):string {
  const values:Record<string,string>={CALCULATED:'Calculée',MISSING:'Non renseignée',MISSING_SUBJECT:'Matière manquante',
    MISSING_MARK:'Note manquante',MISSING_TEST_COLUMN:'Devoir manquant',ABSENT:'Absent',EXEMPT:'Dispensée',
    PARTIAL_EXEMPTION:'Dispense partielle',CONFLICT:'À vérifier',UNKNOWN_CYCLE:'Niveau à vérifier',
    DESCRIPTIVE:'Appréciation',BONUS:'Bonus',EXCLUDED:'Non incluse',NOT_INCLUDED:'Non incluse'};
  return values[status]||status;
}
export function bulletinStatus(b:Bulletin):string {
  if(b.profile==='1AP')return 'Évaluation descriptive';
  if(!b.coefficientsConfirmed)return 'Coefficients à confirmer';
  if(!b.complete||b.generalAverage==null)return 'Bulletin incomplet';
  return 'Moyenne disponible';
}
export function profileLabel(p:string):string {
  const labels:Record<string,string>={'1AS-S':'1AS · Sciences et technologie','1AS-L':'1AS · Lettres',
    SE:'Sciences expérimentales',M:'Mathématiques',TM:'Technique mathématique',GE:'Gestion et économie',LP:'Lettres et philosophie',LE:'Langues étrangères'};
  if(labels[p])return labels[p];
  const [level,stream]=p.split('-');return stream?level+' · '+(labels[stream]||stream):p;
}

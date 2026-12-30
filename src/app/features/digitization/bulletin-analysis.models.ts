export type AnalysisBand='PRIORITY'|'CONSOLIDATE'|'STRENGTH'|'NOT_AVAILABLE';
export interface AnalysisSubject {
  key:string; subject:string; subjectAr:string; status:string;
  included:boolean; exempt:boolean; bonus:boolean; coefficient:number|null;
  average:number|null; band:AnalysisBand; controlContinuous:number|null; testsAverage:number|null;
  practicalOrOral:number|null; exam:number|null; examVsContinuous:number|null;
  previousAverage:number|null; change:number|null; pointsTo10:number|null; suggestedTarget:number|null;
  priorityWeight:number|null; possibleGain:number|null; estimatedGeneralGain:number|null;
}
export interface AnalysisHistoryPoint {
  term:number; average:number|null; className:string|null; comparable:boolean;
}
export interface AnalysisSubjectHistory {
  key:string; subject:string; subjectAr:string; points:AnalysisHistoryPoint[];
}
export interface AnalysisRecommendation {
  code:string; priority:'HIGH'|'MEDIUM'|'INFO'|'ENCOURAGEMENT'; subjectKey:string|null;
  title:string; titleAr:string; detail:string; detailAr:string;
}
export interface BulletinAnalysis {
  version:number; status:'COMPLETE'|'PARTIAL'|'DESCRIPTIVE'; scaleMax:number;
  generalAverage:number|null; coefficientsConfirmed:boolean;
  coverage:{expectedSubjects:number;availableSubjects:number;missingSubjects:number;exemptSubjects:number;
    excludedSubjects:number;bonusSubjects:number;descriptiveSubjects:number;rate:number|null};
  subjectScores:AnalysisSubject[]; assessmentComparison:AnalysisSubject[];
  distribution:{band:AnalysisBand;label:string;labelAr:string;count:number}[];
  strengths:AnalysisSubject[]; priorities:AnalysisSubject[]; consolidate:AnalysisSubject[];spread:number|null;
  history:AnalysisHistoryPoint[]; subjectHistory:AnalysisSubjectHistory[];
  progressBySubject:AnalysisSubject[]; declineBySubject:AnalysisSubject[];
  trend:{previousTerm:number|null;comparable:boolean;change:number|null;ambiguousHistory:boolean};
  scenario:{available:boolean;items:AnalysisSubject[];note:string;noteAr:string};
  recommendations:AnalysisRecommendation[];method:string;
}

import { ClassCount, Comment, Counts, Page, SchoolClass, ServiceDefinition } from './excellence.models';

export type SurveyRespondent = ''|'PARENT'|'STUDENT';
export interface SurveyAnalysisFilters {
  cycleCode:string; classId:number|null; teacherId:number|null; subjectId:number|null;
  category:string; respondent:SurveyRespondent;
}
export interface SurveyAssignment {
  class_id:number; class_name:string; cycle_code:string;
  teacher_id:number|null; teacher_name:string|null; subject_id:number|null; subject_name:string|null;
}
export interface SurveyFilterOptions {
  classes:SchoolClass[]; assignments:SurveyAssignment[]; services:ServiceDefinition[];
  categories:ServiceDefinition[]; respondents:ServiceDefinition[]; minimumResponses:number;
}
export interface SurveyAggregate {
  dimension:string; class_id?:number|null; teacher_id?:number|null; subject_id?:number|null;
  cycle_code?:string|null; service_code?:string|null; respondent?:string|null; category?:string|null;
  class_name?:string|null; teacher_name?:string|null; subject_name?:string|null; cycle_name?:string|null;
  responses:number; ratings:number; sufficient:boolean; average:number|null;
  positive_rate:number|null; neutral_rate:number|null; low_rate:number|null;
}
export type SurveyGroup='byClass'|'byCycle'|'byTeacher'|'byTeacherClass'|'bySubject'|'byTeacherSubjectClass'|
  'byService'|'byServiceClass'|'byRespondent'|'byCategory'|'byClassCategory';
export interface SurveyAnalysis extends Record<SurveyGroup,SurveyAggregate[]> {
  campaignId:number; minimumResponses:number; scaleMax:number; category:string;
  participation:Counts; participationByClass:ClassCount[]; overview:SurveyAggregate;
  scoreDistribution:{score:number;ratings:number}[];
  highlights:{strengths:SurveyAggregate[];attention:SurveyAggregate[];note:string};
  method:Record<string,string>;
}
export interface SurveyComment extends Comment {
  class_id?:number; teacher_id?:number|null; subject_id?:number|null; category?:string;
}
export interface SurveyCommentPage extends Page<SurveyComment> {
  byCategory?:{category:string;comments:number}[];
  minimumResponses?:number;
}

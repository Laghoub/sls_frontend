import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { SurveyAnalysis, SurveyAnalysisFilters, SurveyCommentPage, SurveyFilterOptions } from './excellence-survey.models';
import { API_CONFIG } from '../../core/api.config';
import { Campaign, CampaignConfig, PublicStatus, SchoolClass, Question, SurveyForm, SurveyPayload,
 Candidate, Page, VoteCredentials, VoteTeacher, Voter, IssuedCode, SatisfactionStatistics,
 Comment, TeacherRank, VoteResults, Winner, WinnerSelection, PublishedResults, Language, DistinctionKind, CycleCode, TeacherVoteStatus, TeacherParticipationPage, PodiumPosition, SurveyAccessStatus, GeneratedSurveyCode, SurveyAccessGrant } from './excellence.models';

@Injectable({providedIn:'root'})
export class ExcellenceService {
  private http = inject(HttpClient);
  private pub = API_CONFIG.baseUrl + '/excellence/public';
  private teacher = API_CONFIG.baseUrl + '/excellence/teacher';
  private admin = API_CONFIG.baseUrl + '/excellence/admin/campaigns';
  private params(values: Record<string, string | number | boolean | null | undefined>): HttpParams {
    let params = new HttpParams();
    for (const [k,v] of Object.entries(values)) if (v !== '' && v !== null && v !== undefined) params = params.set(k,String(v));
    return params;
  }
  status(){ return this.http.get<PublicStatus>(this.pub+'/status'); }
  surveyAccess(id:number,code:string){ return this.http.post<SurveyAccessGrant>(this.pub+'/'+id+'/survey/access',{code}); }
  private surveyHeaders(token:string){ return {headers:{'X-Excellence-Survey-Token':token}}; }
  publicClasses(id:number,token:string){ return this.http.get<SchoolClass[]>(this.pub+'/'+id+'/classes',this.surveyHeaders(token)); }
  form(id:number,classId:number,token:string){ return this.http.get<SurveyForm>(this.pub+'/'+id+'/form/'+classId,this.surveyHeaders(token)); }
  submit(id:number,payload:SurveyPayload,token:string){ return this.http.post<{accepted:boolean}>(this.pub+'/'+id+'/responses',payload,this.surveyHeaders(token)); }
  search(id:number,credential:VoteCredentials,query:string){ return this.http.post<Candidate[]>(this.pub+'/'+id+'/vote/search',{...credential,query}); }
  vote(id:number,credential:VoteCredentials,candidateId:string,disclosureAccepted:boolean){ return this.http.post<{accepted:boolean}>(this.pub+'/'+id+'/vote',{...credential,candidateId,disclosureAccepted}); }
  publicResults(id:number){ return this.http.get<PublishedResults>(this.pub+'/'+id+'/results'); }
  teacherStatus(){ return this.http.get<TeacherVoteStatus>(this.teacher+'/status'); }
  teacherSearch(id:number,cycleCode:CycleCode,query:string){ return this.http.post<Candidate[]>(this.teacher+'/'+id+'/vote/search',{cycleCode,query}); }
  teacherVote(id:number,cycleCode:CycleCode,candidateId:string,disclosureAccepted:boolean){ return this.http.post<{accepted:boolean}>(this.teacher+'/'+id+'/vote',{cycleCode,candidateId,disclosureAccepted}); }
  teacherParticipation(id:number,cycleCode:string,voted:boolean|null,query:string,page:number,size:number){
    return this.http.get<TeacherParticipationPage>(this.admin+'/'+id+'/teacher-participation',{params:this.params({cycleCode,voted,query,page,size})});
  }
  surveyCodeStatus(id:number){ return this.http.get<SurveyAccessStatus>(this.admin+'/'+id+'/survey-code'); }
  generateSurveyCode(id:number){ return this.http.post<GeneratedSurveyCode>(this.admin+'/'+id+'/survey-code',{}); }
  revokeSurveyCode(id:number){ return this.http.post<SurveyAccessStatus>(this.admin+'/'+id+'/survey-code/revoke',{}); }
  campaigns(){ return this.http.get<Campaign[]>(this.admin); }
  create(config:CampaignConfig){ return this.http.post<{id:number}>(this.admin,config); }
  update(id:number,config:CampaignConfig){ return this.http.put<{id:number}>(this.admin+'/'+id,config); }
  refreshClasses(id:number){ return this.http.post<{classes:number;questions:number}>(this.admin+'/'+id+'/refresh-classes',{}); }
  classes(id:number){ return this.http.get<SchoolClass[]>(this.admin+'/'+id+'/classes'); }
  questions(id:number,classId:number){ return this.http.get<Question[]>(this.admin+'/'+id+'/classes/'+classId+'/questions'); }
  open(id:number){ return this.http.post<unknown>(this.admin+'/'+id+'/open',{}); }
  close(id:number){ return this.http.post<unknown>(this.admin+'/'+id+'/close',{}); }
  importRoster(id:number,cycleCode:CycleCode,content:string){ return this.http.post<{inserted:number;skipped:number;pendingReview:number}>(this.admin+'/'+id+'/candidates/import',{cycleCode,content}); }
  candidates(id:number,cycleCode:string,query:string,reviewOnly:boolean,page:number,size:number){
    return this.http.get<Page<Candidate>>(this.admin+'/'+id+'/candidates',{params:this.params({cycleCode,query,reviewOnly,page,size})});
  }
  review(id:number,candidateId:string,active:boolean){ return this.http.post<{updated:number}>(this.admin+'/'+id+'/candidates/review',[{candidateId,active}]); }
  teachers(id:number){ return this.http.get<VoteTeacher[]>(this.admin+'/'+id+'/teachers'); }
  voters(id:number){ return this.http.get<Voter[]>(this.admin+'/'+id+'/voters'); }
  codes(id:number,requests:{teacherId:number;cycleCode:CycleCode;replaceExisting:boolean}[]){ return this.http.post<IssuedCode[]>(this.admin+'/'+id+'/codes',requests); }
  revoke(id:number,teacherId:number){ return this.http.post<void>(this.admin+'/'+id+'/voters/'+teacherId+'/revoke',{}); }
  statistics(id:number,cycleCode:string,classId:number|null){ return this.http.get<SatisfactionStatistics>(this.admin+'/'+id+'/statistics',{params:this.params({cycleCode,classId})}); }
  comments(id:number,cycleCode:string,classId:number|null,page:number,size:number,filters?:Pick<SurveyAnalysisFilters,'teacherId'|'subjectId'|'category'> & {search?:string}){
    return this.http.get<SurveyCommentPage>(this.admin+'/'+id+'/comments',{params:this.params({cycleCode,classId,page,size,...filters})});
  }
  surveyFilters(id:number){ return this.http.get<SurveyFilterOptions>(this.admin+'/'+id+'/survey-analysis/filters'); }
  surveyAnalysis(id:number,filters:SurveyAnalysisFilters){ return this.http.get<SurveyAnalysis>(this.admin+'/'+id+'/survey-analysis',{params:this.params({...filters})}); }
  surveyAnalysisPdf(id:number,filters:SurveyAnalysisFilters){
    return this.http.get(this.admin+'/'+id+'/survey-analysis/pdf',{params:this.params({...filters}),responseType:'blob'});
  }
  surveyCommentsPdf(id:number,filters:Omit<SurveyAnalysisFilters,'respondent'> & {search?:string}){
    const {cycleCode,classId,teacherId,subjectId,category,search}=filters;
    return this.http.get(this.admin+'/'+id+'/comments/pdf',{params:this.params({cycleCode,classId,teacherId,subjectId,category,search}),responseType:'blob'});
  }
  teacherRanking(id:number){ return this.http.get<TeacherRank[]>(this.admin+'/'+id+'/teacher-ranking'); }
  voteResults(id:number){ return this.http.get<VoteResults>(this.admin+'/'+id+'/vote-results'); }
  winners(id:number){ return this.http.get<Winner[]>(this.admin+'/'+id+'/winners'); }
  publish(id:number,selections:WinnerSelection[]){ return this.http.post<PublicStatus>(this.admin+'/'+id+'/publish',selections); }
  certificate(id:number,kind:DistinctionKind,cycleCode:CycleCode,language:Language,position:PodiumPosition=1){ return this.http.get(this.admin+'/'+id+'/certificate',{params:this.params({kind,cycleCode,language,position}),responseType:'blob'}); }
}

import { AuthService } from '../../core/config/auth/services/auth.service';
import { hasAdministrativePermission, canExportSurvey } from '../../core/admin-module-access';
import { Component, Input, OnChanges, OnDestroy, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { downloadPdf } from '../../shared/download-pdf';
import { ExcellenceService } from './excellence.service';
import { CYCLES, cycleName, SERVICE_LABELS, TeacherParticipationOverview } from './excellence.models';
import { SurveyAggregate, SurveyAnalysis, SurveyAnalysisFilters, SurveyCommentPage, SurveyFilterOptions, SurveyGroup } from './excellence-survey.models';

const initialFilters=():SurveyAnalysisFilters=>({cycleCode:'',classId:null,teacherId:null,subjectId:null,category:'ALL',respondent:''});
const emptyComments=():SurveyCommentPage=>({content:[],totalElements:0,page:0,size:15});
const GROUPS:{key:SurveyGroup;label:string}[]=[
  {key:'byClass',label:'Par classe'},{key:'byTeacher',label:'Par enseignant'},
  {key:'byTeacherClass',label:'Enseignant et classe'},{key:'bySubject',label:'Par matière'},
  {key:'byTeacherSubjectClass',label:'Enseignant, matière et classe'},
  {key:'byCycle',label:'Par cycle'},{key:'byService',label:'Par service'},
  {key:'byServiceClass',label:'Service et classe'},{key:'byRespondent',label:'Parents / élèves'},
  {key:'byCategory',label:'Enseignement / services'},{key:'byClassCategory',label:'Classe et catégorie'}
];

@Component({
  selector:'app-excellence-survey-dashboard',standalone:true,imports:[CommonModule,FormsModule,RouterLink],
  templateUrl:'./excellence-survey-dashboard.component.html',styleUrl:'./excellence-survey-dashboard.component.scss'
})
export class ExcellenceSurveyDashboardComponent implements OnChanges,OnDestroy {
  @Input() campaignId!:number;
  @Input() minimumResponses=5;
  @Input() mode:'analysis'|'comments'='analysis';
  @Input() refreshKey=0;
  private api=inject(ExcellenceService);
  private auth=inject(AuthService);
  get mayExport(){return canExportSurvey(this.auth,this.mode);}
  get canViewParticipation(){return hasAdministrativePermission(this.auth,'EXCELLENCE_PARTICIPATION_CONSULTER');}
  private referencesRequest?:Subscription;
  private dataRequest?:Subscription;
  private voteRequest?:Subscription;
  private exportRequest?:Subscription;
  private exportGeneration=0;
  exporting=false;
  exportError='';
  private referencesGeneration=0;
  private dataGeneration=0;
  private voteGeneration=0;
  readonly cycles=CYCLES.filter(c=>c.code!=='ALL');
  readonly groups=GROUPS;
  readonly pageSize=15;
  references:SurveyFilterOptions|null=null;
  referenceBusy=false; busy=false; error=''; referenceError='';
  analysis:SurveyAnalysis|null=null;
  comments:SurveyCommentPage=emptyComments();
  vote:TeacherParticipationOverview|null=null;
  voteLoading=false;voteUnavailable=false;
  draft=initialFilters();
  applied=initialFilters();
  search='';appliedSearch='';
  group:SurveyGroup='byClass';
  sort:'name'|'scoreDesc'|'scoreAsc'|'responses'='name';
  groupQuery='';
  page=0;
  groupPage=0;
  participationPage=0;

  ngOnChanges(changes:SimpleChanges){
    if(changes['campaignId']||changes['mode']){
      this.draft=initialFilters();this.applied=initialFilters();this.search='';this.appliedSearch='';
      this.group='byClass';this.sort='name';this.groupQuery='';this.page=0;this.groupPage=0;this.participationPage=0;
      this.references=null;this.analysis=null;this.comments=emptyComments();this.vote=null;
    }
    this.reloadReferences();
  }
  ngOnDestroy(){
    this.invalidateExport();
    ++this.referencesGeneration;++this.dataGeneration;++this.voteGeneration;
    this.referencesRequest?.unsubscribe();this.dataRequest?.unsubscribe();this.voteRequest?.unsubscribe();
  }
  reloadReferences(){
    const generation=++this.referencesGeneration;
    this.referencesRequest?.unsubscribe();this.invalidateData();
    this.referenceBusy=true;this.referenceError='';this.error='';
    this.analysis=null;this.comments=emptyComments();this.vote=null;
    this.referencesRequest=this.api.surveyFilters(this.campaignId).subscribe({
      next:r=>{
        if(generation!==this.referencesGeneration)return;
        this.references=r;this.referenceBusy=false;
        this.sanitizeFilters();this.apply();
        if(this.mode==='analysis'&&this.canViewParticipation)this.loadVote();
      },
      error:()=>{if(generation!==this.referencesGeneration)return;this.referenceBusy=false;this.referenceError='Impossible de charger les filtres de la campagne. Vérifiez que le nouveau backend est déployé, puis réessayez.';}
    });
  }
  private invalidateData(){
    this.invalidateExport();
    ++this.dataGeneration;++this.voteGeneration;this.dataRequest?.unsubscribe();this.voteRequest?.unsubscribe();
    this.busy=false;this.voteLoading=false;this.voteUnavailable=false;
  }
  get classes(){return (this.references?.classes??[]).filter(c=>!this.draft.cycleCode||c.cycle_code===this.draft.cycleCode);}
  get teachingAllowed(){return this.draft.category==='ALL'||this.draft.category==='TEACHING';}
  private assignmentOptions(kind:'teacher'|'subject'){
    if(!this.teachingAllowed)return [];
    const map=new Map<number,string>();
    for(const a of this.references?.assignments??[]){
      if(this.draft.cycleCode&&a.cycle_code!==this.draft.cycleCode)continue;
      if(this.draft.classId!==null&&a.class_id!==this.draft.classId)continue;
      if(kind==='teacher'&&this.draft.subjectId!==null&&a.subject_id!==this.draft.subjectId)continue;
      if(kind==='subject'&&this.draft.teacherId!==null&&a.teacher_id!==this.draft.teacherId)continue;
      const id=kind==='teacher'?a.teacher_id:a.subject_id;
      const name=kind==='teacher'?a.teacher_name:a.subject_name;
      if(id!=null)map.set(id,name||('#'+id));
    }
    return Array.from(map,([id,label])=>({id,label})).sort((a,b)=>a.label.localeCompare(b.label,'fr'));
  }
  get teachers(){return this.assignmentOptions('teacher');}
  get subjects(){return this.assignmentOptions('subject');}
  changeScope(){this.sanitizeFilters();}
  changeCategory(){
    if(this.draft.category!=='TEACHING'){this.draft.teacherId=null;this.draft.subjectId=null;}
    this.sanitizeFilters();
  }
  changeAssignment(){
    if(this.draft.teacherId!==null||this.draft.subjectId!==null)this.draft.category='TEACHING';
    this.sanitizeFilters();
  }
  private sanitizeFilters(){
    if(this.draft.cycleCode&&!this.cycles.some(c=>c.code===this.draft.cycleCode))this.draft.cycleCode='';
    if(this.draft.classId!==null&&!this.classes.some(c=>c.class_id===this.draft.classId))this.draft.classId=null;
    if(this.draft.teacherId!==null&&!this.teachers.some(t=>t.id===this.draft.teacherId))this.draft.teacherId=null;
    if(this.draft.subjectId!==null&&!this.subjects.some(t=>t.id===this.draft.subjectId))this.draft.subjectId=null;
    if(this.draft.teacherId!==null||this.draft.subjectId!==null)this.draft.category='TEACHING';
    if(this.mode==='comments')this.draft.respondent='';
  }
  get pendingFilters(){return JSON.stringify(this.draft)!==JSON.stringify(this.applied)||(this.mode==='comments'&&this.search.trim()!==this.appliedSearch);}
  reset(){this.draft=initialFilters();this.search='';this.group='byClass';this.groupQuery='';this.apply();}
  apply(){
    if(!this.references)return;
    this.sanitizeFilters();
    this.applied={...this.draft};this.appliedSearch=this.mode==='comments'?this.search.trim().slice(0,120):'';
    this.page=0;this.groupPage=0;this.participationPage=0;
    this.loadData();
  }
  private loadVote(){
    const generation=++this.voteGeneration;this.voteRequest?.unsubscribe();this.voteLoading=true;this.voteUnavailable=false;
    // The existing named vote-monitoring feature stays independent of anonymous survey filters.
    this.voteRequest=this.api.teacherParticipation(this.campaignId,'',null,'',0,1).subscribe({
      next:r=>{if(generation!==this.voteGeneration)return;this.vote=r.overview;this.voteLoading=false;},
      error:()=>{if(generation!==this.voteGeneration)return;this.voteLoading=false;this.voteUnavailable=true;}
    });
  }
  private loadData(){
    this.invalidateExport();
    const generation=++this.dataGeneration;this.dataRequest?.unsubscribe();
    this.busy=true;this.error='';
    this.analysis=null;this.comments=emptyComments();
    if(this.mode==='analysis'){
      this.dataRequest=this.api.surveyAnalysis(this.campaignId,this.applied).subscribe({
        next:r=>{if(generation!==this.dataGeneration)return;this.analysis=r;this.busy=false;
          if(!r[this.group]?.length){const next=GROUPS.find(g=>r[g.key]?.length);if(next)this.group=next.key;}
        },
        error:()=>this.dataError(generation)
      });
    }else{
      const {cycleCode,classId,teacherId,subjectId,category}=this.applied;
      this.dataRequest=this.api.comments(this.campaignId,cycleCode,classId,this.page,this.pageSize,{teacherId,subjectId,category,search:this.appliedSearch}).subscribe({
        next:r=>{if(generation!==this.dataGeneration)return;this.comments=r;this.busy=false;
          if(this.page>0&&!r.content.length){this.page=Math.max(0,Math.ceil(r.totalElements/this.pageSize)-1);this.loadData();}
        },
        error:()=>this.dataError(generation)
      });
    }
  }
  private invalidateExport(){
    ++this.exportGeneration;
    this.exportRequest?.unsubscribe();
    this.exporting=false;this.exportError='';
  }
  get canExport(){
    return this.mayExport&&!!this.references&&!this.referenceBusy&&!this.referenceError&&!this.busy&&!this.error&&!this.pendingFilters&&!this.exporting
      &&(this.mode==='comments'||this.analysis!==null);
  }
  exportPdf(){
    if(!this.canExport)return;
    const generation=++this.exportGeneration;
    const id=this.campaignId,mode=this.mode;
    const f={...this.applied};
    const request=mode==='analysis'
      ?this.api.surveyAnalysisPdf(id,f)
      :this.api.surveyCommentsPdf(id,{cycleCode:f.cycleCode,classId:f.classId,teacherId:f.teacherId,subjectId:f.subjectId,category:f.category,search:this.appliedSearch});
    this.exporting=true;this.exportError='';
    this.exportRequest=request.subscribe({
      next:blob=>{
        if(generation!==this.exportGeneration)return;
        this.exporting=false;
        if(!blob.size||blob.type!=='application/pdf'){
          this.exportError='Le serveur n’a pas retourné un document PDF valide.';return;
        }
        try{downloadPdf(blob,(mode==='analysis'?'statistiques-enquete-':'commentaires-enquete-')+id+'.pdf');}
        catch{this.exportError='Le téléchargement a échoué. Vérifiez les autorisations du navigateur et réessayez.';}
      },
      error:()=>{if(generation!==this.exportGeneration)return;this.exporting=false;this.exportError='Impossible de télécharger le PDF. Vérifiez que le nouveau backend est démarré, puis réessayez.';}
    });
  }
  private dataError(generation:number){if(generation!==this.dataGeneration)return;this.busy=false;this.error='Impossible de charger les résultats. Veuillez réessayer.';}
  retry(){this.loadData();}
  changePage(delta:number){
    const p=this.page+delta;
    if(p<0||p*this.pageSize>=this.comments.totalElements||this.busy)return;
    this.page=p;this.loadData();
  }
  cycleLabel(code:string|null|undefined){return code?cycleName(code):'—';}
  categoryLabel(code:string|null|undefined){
    if(!code)return '—';
    return this.references?.categories.find(c=>c.code===code)?.labelFr||SERVICE_LABELS[code]||code;
  }
  respondentLabel(code:string|null|undefined){return code==='PARENT'?'Parents':code==='STUDENT'?'Élèves':'—';}
  rowLabel(row:SurveyAggregate){
    switch(row.dimension){
      case 'CLASS':return row.class_name||'Classe';
      case 'CYCLE':return this.cycleLabel(row.cycle_code);
      case 'TEACHER':return row.teacher_name||'Enseignant';
      case 'TEACHER_CLASS':return [row.teacher_name,row.class_name].filter(Boolean).join(' · ');
      case 'SUBJECT':return row.subject_name||'Matière';
      case 'TEACHER_SUBJECT_CLASS':return [row.teacher_name,row.subject_name,row.class_name].filter(Boolean).join(' · ');
      case 'SERVICE':return this.categoryLabel(row.service_code);
      case 'SERVICE_CLASS':return [this.categoryLabel(row.service_code),row.class_name].filter(Boolean).join(' · ');
      case 'RESPONDENT':return this.respondentLabel(row.respondent);
      case 'CATEGORY':return this.categoryLabel(row.category);
      case 'CLASS_CATEGORY':return [row.class_name,this.categoryLabel(row.category)].filter(Boolean).join(' · ');
      default:return 'Ensemble';
    }
  }
  get groupRows(){
    const q=this.groupQuery.trim().toLocaleLowerCase();
    const rows=(this.analysis?.[this.group]??[]).filter(r=>!q||this.rowLabel(r).toLocaleLowerCase().includes(q));
    const byName=(a:SurveyAggregate,b:SurveyAggregate)=>this.rowLabel(a).localeCompare(this.rowLabel(b),'fr');
    return rows.sort((a,b)=>{
      if(this.sort==='responses')return b.responses-a.responses||byName(a,b);
      if(this.sort==='scoreAsc'||this.sort==='scoreDesc'){
        const av=this.visibleAverage(a),bv=this.visibleAverage(b);
        if(av===null||bv===null)return av===bv?byName(a,b):av===null?1:-1;
        return (this.sort==='scoreAsc'?av-bv:bv-av)||byName(a,b);
      }
      return byName(a,b);
    });
  }
  get groupPages(){return Math.max(1,Math.ceil(this.groupRows.length/this.pageSize));}
  get groupVisible(){return this.groupRows.slice(this.groupPage*this.pageSize,(this.groupPage+1)*this.pageSize);}
  get participationPages(){return Math.max(1,Math.ceil((this.analysis?.participationByClass.length??0)/this.pageSize));}
  get participationVisible(){return (this.analysis?.participationByClass??[]).slice(this.participationPage*this.pageSize,(this.participationPage+1)*this.pageSize);}
  get distributionMax(){return Math.max(1,...(this.analysis?.scoreDistribution??[]).map(r=>r.ratings));}
  get groupLabel(){return GROUPS.find(g=>g.key===this.group)?.label??'';}
  get appliedLabel(){
    const f=this.applied;
    const c=this.references?.classes.find(x=>x.class_id===f.classId);
    const t=this.references?.assignments.find(x=>x.teacher_id===f.teacherId);
    const s=this.references?.assignments.find(x=>x.subject_id===f.subjectId);
    return [f.cycleCode?this.cycleLabel(f.cycleCode):'Tous cycles',c?.class_name,t?.teacher_name,s?.subject_name,
      this.categoryLabel(f.category),f.respondent?this.respondentLabel(f.respondent):null,this.appliedSearch?'« '+this.appliedSearch+' »':null].filter(Boolean).join(' · ');
  }
  visibleAverage(r:SurveyAggregate){return r.sufficient&&r.average!=null?r.average:null;}
  percent(v:number|null,max=100){return v==null?0:Math.min(100,Math.max(0,100*v/max));}
  scoreClass(value:number|null){return value===null?'masked':value>=8?'high':value>5?'medium':'low';}
  drill(row:SurveyAggregate){
    this.draft={...this.applied};
    if(row.cycle_code)this.draft.cycleCode=row.cycle_code;
    if(row.class_id!=null)this.draft.classId=row.class_id;
    if(row.teacher_id!=null)this.draft.teacherId=row.teacher_id;
    if(row.subject_id!=null)this.draft.subjectId=row.subject_id;
    if(row.service_code){this.draft.category=row.service_code;this.draft.teacherId=null;this.draft.subjectId=null;}
    else if(row.category)this.draft.category=row.category;
    if(row.respondent==='PARENT'||row.respondent==='STUDENT')this.draft.respondent=row.respondent;
    this.changeAssignment();this.groupQuery='';this.apply();
  }
}

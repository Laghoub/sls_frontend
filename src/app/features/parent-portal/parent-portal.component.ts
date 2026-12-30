import { ParentOfficialGradesComponent } from './parent-official-grades.component';
import { PaginatedTableDirective } from '../../shared/directives/paginated-table.directive';
import { CanteenService, CanteenMenu } from '../canteen/canteen.service';
import {AssessmentPlanningService,PortalAssessment} from '../assessment-planning/assessment-planning.service';
import {AppointmentsComponent} from '../appointments/appointments.component';
import {CommonModule} from '@angular/common';import {Component,inject,signal} from '@angular/core';import {FormsModule} from '@angular/forms';import {finalize,forkJoin} from 'rxjs';import {HttpClient} from '@angular/common/http';import {API_CONFIG} from '../../core/api.config';
import {ParentTermReportAvailability,TermEvaluationsService,TermReportLanguage} from '../term-evaluations/term-evaluations.service';import {ParentPortalService,Child,Dashboard} from './parent-portal.service';
@Component({selector:'app-parent-portal',standalone:true,imports: [PaginatedTableDirective, CommonModule,FormsModule,AppointmentsComponent,ParentOfficialGradesComponent],templateUrl:'./parent-portal.component.html',styleUrl:'./parent-portal.component.scss'})
export class ParentPortalComponent{private canteenApi=inject(CanteenService);canteen=signal<CanteenMenu|null>(null);canteenLoading=signal(false);canteenError=signal('');private planningApi=inject(AssessmentPlanningService);planning=signal<PortalAssessment[]>([]);planningLoading=signal(false);planningError=signal('');private api=inject(ParentPortalService);private http=inject(HttpClient);private termApi=inject(TermEvaluationsService);termReports=signal<ParentTermReportAvailability[]>([]);termLoading=signal(false);termError=signal('');termDownload=signal<{id:number;lang:TermReportLanguage}|null>(null);private termRequest=0;me=signal<any>(null);dash=signal<Dashboard|null>(null);children=signal<Child[]>([]);selectedId:number|null=null;tab='home';mobileMenuOpen=false;finance=signal<any>(null);charges=signal<any[]>([]);payments=signal<any[]>([]);attendance=signal<any[]>([]);timetable=signal<any[]>([]);exercises=signal<any[]>([]);loading=signal(true);error=signal('');constructor(){forkJoin({me:this.api.me(),d:this.api.dashboard(),c:this.api.children(),p:this.api.payments()}).subscribe({next:r=>{this.me.set(r.me);this.dash.set(r.d);this.children.set(r.c||[]);this.payments.set(r.p||[]);if(r.c?.length){this.selectedId=r.c[0].studentId;this.loadChild()}this.loading.set(false)},error:e=>{this.error.set(this.msg(e));this.loading.set(false)}})}get child(){return this.children().find(x=>x.studentId===this.selectedId)||null}select(){this.termRequest++;this.termReports.set([]);this.termLoading.set(false);this.termError.set('');this.loadChild();if(this.tab==='term')this.loadTermReports()}
loadTermReports(){
  const studentId=this.selectedId;
  const request=++this.termRequest;
  this.termReports.set([]);this.termError.set('');
  if(!studentId){this.termLoading.set(false);return;}
  this.termLoading.set(true);
  this.termApi.parentAvailability(studentId).subscribe({
    next:reports=>{if(request!==this.termRequest||studentId!==this.selectedId)return;this.termReports.set(reports||[]);this.termLoading.set(false);},
    error:e=>{if(request!==this.termRequest||studentId!==this.selectedId)return;this.termLoading.set(false);this.termError.set(this.msg(e));}
  });
}
isTermDownloading(report:ParentTermReportAvailability,lang:TermReportLanguage):boolean{
  const active=this.termDownload();
  return active!==null&&active.id===Number(report.report_id)&&active.lang===lang;
}
downloadTermReport(report:ParentTermReportAvailability,lang:TermReportLanguage='fr'){
  if(report.status!=='AVAILABLE'||!report.report_id||this.termDownload()||!this.selectedId)return;
  const id=Number(report.report_id),studentId=this.selectedId;
  if(!Number.isSafeInteger(id)||id<=0)return;
  this.termError.set('');
  this.termDownload.set({id,lang});
  this.termApi.parentReportPdf(id,lang).pipe(finalize(()=>this.termDownload.set(null))).subscribe({
    next:blob=>{
      // Capture the child and language when the request starts, even if the user
      // changes child while a large report is being generated.
      if(!blob.size){if(this.selectedId===studentId)this.termError.set('Le PDF reçu est vide. Veuillez réessayer.');return;}
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;
      link.download=`rapport-trimestriel-${studentId}-${report.trimester||'rapport'}-${lang}.pdf`;
      try{document.body.appendChild(link);link.click();}
      finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
    },
    error:e=>{
      if(this.selectedId!==studentId)return;
      this.termError.set(e?.status===404?'Ce rapport n’est pas disponible.':e?.status===403?'Vous n’êtes pas autorisé à télécharger ce rapport.':'Le téléchargement du PDF a échoué. Veuillez réessayer.');
    }
  });
}
readonly portalTabs=[{id:'home',label:'Accueil',icon:'⌂'},{id:'timetable',label:'Emploi du temps',icon:'▦'},{id:'planning',label:'Devoirs et examens',icon:'✎'},{id:'grades',label:'Évaluations et notes',icon:'▥'},{id:'exercises',label:'Exercices',icon:'▤'},{id:'term',label:'Bilans trimestriels',icon:'▣'},{id:'attendance',label:'Assiduité',icon:'✓'},{id:'appointments',label:'Rendez-vous enseignants',icon:'♧'},{id:'overview',label:'Situation financière',icon:'◈'},{id:'payments',label:'Paiements',icon:'◉'},{id:'canteen',label:'Menu de la cantine',icon:'🍽'}];
get activeTabLabel(){return this.portalTabs.find(t=>t.id===this.tab)?.label||'Accueil'}
readonly schoolDays=[{name:'Dimanche',keys:['SUNDAY','DIMANCHE','0','7']},{name:'Lundi',keys:['MONDAY','LUNDI','1']},{name:'Mardi',keys:['TUESDAY','MARDI','2']},{name:'Mercredi',keys:['WEDNESDAY','MERCREDI','3']},{name:'Jeudi',keys:['THURSDAY','JEUDI','4']}];
private dayKey(value:unknown):string{return String(value??'').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
get timetableDays(){return this.schoolDays.map(day=>({name:day.name,lessons:this.timetable().filter(row=>day.keys.includes(this.dayKey(row.dayOfWeek))).sort((a,b)=>String(a.startTime??'').localeCompare(String(b.startTime??'')))}));} 
get childPlanning(){return this.planning().filter(x=>x.student_id===this.selectedId).sort((a,b)=>a.assessment_date.localeCompare(b.assessment_date))}
get upcomingPlanning(){const today=new Date().toISOString().slice(0,10);return this.childPlanning.filter(x=>x.assessment_date>=today).slice(0,5)}
loadPlanning(){if(!this.selectedId)return;const id=this.selectedId;this.planningLoading.set(true);this.planningError.set('');
this.planningApi.parent().subscribe({next:items=>{if(this.selectedId!==id)return;this.planning.set(items||[]);this.planningLoading.set(false)},error:()=>{if(this.selectedId!==id)return;this.planningLoading.set(false);this.planningError.set('Impossible de charger les devoirs et examens publiés.')}})}
showTab(t:string){this.tab=t;this.mobileMenuOpen=false;if(t==='term')this.loadTermReports();if(t==='planning')this.loadPlanning();if(t==='canteen')this.loadCanteen()}
loadCanteen(){this.canteenLoading.set(true);this.canteenError.set('');this.canteenApi.current().subscribe({next:m=>{this.canteen.set(m);this.canteenLoading.set(false)},error:()=>{this.canteenLoading.set(false);this.canteenError.set('Impossible de charger le menu de la cantine.')}})}
loadChild(){if(!this.selectedId)return;this.loadPlanning();this.api.timetable(this.selectedId).subscribe({next:v=>this.timetable.set(v||[]),error:()=>this.timetable.set([])});
this.api.attendance(this.selectedId).subscribe({next:v=>this.attendance.set(v||[]),error:()=>this.attendance.set([])});
this.api.exercises(this.selectedId).subscribe({next:v=>this.exercises.set(v||[]),error:()=>this.exercises.set([])});
this.api.finance(this.selectedId).subscribe({next:v=>this.finance.set(v),error:()=>this.finance.set(null)});
this.api.charges(this.selectedId).subscribe({next:v=>this.charges.set(v||[]),error:()=>this.charges.set([])});
}money(v:any){return new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(Number(v||0))+' DA'}private msg(e:any){return e?.error?.message||e?.error?.detail||"Impossible de charger l'espace parent."}}

import { AuthService } from '../../core/config/auth/services/auth.service';
import { hasAdministrativePermission } from '../../core/admin-module-access';
import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_CONFIG } from '../../core/api.config';
import { ExternalClass } from './digitization.models';
interface Result<T> { content:T[]; totalElements:number; page:number; size:number; counts?:Record<string,number>; }
interface Row { automatic_profile:boolean; class_group_id:number|null; last_name:string|null; first_name:string|null; roster_id:number; last_name_ar:string; first_name_ar:string; official_number:string|null; class_label:string; class_name:string|null; regularization_status:string; student_id:number|null; student_number:string|null; birth_date:string|null; registration_status:string|null; provisional_active:boolean|null; enrollment_id:number|null; }
interface Candidate { id:number; last_name:string; first_name:string; student_number:string; birth_date:string|null; candidate_status:string; eligible:boolean; suggestion_score:number; }
interface EventRow { event_type:string; actor:string; reason:string|null; created_at:string; }
@Component({selector:'app-regularization',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./regularization.component.html',styleUrls:['./digitization-admin.component.scss','./regularization.component.scss']})
export class RegularizationComponent implements OnInit {
 @Input({required:true}) year!:number;
 @Input() groups:ExternalClass[]=[];
 private auth=inject(AuthService);
 get canManage(){return hasAdministrativePermission(this.auth,'NUMERISATION_REGULARISATION_GERER');}
 private http=inject(HttpClient); private base=API_CONFIG.baseUrl+'/digitization/admin';
 labels:Record<string,string>={CLASS_UNMAPPED:'Classe non associée',MATRICULE_MISSING:'Matricule manquant',UNLINKED:'À associer',CONFLICT:'Conflit',REGULARIZED:'Régularisé',WITHDRAWN:'Retiré',PROVISIONAL:'Provisoire actif',LINKED_PENDING:'Associé, à activer'};
 states=Object.keys(this.labels); counts:Record<string,number>={}; rows:Row[]=[]; total=0; page=0; size=15; q=''; status=''; group:number|null=null;
 selected:Row|null=null; candidates:Candidate[]=[]; candidateTotal=0; candidatePage=0; candidateQ=''; candidateId:number|null=null; searched=false;
 history:EventRow[]=[]; historyTotal=0; historyPage=0; lastName=''; firstName=''; reason=''; noExisting=false; confirmed=false; busy=false; error=''; success='';
 ngOnInit(){void this.load();}
 get canReviewCandidates(){const r=this.selected;return !!r && (['UNLINKED','LINKED_PENDING','WITHDRAWN'].includes(r.regularization_status) || (r.automatic_profile && r.class_group_id!==null && ['PROVISIONAL','MATRICULE_MISSING'].includes(r.regularization_status)));}
 get canActivate(){return this.canManage&&this.canReviewCandidates;}
 get canConfirmCandidate(){return this.candidates.some(c=>c.id===this.candidateId && c.eligible && (!this.selected?.automatic_profile || this.selected.regularization_status==='WITHDRAWN' || c.id!==this.selected.student_id));}
 candidateLabel(c:Candidate){const labels:Record<string,string>={ELIGIBLE_FINAL:'Dossier scolarisé',ELIGIBLE_PROVISIONAL:'Dossier compatible',BIRTH_CONFLICT:'Date de naissance différente',OTHER_IDENTITY:'Autre identité officielle',OTHER_CLASS:'Autre classe',OTHER_PROVISIONAL:'Autre inscription provisoire',REGISTRATION_CONFLICT:'Dossier administratif incompatible',INACTIVE_STUDENT:'Élève inactif',INACTIVE_ENROLLMENT:'Inscription inactive',ROSTER_ALREADY_LINKED:'Déjà associé'};return labels[c.candidate_status]||c.candidate_status;}

 private url(id:number, suffix=''){return this.base+'/regularization/'+id+suffix;}
 private params(page:number,q=''){return new HttpParams().set('page',page).set('size',this.size).set('q',q.trim());}
 private async run(fn:()=>Promise<void>){if(this.busy)return;this.busy=true;this.error='';try{await fn();}catch(e:any){this.error=e?.error?.message || e?.message || 'Une erreur est survenue.';}finally{this.busy=false;}}
 private async list(){let params=this.params(this.page,this.q);if(this.status)params=params.set('status',this.status);if(this.group!==null)params=params.set('externalClassId',this.group);const r=await firstValueFrom(this.http.get<Result<Row>>(this.base+'/years/'+this.year+'/regularization',{params}));this.rows=r.content;this.total=r.totalElements;this.counts=r.counts||{};}
 load(reset=false){return this.run(async()=>{if(reset)this.page=0;this.selected=null;await this.list();});}
 move(delta:number){this.page+=delta;return this.load();}
 open(row:Row){return this.run(async()=>{this.selected=null;this.success='';this.candidates=[];this.candidateTotal=0;this.history=[];this.candidatePage=0;this.historyPage=0;this.candidateQ='';this.candidateId=null;this.searched=false;this.confirmed=false;this.noExisting=false;this.reason='';this.selected=await firstValueFrom(this.http.get<Row>(this.url(row.roster_id)));this.lastName=this.selected.last_name_ar;this.firstName=this.selected.first_name_ar;await this.readHistory();if(this.canReviewCandidates)await this.readCandidates();});}
 private async readCandidates(){if(!this.selected)return;this.searched=false;this.noExisting=false;this.candidateId=null;const r=await firstValueFrom(this.http.get<Result<Candidate>>(this.url(this.selected.roster_id,'/candidates'),{params:this.params(this.candidatePage,this.candidateQ)}));this.candidates=r.content;this.candidateTotal=r.totalElements;this.searched=true;}
 searchCandidates(reset=true){return this.run(async()=>{if(reset)this.candidatePage=0;await this.readCandidates();});}
 candidateMove(delta:number){this.candidatePage+=delta;return this.searchCandidates(false);}
 private async readHistory(){if(!this.selected)return;const r=await firstValueFrom(this.http.get<Result<EventRow>>(this.url(this.selected.roster_id,'/history'),{params:this.params(this.historyPage)}));this.history=r.content;this.historyTotal=r.totalElements;}
 historyMove(delta:number){return this.run(async()=>{this.historyPage+=delta;await this.readHistory();});}
 action(kind:'activate'|'create'|'withdraw'){if(!this.canManage)return;return this.run(async()=>{if(!this.selected||!this.confirmed)return;let body:object;if(kind==='activate'){if(!this.canActivate||!this.canConfirmCandidate)return;if(this.selected.automatic_profile&&this.candidateId!==this.selected.student_id&&!window.confirm('Rapprocher le profil provisoire avec ce dossier existant ? Les notes et présences seront transférées sans écrasement. En cas de conflit, le rapprochement sera refusé.'))return;body={studentId:this.candidateId,confirmed:true};}else if(kind==='create'){if(!this.canActivate||this.selected.student_id!==null||!this.searched||!this.noExisting||!this.lastName.trim()||!this.firstName.trim())return;body={lastName:this.lastName,firstName:this.firstName,confirmed:true,confirmedNoExistingStudent:true};}else{if(!this.selected.provisional_active||this.selected.enrollment_id!==null||!this.reason.trim())return;body={reason:this.reason.trim(),confirmed:true};}this.selected=await firstValueFrom(this.http.post<Row>(this.url(this.selected.roster_id,'/'+kind),body));this.confirmed=false;this.noExisting=false;this.candidateId=null;this.success=kind==='activate'?'Rapprochement ou activation enregistré. Vérifiez le statut du dossier administratif.':'Opération enregistrée.';this.candidates=[];this.candidateTotal=0;this.searched=false;await this.list();if(this.canReviewCandidates)await this.readCandidates();this.historyPage=0;await this.readHistory();});}
}

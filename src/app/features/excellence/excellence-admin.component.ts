import { AuthService } from '../../core/config/auth/services/auth.service';
import { hasAdministrativePermission, canAccessExcellence } from '../../core/admin-module-access';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, Subscription } from 'rxjs';
import { SchoolYearService } from '../school/school-years/services/school-year.service';
import { SchoolYear } from '../school/school-years/models/school-year.model';
import { PaginatedTableDirective } from '../../shared/directives/paginated-table.directive';
import { ExcellenceService } from './excellence.service';
import { ExcellenceSurveyDashboardComponent } from './excellence-survey-dashboard.component';
import { availableOptions, placeKey, PodiumGroup, POSITIONS, podiumPosition } from './excellence-podium';
import { algerianInput, Campaign, CampaignConfig, Candidate, CYCLES, CycleCode, cycleName, Comment,
  IssuedCode, Language, Page, Question, SatisfactionStatistics, SchoolClass, schoolDate,
  SERVICE_LABELS, StudentRank, TeacherRank, VoteResults, Voter, VoteTeacher, Winner, WinnerSelection, TeacherParticipationPage, SurveyAccessStatus, PodiumPosition } from './excellence.models';

type Tab='campagne'|'statistiques'|'commentaires'|'enseignants'|'candidats'|'codes'|'participation'|'votes'|'publication'|'diplomes';
interface TeacherChoice { teacherId:number; lastName:string; firstName:string; matricule:string; cycles:CycleCode[]; cycle:CycleCode; voter:Voter|undefined; selected:boolean; }
const emptyPage=<T>():Page<T>=>({content:[],totalElements:0,page:0,size:15});
const TABS:{key:Tab;label:string;icon:string}[]=[
  {key:'campagne',label:'Campagne',icon:'bi bi-calendar3'},
  {key:'statistiques',label:'Satisfaction',icon:'bi bi-bar-chart'},
  {key:'commentaires',label:'Commentaires',icon:'bi bi-chat-left-text'},
  {key:'enseignants',label:'Classement enseignants',icon:'bi bi-person-badge'},
  {key:'candidats',label:'Candidats élèves',icon:'bi bi-mortarboard'},
  {key:'codes',label:'Codes de vote',icon:'bi bi-key'},
  {key:'participation',label:'Participation enseignants',icon:'bi bi-people-fill'},
  {key:'votes',label:'Résultats des votes',icon:'bi bi-check2-square'},
  {key:'publication',label:'Publication',icon:'bi bi-megaphone'},
  {key:'diplomes',label:'Diplômes',icon:'bi bi-award'}
];

@Component({
  selector:'app-excellence-admin',standalone:true,imports:[CommonModule,FormsModule,RouterLink,PaginatedTableDirective,ExcellenceSurveyDashboardComponent],
  templateUrl:'./excellence-admin.component.html',styleUrl:'./excellence-admin.component.scss'
})
export class ExcellenceAdminComponent implements OnInit,OnDestroy {
  private api=inject(ExcellenceService);
  private yearsApi=inject(SchoolYearService);
  private route=inject(ActivatedRoute);
  private routeSub?:Subscription;
  private request=0;
  private questionRequest=0;
  private alive=true;
  private auth=inject(AuthService);
  canOpen(tab:Tab){return canAccessExcellence(this.auth,tab);}
  get tabs(){return TABS.filter(t=>this.canOpen(t.key));}
  get canReadCampaign(){return hasAdministrativePermission(this.auth,'EXCELLENCE_CAMPAGNES_CONSULTER','EXCELLENCE_CAMPAGNES_GERER');}
  get canManageCampaign(){return hasAdministrativePermission(this.auth,'EXCELLENCE_CAMPAGNES_GERER');}
  get canReadYears(){return this.auth.hasRole('ADMIN')||this.auth.hasPermission('ANNEE_SCOLAIRE_CONSULTER');}
  get canCreateCampaign(){return this.canManageCampaign&&this.canReadYears;}
  get canReadSurveyCode(){return this.canReadCampaign||hasAdministrativePermission(this.auth,'EXCELLENCE_CODE_ENQUETE_CONSULTER','EXCELLENCE_CODE_ENQUETE_GERER');}
  get canManageSurveyCode(){return hasAdministrativePermission(this.auth,'EXCELLENCE_CODE_ENQUETE_GERER');}
  get canManageCandidates(){return hasAdministrativePermission(this.auth,'EXCELLENCE_CANDIDATS_GERER');}
  get canManageVoteCodes(){return hasAdministrativePermission(this.auth,'EXCELLENCE_CODES_VOTE_GERER');}
  get canIssueVote(){return this.canIssue&&this.canManageVoteCodes;}
  get canExportDiploma(){return hasAdministrativePermission(this.auth,'EXCELLENCE_DIPLOMES_EXPORTER');}
  get canViewParticipation(){return this.canOpen('participation');}
  readonly cycles=CYCLES.filter(c=>c.code!=='ALL');
  readonly scopes=CYCLES;
  readonly serviceLabels=SERVICE_LABELS;
  readonly positions=POSITIONS;
  readonly placeKey=placeKey;
  readonly winnerPosition=podiumPosition;
  tab:Tab='campagne';
  campaigns:Campaign[]=[];
  years:SchoolYear[]=[];
  selectedId:number|null=null;
  loading=true;
  busy=false;
  error='';
  success='';
  loaded=false;
  surveyRefreshKey=0;
  config:CampaignConfig=this.defaultConfig(null);
  classes:SchoolClass[]=[];
  classQuestions:Question[]=[];
  previewClassId:number|null=null;
  questionsLoading=false;
  filterCycle='';
  filterClass:number|null=null;
  stats:SatisfactionStatistics|null=null;
  comments:Page<Comment>=emptyPage<Comment>();
  candidatePage:Page<Candidate>=emptyPage<Candidate>();
  pageIndex=0;
  readonly pageSize=15;
  candidateQuery='';
  reviewOnly=false;
  importCycle:CycleCode='CO';
  rosterFile:File|null=null;
  teacherChoices:TeacherChoice[]=[];
  teacherSearch='';
  rankSearch='';
  teacherRanks:TeacherRank[]=[];
  voteResults:VoteResults={participation:[],ranking:[]};
  participationPage:TeacherParticipationPage|null=null;
  participationQuery='';
  participationVoted:boolean|null=null;
  winners:Winner[]=[];
  winnerGroups:PodiumGroup[]=[];
  selectedWinners:Record<string,string>={};
  consent:Record<string,boolean>={};
  issued:IssuedCode[]=[];
  surveyCodeStatus:SurveyAccessStatus|null=null;
  newSurveyCode='';
  get surveyShareMessage(){
    if(!this.newSurveyCode)return '';
    const link=window.location.origin+'/enquete';
    return 'Groupe scolaire Sciences et Lettres – Enquête du trimestre\nMerci de répondre une seule fois au questionnaire anonyme.\nCode d’accès : '+this.newSurveyCode+'\n'+link+'\n\nالمجمع المدرسي علوم وآداب – استبيان الفصل\nيرجى الإجابة مرة واحدة على الاستبيان المجهول الهوية.\nرمز الدخول: '+this.newSurveyCode+'\n'+link;
  }
  get campaign(){return this.campaigns.find(c=>c.id===this.selectedId);}
  get isDraft(){return this.campaign?.state==='DRAFT';}
  get canIssue(){const c=this.campaign;return !!c&&(c.state==='DRAFT'||c.state==='OPEN')&&new Date(c.closes_at).getTime()>Date.now();}
  get ended(){const c=this.campaign;return !!c&&(c.state==='CLOSED'||(c.state==='OPEN'&&new Date(c.closes_at).getTime()<=Date.now()));}
  get filteredClasses(){return this.classes.filter(c=>!this.filterCycle||c.cycle_code===this.filterCycle);}
  get teachersFiltered(){const q=this.teacherSearch.trim().toLocaleLowerCase();return this.teacherChoices.filter(t=>(!this.filterCycle||t.cycles.some(c=>c===this.filterCycle))&&(!q||[t.lastName,t.firstName,t.matricule].join(' ').toLocaleLowerCase().includes(q)));}
  get teachersSelected(){return this.teacherChoices.filter(t=>t.selected&&!t.voter);}
  get teacherRanksFiltered(){const q=this.rankSearch.trim().toLocaleLowerCase();return this.teacherRanks.filter(t=>(!this.filterCycle||t.cycle_code===this.filterCycle)&&(!q||t.teacher_name.toLocaleLowerCase().includes(q)));}
  get studentRanksFiltered(){const q=this.rankSearch.trim().toLocaleLowerCase();return this.voteResults.ranking.filter(t=>(!this.filterCycle||t.cycle_code===this.filterCycle)&&(!q||[t.last_name,t.first_name,t.class_name].join(' ').toLocaleLowerCase().includes(q)));}
  get selectedCount(){return this.winnerGroups.reduce((sum,g)=>sum+POSITIONS.filter(p=>!!this.selectedWinners[placeKey(g,p)]).length,0);}
  get canPublish(){
    return hasAdministrativePermission(this.auth,'EXCELLENCE_RESULTATS_PUBLIER')&&this.ended&&this.selectedCount>0&&this.winnerGroups.every(g=>POSITIONS.every(p=>{
      const key=placeKey(g,p),id=this.selectedWinners[key];
      return !id||(!!this.consent[key]&&availableOptions(g,p,this.selectedWinners).some(o=>o.id===id));
    }));
  }
  get pageTitle(){return this.tabs.find(t=>t.key===this.tab)?.label??'Enquêtes et distinctions';}
  placeLabel(p:PodiumPosition){return p===1?'1re place':p+'e place';}
  options(group:PodiumGroup,position:PodiumPosition){return availableOptions(group,position,this.selectedWinners);}
  previousChosen(group:PodiumGroup,position:PodiumPosition){return position===1||!!this.selectedWinners[placeKey(group,(position-1) as PodiumPosition)];}
  participationCycles(codes:string){return (codes||'').split(',').filter(Boolean).map(c=>cycleName(c)).join(' · ');}
  voteSource(source:string|null|undefined){return source==='ACCOUNT'?'Compte enseignant':source==='PUBLIC_CODE'?'Code individuel':'—';}
  get totalVotes(){return this.voteResults.participation.reduce((n,r)=>n+Number(r.votes_cast),0);}
  get totalCodes(){return this.voteResults.participation.reduce((n,r)=>n+Number(r.codes_issued),0);}
  get distributionMax(){return Math.max(1,...(this.stats?.teachingDistribution??[]).map(d=>Number(d.ratings)));}
  cycleLabel(code:string){return cycleName(code);}
  dateLabel(value?:string){return schoolDate(value);}
  stateLabel(state?:string){return ({DRAFT:'Brouillon',OPEN:'Ouverte',CLOSED:'Clôturée',PUBLISHED:'Validée'} as Record<string,string>)[state??'']??'—';}
  private defaultConfig(schoolYearId:number|null):CampaignConfig{
    return {schoolYearId,titleFr:'Les distinctions de l’excellence',titleAr:'وسام التميز',term:1,
      opensAt:algerianInput(new Date()),closesAt:'2026-12-30T20:00',resultsAt:'2026-12-31T00:00',minRatings:5};
  }
  async ngOnInit(){
    this.routeSub=this.route.paramMap.subscribe(params=>{
      const key=params.get('section')??'campagne';
      const next=TABS.find(t=>t.key===key)?.key??'campagne';
      if(this.tab==='codes'&&next!=='codes')this.issued=[];
      if(next!=='campagne')this.newSurveyCode='';
      this.tab=next;
      this.success='';
      this.resetFilters();
      if(this.loaded)void this.loadTab();
    });
    try{if(this.canReadYears)this.years=await firstValueFrom(this.yearsApi.getAll());}
    catch{this.error='Impossible de charger les années scolaires.';}
    await this.loadCampaigns();
  }
  ngOnDestroy(){this.alive=false;this.request++;this.questionRequest++;this.routeSub?.unsubscribe();this.issued=[];this.newSurveyCode='';}
  private resetFilters(){
    this.filterCycle=this.tab==='enseignants'?'ALL':'';
    this.filterClass=null;this.pageIndex=0;this.rankSearch='';this.candidateQuery='';this.reviewOnly=false;this.teacherSearch='';this.participationQuery='';this.participationVoted=null;
    this.questionRequest++;this.previewClassId=null;this.classQuestions=[];this.questionsLoading=false;
  }
  private readCampaignId():number|null{try{const id=Number(sessionStorage.getItem('sls-excellence-admin-campaign'));return id>0?id:null;}catch{return null;}}
  private saveCampaignId(){try{if(this.selectedId)sessionStorage.setItem('sls-excellence-admin-campaign',String(this.selectedId));else sessionStorage.removeItem('sls-excellence-admin-campaign');}catch{}}
  private async loadCampaigns(prefer?:number){
    this.loading=true;
    try{
      const data=await firstValueFrom(this.api.campaigns());
      if(!this.alive)return;
      this.campaigns=data;
      const desired=prefer??this.selectedId??this.readCampaignId();
      this.selectedId=data.find(c=>c.id===desired)?.id??data[0]?.id??null;
      this.setConfig();this.saveCampaignId();this.loaded=true;
      await this.loadTab();
    }catch(err){this.error=this.errorMessage(err);this.loading=false;}
  }
  private setConfig(){
    const c=this.campaign;
    this.config=c?{schoolYearId:c.school_year_id,titleFr:c.title_fr,titleAr:c.title_ar,term:c.term,
      opensAt:algerianInput(c.opens_at),closesAt:algerianInput(c.closes_at),resultsAt:algerianInput(c.results_at),minRatings:c.min_ratings}
      :this.defaultConfig(this.years.find(y=>y.currentYear)?.id??this.years.find(y=>y.status==='ACTIVE')?.id??this.years[0]?.id??null);
  }
  async selectCampaign(id:number|null){
    if(this.busy||(id===null&&!this.canCreateCampaign))return;
    this.selectedId=id;this.error='';this.success='';this.issued=[];this.rosterFile=null;this.selectedWinners={};this.consent={};
    this.resetFilters();this.setConfig();this.saveCampaignId();
    await this.loadTab();
  }
  newCampaign(){if(!this.canCreateCampaign)return;void this.selectCampaign(null);}
  private clearData(){
    this.surveyCodeStatus=null;this.newSurveyCode='';
    this.classes=[];this.stats=null;this.comments=emptyPage<Comment>();this.candidatePage=emptyPage<Candidate>();this.teacherChoices=[];this.teacherRanks=[];
    this.voteResults={participation:[],ranking:[]};this.participationPage=null;this.winners=[];this.winnerGroups=[];this.classQuestions=[];this.previewClassId=null;
  }
  async loadTab(){
    const id=this.selectedId,tab=this.tab,req=++this.request;
    this.questionRequest++;this.questionsLoading=false;
    this.clearData();this.loading=!!id;this.error='';
    if(!this.canOpen(tab)){this.loading=false;this.error='Accès non autorisé.';return;}
    if(!id)return;
    try{
      switch(tab){
        case 'campagne':{const [rows,codeStatus]=await Promise.all([this.canReadCampaign?firstValueFrom(this.api.classes(id)):Promise.resolve([] as SchoolClass[]),this.canReadSurveyCode?firstValueFrom(this.api.surveyCodeStatus(id)):Promise.resolve(null)]);if(this.current(req)){this.classes=rows;this.surveyCodeStatus=codeStatus;}break;}
        case 'statistiques':
        case 'commentaires':{
          // The dedicated dashboard owns its filters, pagination and request lifecycle.
          this.surveyRefreshKey++;
          break;
        }
        case 'candidats':{
          const rows=await firstValueFrom(this.api.candidates(id,this.filterCycle,this.candidateQuery,this.reviewOnly,this.pageIndex,this.pageSize));
          if(this.current(req))this.candidatePage=rows;break;
        }
        case 'codes':{
          const [teachers,voters]=await Promise.all([firstValueFrom(this.api.teachers(id)),firstValueFrom(this.api.voters(id))]);
          if(this.current(req))this.teacherChoices=this.groupTeachers(teachers,voters);break;
        }
        case 'enseignants':{const ranks=await firstValueFrom(this.api.teacherRanking(id));if(this.current(req))this.teacherRanks=ranks;break;}
        case 'participation':{
          const rows=await firstValueFrom(this.api.teacherParticipation(id,this.filterCycle,this.participationVoted,this.participationQuery.trim(),this.pageIndex,this.pageSize));
          if(this.current(req))this.participationPage=rows;break;
        }
        case 'votes':{const results=await firstValueFrom(this.api.voteResults(id));if(this.current(req))this.voteResults=results;break;}
        case 'publication':{
          const [teachers,votes,winners]=await Promise.all([firstValueFrom(this.api.teacherRanking(id)),firstValueFrom(this.api.voteResults(id)),firstValueFrom(this.api.winners(id))]);
          if(this.current(req)){this.teacherRanks=teachers;this.voteResults=votes;this.winners=winners;this.buildWinnerGroups(teachers,votes.ranking);}break;
        }
        case 'diplomes':{const winners=await firstValueFrom(this.api.winners(id));if(this.current(req))this.winners=winners;break;}
      }
    }catch(err){if(this.current(req))this.error=this.errorMessage(err);}
    finally{if(this.current(req))this.loading=false;}
  }
  private current(req:number){return this.alive&&req===this.request;}
  resetPage(){this.pageIndex=0;void this.loadTab();}
  changeFilterCycle(){this.filterClass=null;this.resetPage();}
  changePage(page:number,total:number){if(page<0||page*this.pageSize>=total)return;this.pageIndex=page;void this.loadTab();}
  private errorMessage(err:unknown):string{
    if(err instanceof HttpErrorResponse){
      const reason=typeof err.error?.message==='string'?err.error.message:typeof err.error?.detail==='string'?err.error.detail:'';
      const messages:Record<string,string>={
        SURVEY_CODE_NOT_CONFIGURED:'Générez d’abord le code collectif d’accès à l’enquête.',
        NO_CLASSES:'Aucune classe active. Vérifiez l’année scolaire sélectionnée.',
        ROSTER_REVIEW_REQUIRED:'Validez ou excluez tous les doublons signalés dans Candidats élèves.',
        CAMPAIGN_EXPIRED:'La date de clôture est déjà passée.',
        INVALID_DATES_OR_THRESHOLD:'Vérifiez les dates et le seuil minimum de 5 à 100 réponses.',
        NO_ELIGIBLE_CANDIDATES_FOR_CYCLE:'Aucun élève éligible dans ce cycle. Importez sa liste et validez les doublons.',
        CODE_EXISTS_OR_ALREADY_VOTED:'Un code existe déjà ou l’enseignant a voté.',
        ALREADY_VOTED:'Cet enseignant a déjà voté.',
        PODIUM_RANK_OR_ELIGIBILITY_INVALID:'Le podium ne respecte plus le classement. Actualisez les résultats et vérifiez les places.',
        PODIUM_POSITIONS_MUST_BE_CONTIGUOUS:'Attribuez les places dans l’ordre sans laisser de place vide.',
        CONSENT_OR_SELECTION_REQUIRED:'Vérifiez les places et les autorisations de publication.',
        TEACHER_NOT_FIRST_OR_INSUFFICIENT_RATINGS:'Le professeur ne remplit plus les conditions de classement.',
        STUDENT_NOT_FIRST_OR_NO_VOTES:'L’élève ne remplit plus les conditions de classement.',
        CAMPAIGN_NOT_CLOSED_OR_ALREADY_PUBLISHED:'Clôturez la campagne avant de valider la publication.'
      };
      for(const key of Object.keys(messages))if(reason.includes(key))return messages[key];
      if(err.status===0)return 'Connexion au serveur impossible. Réessayez.';
      if(err.status===403)return 'Accès refusé. Votre profil ne dispose pas du droit nécessaire.';
      if(err.status===409)return 'Action impossible dans l’état actuel de la campagne. Vérifiez les doublons, les dates et les codes.';
      if(err.status===400)return 'Données invalides. Vérifiez les champs ou le format du fichier.';
      return 'Erreur serveur ('+err.status+'). L’opération n’a pas pu être confirmée.';
    }
    return err instanceof Error?err.message:'Une erreur est survenue.';
  }
  async saveConfig(){
    if(!this.canManageCampaign||(!this.selectedId&&!this.canCreateCampaign)||this.busy||!this.config.schoolYearId)return;
    const c=this.config;
    if(!c.titleFr.trim()||!c.titleAr.trim()||!c.opensAt||!c.closesAt||!c.resultsAt||!Number.isInteger(c.term)||c.term<1||c.term>3||
      !Number.isInteger(c.minRatings)||c.minRatings<5||c.minRatings>100||c.opensAt>=c.closesAt||c.closesAt>c.resultsAt){
      this.error='Vérifiez les titres, le trimestre, les dates et le seuil minimum.';return;
    }
    const config={...c,opensAt:c.opensAt+':00+01:00',closesAt:c.closesAt+':00+01:00',resultsAt:c.resultsAt+':00+01:00'};
    await this.mutate(async()=>{
      const result=await firstValueFrom(this.selectedId?this.api.update(this.selectedId,config):this.api.create(config));
      await this.loadCampaigns(result.id);
      this.success='Campagne enregistrée.';
    });
  }
  async refreshClasses(){if(!this.canManageCampaign)return;
    const id=this.selectedId;if(!id||!this.isDraft||!window.confirm('Actualiser les classes, matières et affectations de la campagne ?'))return;
    await this.mutate(async()=>{const r=await firstValueFrom(this.api.refreshClasses(id));await this.loadTab();this.success=r.classes+' classes et '+r.questions+' questions actualisées.';});
  }
  async previewQuestions(classId:number){if(!this.canReadCampaign)return;
    const id=this.selectedId;if(!id)return;
    this.previewClassId=classId;this.classQuestions=[];this.questionsLoading=true;this.error='';
    const req=++this.questionRequest;
    try{const rows=await firstValueFrom(this.api.questions(id,classId));if(req===this.questionRequest&&this.alive)this.classQuestions=rows;}
    catch(err){if(req===this.questionRequest)this.error=this.errorMessage(err);}
    finally{if(req===this.questionRequest)this.questionsLoading=false;}
  }
  async openCampaign(){if(!this.canManageCampaign)return;
    const id=this.selectedId;if(!id||!this.isDraft||this.busy)return;
    if(!this.surveyCodeStatus?.configured){this.error='Générez d’abord le code collectif d’accès à l’enquête.';return;}
    if(!window.confirm('Ouvrir la campagne ? Les classes et les candidats ne pourront plus être modifiés. Les questionnaires seront disponibles à l’heure prévue.'))return;
    await this.mutate(async()=>{await firstValueFrom(this.api.open(id));await this.loadCampaigns(id);this.success='Campagne ouverte (selon les dates configurées).';});
  }
  async generateSurveyCode(){if(!this.canManageSurveyCode)return;
    const id=this.selectedId;
    if(!id||!this.canIssue||this.busy||!this.surveyCodeStatus)return;
    const rotating=this.surveyCodeStatus.configured;
    if(rotating&&!window.confirm('Remplacer le code collectif ? L’ancien code et les accès en cours seront invalidés.'))return;
    this.newSurveyCode='';
    await this.mutate(async()=>{
      // A network error may occur after the change; require a refresh before retrying.
      this.surveyCodeStatus=null;
      const result=await firstValueFrom(this.api.generateSurveyCode(id));
      if(this.alive&&this.selectedId===id&&this.tab==='campagne'){
        this.surveyCodeStatus={configured:result.configured,generatedAt:result.generatedAt};
        this.newSurveyCode=result.code;
        this.success='Code collectif généré. Copiez-le avant de quitter cette page.';
      }
    });
  }
  async revokeSurveyCode(){if(!this.canManageSurveyCode)return;
    const id=this.selectedId;
    if(!id||!this.canIssue||this.busy||!this.surveyCodeStatus?.configured||!window.confirm('Révoquer le code collectif ? Les nouveaux accès et les accès en cours seront bloqués.'))return;
    this.newSurveyCode='';
    await this.mutate(async()=>{
      this.surveyCodeStatus=null;
      const result=await firstValueFrom(this.api.revokeSurveyCode(id));
      if(this.alive&&this.selectedId===id&&this.tab==='campagne'){
        this.surveyCodeStatus=result;this.success='Code collectif révoqué.';
      }
    });
  }
  async copySurveyMessage(){if(!this.canManageSurveyCode)return;
    if(!this.newSurveyCode||this.busy)return;
    try{await navigator.clipboard.writeText(this.surveyShareMessage);this.success='Message copié. Collez-le dans votre groupe WhatsApp.';}
    catch{this.error='Copie automatique indisponible. Sélectionnez le texte du message puis copiez-le.';}
  }
  async closeCampaign(){if(!this.canManageCampaign)return;
    const id=this.selectedId;if(!id||!window.confirm('Clôturer définitivement les réponses et le vote maintenant ?'))return;
    await this.mutate(async()=>{await firstValueFrom(this.api.close(id));await this.loadCampaigns(id);this.success='Campagne clôturée.';});
  }
  pickRoster(event:Event){if(!this.canManageCandidates)return;this.rosterFile=(event.target as HTMLInputElement).files?.[0]??null;}
  async importRoster(input:HTMLInputElement){if(!this.canManageCandidates)return;
    const id=this.selectedId,file=this.rosterFile;if(!id||!file||!this.isDraft)return;
    await this.mutate(async()=>{
      const content=await file.text();
      if(content.length>500000||content.split(/\r?\n/).length>5001)throw new Error('Le fichier dépasse la limite autorisée (5 000 lignes).');
      const result=await firstValueFrom(this.api.importRoster(id,this.importCycle,content));
      this.rosterFile=null;input.value='';this.pageIndex=0;this.filterCycle=this.importCycle;this.reviewOnly=false;this.candidateQuery='';
      await this.loadTab();this.success=result.inserted+' élèves importés, '+result.skipped+' lignes déjà présentes, '+result.pendingReview+' lignes à vérifier.';
    });
  }
  async reviewCandidate(c:Candidate,active:boolean){if(!this.canManageCandidates)return;
    const id=this.selectedId;if(!id||!this.isDraft)return;
    await this.mutate(async()=>{
      await firstValueFrom(this.api.review(id,c.id,active));
      if(this.reviewOnly&&this.candidatePage.content.length===1&&this.pageIndex>0)this.pageIndex--;
      await this.loadTab();this.success=active?'Candidat validé.':'Candidat exclu du vote.';
    });
  }
  private groupTeachers(rows:VoteTeacher[],voters:Voter[]):TeacherChoice[]{
    const map=new Map<number,TeacherChoice>();
    for(const row of rows){
      const existing=map.get(row.teacher_id);
      if(existing){if(!existing.cycles.includes(row.cycle_code))existing.cycles.push(row.cycle_code);continue;}
      const voter=voters.find(v=>v.teacher_id===row.teacher_id);
      map.set(row.teacher_id,{teacherId:row.teacher_id,lastName:row.last_name,firstName:row.first_name,matricule:row.employee_number,
        cycles:[row.cycle_code],cycle:row.voting_cycle??row.cycle_code,voter,selected:false});
    }
    return Array.from(map.values());
  }
  selectAllVisible(selected:boolean){if(!this.canIssueVote)return;for(const t of this.teachersFiltered)if(!t.voter)t.selected=selected;}
  async issueCodes(teachers:TeacherChoice[],replaceExisting=false){if(!this.canIssueVote)return;
    const id=this.selectedId;if(!id||!teachers.length||!this.canIssue)return;
    if(teachers.length>100){this.error='Sélectionnez 100 enseignants maximum par lot.';return;}
    if(replaceExisting&&!window.confirm('Remplacer ce code ? L’ancien code deviendra immédiatement inutilisable.'))return;
    await this.mutate(async()=>{
      const codes=await firstValueFrom(this.api.codes(id,teachers.map(t=>({teacherId:t.teacherId,cycleCode:t.cycle,replaceExisting}))));
      this.issued=[...this.issued.filter(old=>!codes.some(n=>n.teacherId===old.teacherId)),...codes];
      await this.loadTab();this.success=codes.length+' code(s) généré(s). Conservez-les avant de quitter cette page.';
    });
  }
  async revoke(t:TeacherChoice){if(!this.canIssueVote)return;
    const id=this.selectedId;if(!id||!t.voter||t.voter.used||!window.confirm('Révoquer ce code de vote ?'))return;
    await this.mutate(async()=>{await firstValueFrom(this.api.revoke(id,t.teacherId));this.issued=this.issued.filter(c=>c.teacherId!==t.teacherId);await this.loadTab();this.success='Code révoqué.';});
  }
  async copyCode(code:string){try{await navigator.clipboard.writeText(code);this.success='Code copié.';}catch{this.error='Impossible de copier automatiquement. Sélectionnez le code affiché.';}}
  downloadCodes(){if(!this.canManageVoteCodes)return;
    if(!this.issued.length)return;
    const text='Nom\tPrénom\tCycle\tCode\n'+this.issued.map(c=>[c.lastName,c.firstName,cycleName(c.cycleCode),c.code].join('\t')).join('\n');
    this.download(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}),'codes-vote-campagne-'+this.selectedId+'.txt');
  }
  private buildWinnerGroups(teachers:TeacherRank[],students:StudentRank[]){
    this.winnerGroups=[];
    for(const c of CYCLES){
      const eligible=teachers.filter(t=>t.cycle_code===c.code&&t.eligible&&t.rank!==null&&Number(t.rank)>0);
      this.winnerGroups.push({key:'TEACHER:'+c.code,kind:'TEACHER',cycleCode:c.code,options:eligible.map(t=>({id:String(t.teacher_id),name:t.teacher_name,rank:Number(t.rank),detail:t.average+' / 10 · '+t.ratings+' réponses'}))});
      if(c.code!=='ALL'){
        const possible=students.filter(s=>s.cycle_code===c.code&&s.rank!==null&&Number(s.rank)>0&&s.votes>0);
        this.winnerGroups.push({key:'STUDENT:'+c.code,kind:'STUDENT',cycleCode:c.code,options:possible.map(s=>({id:s.candidate_id,name:s.last_name+' '+s.first_name,rank:Number(s.rank),detail:s.class_name+' · '+s.votes+' votes'}))});
      }
    }
    for(const g of this.winnerGroups){
      for(const p of POSITIONS){
        const key=placeKey(g,p);
        if(!availableOptions(g,p,this.selectedWinners).some(o=>o.id===this.selectedWinners[key])){
          this.selectedWinners[key]='';this.consent[key]=false;
        }
      }
    }
  }
  changeWinner(group:PodiumGroup,position:PodiumPosition){
    this.consent[placeKey(group,position)]=false;
    // A changed higher position may change the eligible candidates lower down.
    for(const p of POSITIONS)if(p>position){const key=placeKey(group,p);this.selectedWinners[key]='';this.consent[key]=false;}
  }
  async publish(){
    const id=this.selectedId;if(!id||!this.canPublish||!window.confirm('Valider définitivement les '+this.selectedCount+' distinctions sélectionnées ? Les identités autorisées seront rendues publiques à partir de la date programmée. Cette décision est irréversible.'))return;
    const selections:WinnerSelection[]=[];
    for(const g of this.winnerGroups)for(const position of POSITIONS){
      const key=placeKey(g,position),value=this.selectedWinners[key];
      if(value)selections.push({kind:g.kind,cycleCode:g.cycleCode,position,authorized:!!this.consent[key],
        ...(g.kind==='TEACHER'?{teacherId:Number(value)}:{candidateId:value})});
    }
    await this.mutate(async()=>{await firstValueFrom(this.api.publish(id,selections));await this.loadCampaigns(id);this.success='Podiums validés. La publication publique respecte la date prévue.';});
  }
  async certificate(w:Winner,language:Language){if(!this.canExportDiploma)return;
    const id=this.selectedId;if(!id)return;
    const position=podiumPosition(w);
    await this.mutate(async()=>{const blob=await firstValueFrom(this.api.certificate(id,w.kind,w.cycle_code,language,position));this.download(blob,'distinction-'+w.kind.toLowerCase()+'-'+w.cycle_code+'-place-'+position+'-'+language+'.pdf');});
  }
  private download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
  private async mutate(action:()=>Promise<void>){
    if(this.busy)return;
    this.busy=true;this.error='';this.success='';
    try{await action();}
    catch(err){this.error=this.errorMessage(err);}
    finally{this.busy=false;}
  }
}

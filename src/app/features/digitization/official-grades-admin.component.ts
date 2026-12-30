import { AuthService } from '../../core/config/auth/services/auth.service';
import { hasAdministrativePermission, canAccessDigitization } from '../../core/admin-module-access';
import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SchoolYearService } from '../school/school-years/services/school-year.service';
import { SchoolYear } from '../school/school-years/models/school-year.model';
import { HrService } from '../hr/services/hr.service';
import { SubjectReference } from '../hr/models/hr.model';
import { DigitizationService } from './digitization.service';
import { Page, InternalClass } from './digitization.models';
import { OfficialGradesService } from './official-grades.service';
import { GradePreview, PendingGradeFile, PreviewRow, OfficialRevision, GradeBatchSummary, GradeBatch, GradeEvent, BatchAction, markLabel, markValue, previewMarks } from './official-grades.models';

type Tab = 'import'|'results'|'batches'|'pending';
@Component({selector:'app-official-grades-admin',standalone:true,imports:[CommonModule,FormsModule,RouterLink],
  templateUrl:'./official-grades-admin.component.html',styleUrl:'./official-grades-admin.component.scss'})
export class OfficialGradesAdminComponent implements OnInit, OnDestroy {
  private auth=inject(AuthService);
  get canManage(){return hasAdministrativePermission(this.auth,'NUMERISATION_NOTES_GERER');}
  get canPublish(){return hasAdministrativePermission(this.auth,'NUMERISATION_NOTES_PUBLIER');}
  get canPending(){return hasAdministrativePermission(this.auth,'NUMERISATION_NOTES_CONSULTER','NUMERISATION_NOTES_GERER');}
  canOpen(section:string){return canAccessDigitization(this.auth,section);}
  canTab(t:Tab){return t==='import'?this.canManage:t==='pending'?this.canPending:this.canOpen('notes');}
  private api=inject(OfficialGradesService);
  private digitization=inject(DigitizationService);
  private yearApi=inject(SchoolYearService);
  private hr=inject(HrService);
  private serial=0; private destroyed=false;
  years:SchoolYear[]=[]; yearId:number|null=null; classes:InternalClass[]=[]; subjects:SubjectReference[]=[]; subjectError=false;
  tab:Tab='import'; loading=false; busy=false; error=''; success='';
  file:File|null=null; preview:GradePreview|null=null; private analyzedFile:File|null=null;
  search=''; changeFilter=''; previewPage=0; teacherPage=0; selectedPreview:PreviewRow|null=null;
  term:number|null=null; classId:number|null=null; subjectId:number|null=null;
  results:Page<OfficialRevision>|null=null; batches:Page<GradeBatchSummary>|null=null;
  pending:Page<PendingGradeFile>|null=null; selectedPending:PendingGradeFile|null=null;pendingPreview:GradePreview|null=null;pendingRowPage=0;
  batch:GradeBatch|null=null; batchRows:Page<OfficialRevision>|null=null; events:Page<GradeEvent>|null=null;
  selectedRevision:OfficialRevision|null=null; history:Page<OfficialRevision>|null=null;
  readonly size=15; readonly markLabel=markLabel; readonly markValue=markValue; readonly previewMarks=previewMarks;
  readonly changeLabels:Record<string,string>={NEW:'Nouveau',UPDATED:'Modifié',UNCHANGED:'Identique',BLOCKED:'Bloqué'};
  readonly eventLabels:Record<string,string>={IMPORTED:'Importation',PUBLISHED:'Publication',UNPUBLISHED:'Retrait',RESTORED:'Restauration'};
  private valid(n:number){return !this.destroyed&&n===this.serial;}
  private message(e:unknown,fallback:string){const x=e as {error?:{message?:string;detail?:string};status?:number};return x?.error?.message||x?.error?.detail||fallback;}
  private async read(work:(n:number)=>Promise<void>,fallback:string){
    const n=++this.serial;this.loading=true;this.error='';
    try{await work(n);}catch(e){if(this.valid(n))this.error=this.message(e,fallback);}
    finally{if(this.valid(n))this.loading=false;}
  }
  async ngOnInit(){
    if(!this.canTab(this.tab))this.tab='results';
    if(!this.auth.hasRole('ADMIN')&&!this.auth.hasPermission('ANNEE_SCOLAIRE_CONSULTER')){this.error='Le droit Consulter les années scolaires est nécessaire pour cet écran.';return;}
    await this.read(async n=>{
      const years=await firstValueFrom(this.yearApi.getAll());
      if(!this.valid(n))return;
      this.years=[...years].sort((a,b)=>b.startDate.localeCompare(a.startDate));
      this.yearId=(this.years.find(y=>y.currentYear)||this.years.find(y=>y.status==='ACTIVE')||this.years[0])?.id??null;
      if(this.yearId!==null){const classes=await firstValueFrom(this.digitization.internalClasses(this.yearId));if(this.valid(n)){this.classes=classes;await this.fetchTab(n);}}
    },'Impossible de charger les années scolaires ou les classes.');
  }
  ngOnDestroy(){this.destroyed=true;++this.serial;}
  private resetPreview(){this.preview=null;this.analyzedFile=null;this.previewPage=0;this.selectedPreview=null;this.search='';this.changeFilter='';}
  private resetDetail(){this.batch=null;this.batchRows=null;this.events=null;this.selectedRevision=null;this.history=null;}
  async changeYear(){
    if(this.busy)return;this.file=null;this.resetPreview();this.resetDetail();this.clearPending();this.pending=null;this.results=null;this.batches=null;this.classes=[];this.classId=null;this.term=null;this.subjectId=null;this.success='';
    await this.read(async n=>{if(this.yearId===null)return;const classes=await firstValueFrom(this.digitization.internalClasses(this.yearId));if(!this.valid(n))return;this.classes=classes;await this.fetchTab(n);},'Impossible de charger cette année.');
  }
  async setTab(t:Tab){
    if(this.busy||!this.canTab(t))return;this.tab=t;this.success='';this.resetDetail();this.clearPending();await this.refresh();
  }
  async refresh(){
    if(this.busy)return;
    if(this.yearId===null){await this.ngOnInit();return;}
    const batchId=this.batch?.id;const batchPage=this.batches?.page??0;const resultPage=this.results?.page??0;
    this.selectedRevision=null;this.history=null;
    await this.read(async n=>{
      if(this.yearId===null)return;
      if(this.tab==='import'){this.resetPreview();const c=await firstValueFrom(this.digitization.internalClasses(this.yearId));if(this.valid(n))this.classes=c;return;}
      if(this.tab==='pending'){this.pending=null;this.clearPending();const p=await firstValueFrom(this.api.pending(this.yearId));if(this.valid(n))this.pending=p;return;}
      if(this.tab==='results'){this.results=null;await this.loadFilters(n);if(!this.valid(n))return;const r=await firstValueFrom(this.api.results(this.yearId,this.term,this.classId,resultPage,this.subjectId));if(this.valid(n))this.results=r;}
      else {this.batches=null;this.batchRows=null;this.events=null;const r=await firstValueFrom(this.api.batches(this.yearId,batchPage));if(!this.valid(n))return;this.batches=r;if(batchId)await this.fetchBatch(n,batchId);}
    },'Actualisation impossible.');
  }
  private async fetchTab(n:number){
    const year=this.yearId;if(year===null)return;
    if(this.tab==='results'){await this.loadSubjects(n);if(!this.valid(n))return;const r=await firstValueFrom(this.api.results(year,this.term,this.classId,0,this.subjectId));if(this.valid(n))this.results=r;}
    if(this.tab==='pending'){const p=await firstValueFrom(this.api.pending(year));if(this.valid(n))this.pending=p;}
    if(this.tab==='batches'){const r=await firstValueFrom(this.api.batches(year));if(this.valid(n))this.batches=r;}
  }
  private async loadSubjects(n:number){
    if(!this.auth.hasRole('ADMIN')&&!this.auth.hasPermission('MATIERE_CONSULTER')&&!this.auth.hasPermission('ENSEIGNANT_CONSULTER')){this.subjects=[];this.subjectId=null;this.subjectError=true;return;}
    try{const r=await firstValueFrom(this.hr.subjects(true));if(this.valid(n)){this.subjects=r;this.subjectError=false;}}catch{if(this.valid(n)){this.subjects=[];this.subjectId=null;this.subjectError=true;}}
  }
  private async loadFilters(n:number){
    const y=this.yearId;if(y===null)return;const [classes]=await Promise.all([firstValueFrom(this.digitization.internalClasses(y)),this.loadSubjects(n)]);if(this.valid(n))this.classes=classes;
  }
  chooseFile(event:Event){if(!this.canManage)return;
    const input=event.target as HTMLInputElement;const file=input.files?.[0]??null;input.value='';
    if(this.busy)return;++this.serial;this.loading=false;this.file=null;this.resetPreview();this.error='';this.success='';
    if(!file)return;
    if(!/\.xlsx$/i.test(file.name)||file.size===0||file.size>8*1024*1024){this.error='Choisissez un fichier XLSX non vide de 8 Mo maximum.';return;}
    this.file=file;
  }
  removeFile(){if(this.busy)return;++this.serial;this.loading=false;this.file=null;this.resetPreview();this.error='';this.success='';}
  async analyze(){if(!this.canManage)return;
    if(!this.file||this.yearId===null||this.loading||this.busy)return;
    const f=this.file,y=this.yearId;this.resetPreview();this.success='';
    await this.read(async n=>{const p=await firstValueFrom(this.api.preview(y,f));if(this.valid(n)&&this.file===f&&this.yearId===y){this.preview=p;this.analyzedFile=f;}},'Analyse impossible. Vérifiez le fichier officiel.');
  }
  get canImport(){return this.canManage&&!this.busy&&!this.loading&&!!this.file&&this.file===this.analyzedFile&&!!this.preview?.canImport&&!!this.preview.previewToken&&this.preview.schoolYearId===this.yearId&&!this.preview.duplicateBatchId;}
  get filteredPreview(){
    const q=this.search.trim().toLocaleLowerCase();
    return (this.preview?.rows||[]).filter(r=>(!this.changeFilter||r.change===this.changeFilter)&&(!q||[r.officialNumber,r.lastNameAr,r.firstNameAr,r.studentLastName,r.studentFirstName,r.classLabel,r.className,r.officialSubject,r.internalSubject].join(' ').toLocaleLowerCase().includes(q)));
  }
  get previewRows(){return this.filteredPreview.slice(this.previewPage*this.size,(this.previewPage+1)*this.size);}
  resetPreviewPage(){this.previewPage=0;this.selectedPreview=null;this.teacherPage=0;}
  selectPreview(r:PreviewRow){this.selectedPreview=r;this.teacherPage=0;}
  async paginate(kind:string,page:number){
    if(this.busy||this.loading||page<0)return;
    switch(kind){case 'preview':this.previewPage=page;this.selectedPreview=null;break;case 'teacher':this.teacherPage=page;break;case 'results':await this.resultPage(page);break;case 'batches':await this.batchPage(page);break;case 'rows':await this.detailPage('rows',page);break;case 'events':await this.detailPage('events',page);break;case 'history':await this.historyPage(page);break;}
  }
  pageCount(total:number){return Math.max(1,Math.ceil(total/this.size));}
  async importFile(){if(!this.canManage)return;
    const year=this.yearId,file=this.file,p=this.preview;
    if(!this.canImport||year===null||!file||!p?.previewToken)return;
    if(!window.confirm(p.blockedCount?'Conserver ce fichier en attente ? Les blocages devront être résolus avant intégration des notes.':'Importer '+p.rowCount+' résultat(s) officiel(s) en brouillon ? Les notes des enseignants et les notes déjà publiées aux parents restent inchangées.'))return;
    this.busy=true;this.error='';this.success='';this.resetPreview();
    try{
      const r=await firstValueFrom(this.api.importFile(year,file,p.previewToken));
      if(this.destroyed)return;
      this.file=null;
      if(r.pending){
        this.tab='pending';this.clearPending();this.pending=null;
        this.success='Fichier conservé en attente. Résolvez les blocages puis relancez son analyse.';
        await this.read(async n=>{const p=await firstValueFrom(this.api.pending(year));if(this.valid(n))this.pending=p;},'Fichier conservé, mais liste indisponible. Actualisez.');
        return;
      }
      const batchId=r.batchId;if(batchId===undefined)throw new Error('Identifiant du lot manquant.');
      this.tab='batches';this.resetDetail();this.batches=null;
      this.success=r.duplicate?'Ce fichier correspond à un lot déjà importé.':'Lot importé en brouillon. Une publication explicite est nécessaire.';
      await this.read(async n=>{const b=await firstValueFrom(this.api.batches(year));if(!this.valid(n))return;this.batches=b;await this.fetchBatch(n,batchId);},'Import enregistré, mais historique indisponible. Actualisez.');
    }catch(e){if(!this.destroyed)this.error=this.message(e,'Import impossible ou réponse perdue. Vérifiez l’historique puis analysez de nouveau.');}
    finally{this.busy=false;}
  }
  private clearPending(){this.selectedPending=null;this.pendingPreview=null;this.pendingRowPage=0;}
  async pendingPage(page:number){
    if(this.busy||this.loading||this.yearId===null||page<0)return;const y=this.yearId;this.clearPending();
    await this.read(async n=>{const p=await firstValueFrom(this.api.pending(y,page));if(this.valid(n))this.pending=p;},'Impossible de charger les fichiers en attente.');
  }
  async analyzePending(row:PendingGradeFile){
    if(this.busy||this.loading||row.integrated_batch_id!==null)return;this.clearPending();this.selectedPending=row;
    await this.read(async n=>{const p=await firstValueFrom(this.api.pendingPreview(row.id));if(this.valid(n))this.pendingPreview=p;},'Impossible de réanalyser ce fichier.');
  }
  get pendingRows(){return (this.pendingPreview?.rows??[]).slice(this.pendingRowPage*this.size,(this.pendingRowPage+1)*this.size);}
  get canIntegratePending(){return this.canManage&&!this.loading&&!this.busy&&!!this.selectedPending&&this.selectedPending.integrated_batch_id===null&&!!this.pendingPreview?.previewToken&&!this.pendingPreview.blockedCount&&this.pendingPreview.schoolYearId===this.yearId;}
  async integratePending(){if(!this.canManage)return;
    const row=this.selectedPending,p=this.pendingPreview,y=this.yearId;
    if(!this.canIntegratePending||!row||!p?.previewToken||y===null)return;
    if(!window.confirm('Intégrer ce fichier en brouillon ? Les enseignants et les parents ne verront aucun changement avant publication des notes officielles.'))return;
    this.busy=true;this.error='';this.success='';this.pendingPreview=null;
    try{const r=await firstValueFrom(this.api.integratePending(row.id,p.previewToken));if(this.destroyed)return;
      const batchId=r.batchId;if(batchId===undefined)throw new Error('Lot non identifié.');
      this.tab='batches';this.clearPending();this.resetDetail();this.batches=null;this.success='Fichier intégré. Une publication explicite reste nécessaire.';
      await this.read(async n=>{const b=await firstValueFrom(this.api.batches(y));if(!this.valid(n))return;this.batches=b;await this.fetchBatch(n,batchId);},'Fichier intégré. Actualisez l’historique.');
    }catch(e){if(!this.destroyed)this.error=this.message(e,'Intégration impossible. Analysez de nouveau le fichier.');}finally{this.busy=false;}
  }
  async resultPage(page:number){
    if(this.busy||this.yearId===null||page<0)return;const year=this.yearId;this.selectedRevision=null;this.history=null;this.results=null;
    await this.read(async n=>{const r=await firstValueFrom(this.api.results(year,this.term,this.classId,page,this.subjectId));if(this.valid(n))this.results=r;},'Impossible de charger les notes.');
  }
  async batchPage(page:number){
    if(this.busy||this.yearId===null||page<0)return;const y=this.yearId;this.resetDetail();this.batches=null;
    await this.read(async n=>{const r=await firstValueFrom(this.api.batches(y,page));if(this.valid(n))this.batches=r;},'Impossible de charger les lots.');
  }
  private async fetchBatch(n:number,id:number){
    const [rows,events]=await Promise.all([firstValueFrom(this.api.batchRows(id)),firstValueFrom(this.api.events(id))]);
    if(this.valid(n)){this.batch=rows.batch;this.batchRows=rows;this.events=events;}
  }
  async openBatch(id:number){
    if(this.busy)return;this.resetDetail();this.success='';await this.read(async n=>{await this.fetchBatch(n,id);},'Impossible de charger le lot.');
  }
  async openDuplicate(){
    const id=this.preview?.duplicateBatchId;if(!id||this.busy||this.yearId===null)return;
    const y=this.yearId;this.tab='batches';this.resetDetail();this.batches=null;
    await this.read(async n=>{const r=await firstValueFrom(this.api.batches(y));if(!this.valid(n))return;this.batches=r;await this.fetchBatch(n,id);},'Impossible de charger ce lot.');
  }
  async detailPage(kind:'rows'|'events',page:number){
    if(!this.batch||this.busy||page<0)return;const id=this.batch.id;
    if(kind==='rows'){this.batchRows=null;this.selectedRevision=null;this.history=null;}else this.events=null;
    await this.read(async n=>{if(kind==='rows'){const r=await firstValueFrom(this.api.batchRows(id,page));if(this.valid(n))this.batchRows=r;}else{const r=await firstValueFrom(this.api.events(id,page));if(this.valid(n))this.events=r;}},'Impossible de charger le détail.');
  }
  get batchSummary(){return this.batches?.content.find(b=>b.id===this.batch?.id)??null;}
  canAction(b:GradeBatchSummary,action:BatchAction){if(action==='restore'?!this.canManage:!this.canPublish)return false;
    if(this.busy||this.loading)return false;
    if(action==='unpublish')return b.published_count>0;
    if(!b.row_count||b.valid_count!==b.row_count)return false;
    return action==='publish'?b.current_count===b.row_count&&b.published_count<b.row_count:b.current_count<b.row_count;
  }
  batchStatus(b:GradeBatchSummary){
    if(b.valid_count!==b.row_count)return 'Associations à vérifier';
    if(b.published_count===b.row_count)return 'Publié';
    if(b.published_count>0)return 'Publication partielle';
    return b.current_count===b.row_count?'Brouillon': 'Remplacé / historique';
  }
  revisionStatus(r:OfficialRevision){
    if(!r.valid_mapping)return 'Association à vérifier';
    if(r.published_revision_id===r.id)return 'Publié';
    if(r.current_revision_id!==r.id)return 'Historique';
    return r.published_revision_id?'Brouillon · ancienne version publiée':'Brouillon';
  }
  async act(b:GradeBatchSummary,action:BatchAction){
    if(!this.canAction(b,action)||this.yearId===null)return;
    const messages={publish:'Publier les notes de ce lot aux parents ?',unpublish:'Retirer les notes de ce lot actuellement publiées ? Elles ne seront plus visibles par les parents.',restore:'Restaurer les versions de ce lot en brouillon ? Les notes visibles des parents resteront inchangées jusqu’à publication.'};
    if(!window.confirm(messages[action]))return;
    const y=this.yearId,page=this.batches?.page??0;this.busy=true;this.error='';this.success='';this.selectedRevision=null;this.history=null;this.batches=null;this.batchRows=null;this.events=null;
    try{
      const result=await firstValueFrom(this.api.action(b.id,action));if(this.destroyed)return;
      this.success=action==='publish'?(result.publishedCount??0)+' résultat(s) publié(s).':action==='unpublish'?(result.unpublishedCount??0)+' publication(s) retirée(s).':(result.restoredCount??0)+' résultat(s) restauré(s) en brouillon.';
      await this.read(async n=>{const r=await firstValueFrom(this.api.batches(y,page));if(!this.valid(n))return;this.batches=r;await this.fetchBatch(n,b.id);},'Opération effectuée. Actualisez pour consulter le résultat.');
    }catch(e){if(!this.destroyed){this.batch=null;this.error=this.message(e,'Opération impossible ou réponse perdue. Actualisez avant de réessayer.');}}
    finally{this.busy=false;}
  }
  async openRevision(r:OfficialRevision){this.selectedRevision=r;this.history=null;await this.historyPage(0);}
  async historyPage(page:number){
    if(!this.selectedRevision||this.busy||page<0)return;const id=this.selectedRevision.grade_id;this.history=null;
    await this.read(async n=>{const r=await firstValueFrom(this.api.history(id,page));if(this.valid(n))this.history=r;},'Impossible de charger les versions.');
  }
}

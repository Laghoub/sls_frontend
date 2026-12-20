import { Component, HostListener, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ExcellenceService } from './excellence.service';
import { SurveyReceiptStore } from './survey-receipt';
import { ExcellencePodiumComponent } from './excellence-podium.component';
import { PublishedPodium, publishedPodiums } from './excellence-podium';
import { Candidate, CYCLES, cycleName, Language, PublicStatus, SchoolClass, schoolDate, SurveyAnswer, SurveyForm, SurveyPayload, VoteCredentials, Winner } from './excellence.models';

type Mode = 'survey' | 'vote' | 'results';
@Component({
  selector:'app-excellence-public',standalone:true,imports:[CommonModule,FormsModule,RouterLink,ExcellencePodiumComponent],
  templateUrl:'./excellence-public.component.html',styleUrl:'./excellence-public.component.scss'
})
export class ExcellencePublicComponent implements OnInit, OnDestroy {
  private api=inject(ExcellenceService);
  private route=inject(ActivatedRoute);
  private receipts=new SurveyReceiptStore();
  private formRequest=0;
  private refreshTimer?: ReturnType<typeof setInterval>;
  private alive=true;
  private statusRequest=false;
  private surveyToken='';
  private surveyTokenCampaign:number|null=null;
  surveyCode='';
  accessBusy=false;
  mode:Mode='survey';
  lang:Language='fr';
  status:PublicStatus|null=null;
  loading=true;
  busy=false;
  error='';
  receipt:'checking'|'none'|'pending'|'submitted'|'unavailable'='checking';
  classes:SchoolClass[]=[];
  form:SurveyForm|null=null;
  formLoading=false;
  cycle='';
  classId:number|null=null;
  respondent:'PARENT'|'STUDENT'|null=null;
  step=1;
  questionAnswers:Record<number,SurveyAnswer>={};
  serviceAnswers:Record<string,SurveyAnswer>={};
  confirmed=false;
  readonly scores=Array.from({length:10},(_,i)=>i+1);
  readonly cycles=CYCLES.filter(c=>c.code!=='ALL');
  voteCredentials:VoteCredentials={code:'',lastName:'',firstName:''};
  query='';
  candidates:Candidate[]=[];
  selected:Candidate|null=null;
  searched=false;
  voted=false;
  voteConfirmed=false;
  winners:Winner[]=[];
  teacherPodiums:PublishedPodium[]=[];
  studentPodiums:PublishedPodium[]=[];
  get rtl(){return this.lang==='ar';}
  get filteredClasses(){return this.classes.filter(c=>!this.cycle||c.cycle_code===this.cycle);}
  get selectedClass(){return this.classes.find(c=>c.class_id===this.classId);}
  get campaignId(){return this.status?.campaignId;}
  get surveyAccessGranted(){return !!this.surveyToken&&this.surveyTokenCampaign===this.campaignId;}
  get normalizedSurveyCode(){return this.surveyCode.trim().toUpperCase();}
  get canAuthorizeSurvey(){return !!this.campaignId&&!!this.status?.open&&this.status.surveyCodeRequired===true
    &&this.receipt==='none'&&!this.accessBusy&&!this.busy&&!this.loading&&/^[A-HJ-NP-Z2-9]{6}$/.test(this.normalizedSurveyCode);}
  get voteDisclosureReady(){return this.status?.votePrivacy==='ADMIN_VISIBLE'&&this.status.voteDisclosureRequired===true;}
  get voteNotice(){return this.t(this.status?.voteNoticeFr||'Votre identité et votre choix sont consultables par l’administration, mais ne sont pas publiés.',
    this.status?.voteNoticeAr||'يمكن للإدارة الاطلاع على هويتكم واختياركم، ولن يُنشر اختياركم باسمكم.');}
  get responseCount(){return [...Object.values(this.questionAnswers),...Object.values(this.serviceAnswers)].filter(a=>a.score!==null||!!a.comment.trim()).length;}
  get canSearch(){return !!this.campaignId && !!this.status?.open && this.voteDisclosureReady && !this.busy && this.voteCredentials.code.trim().length===24
    && !!this.voteCredentials.lastName.trim() && !!this.voteCredentials.firstName.trim() && this.query.trim().length>=2;}
  t(fr:string,ar:string){return this.rtl?ar:fr;}
  cycleLabel(code:string){return cycleName(code,this.lang);}
  dateLabel(value?:string){return schoolDate(value,this.lang);}
  setLang(lang:Language){
    this.lang=lang;
    try{localStorage.setItem('site-language',lang);}catch{}
    document.documentElement.lang=lang;
    this.error='';
  }
  async ngOnInit(){
    this.mode=this.route.snapshot.data['mode'] as Mode || 'survey';
    try{this.lang=localStorage.getItem('site-language')==='ar'?'ar':'fr';}catch{}
    document.documentElement.lang=this.lang;
    await this.load();
    if(this.mode==='results')this.refreshTimer=setInterval(()=>{if(!this.status?.published&&!this.loading)void this.load(false);},60000);
  }
  ngOnDestroy(){this.alive=false;this.formRequest++;this.lockSurveyAccess();this.clearVote();if(this.refreshTimer)clearInterval(this.refreshTimer);}
  @HostListener('window:focus')
  onFocus(){if(this.mode==='survey'&&!this.busy&&this.campaignId)void this.readReceipt();}
  async load(showSpinner=true){
    if(this.statusRequest||this.busy||this.accessBusy)return;
    this.statusRequest=true;
    if(showSpinner){this.loading=true;this.error='';}
    try{
      const status=await firstValueFrom(this.api.status());
      if(!this.alive)return;
      const previousCampaign=this.campaignId;
      this.status=status;
      if(this.mode==='survey'){
        if(previousCampaign!==status.campaignId){
          this.lockSurveyAccess();this.clearForm();this.classes=[];this.step=1;this.classId=null;this.cycle='';this.respondent=null;this.receipt='checking';
        }
        if(status.campaignId){
          await this.readReceipt();
          if(status.open&&this.receipt==='none'&&this.surveyAccessGranted){
            try{
              const rows=await firstValueFrom(this.api.publicClasses(status.campaignId,this.surveyToken));
              if(this.alive&&this.campaignId===status.campaignId)this.classes=rows;
            }catch(err){
              if(err instanceof HttpErrorResponse&&err.status===403)this.expiredAccess();
              else throw err;
            }
          }
        }
        if(!status.open)this.lockSurveyAccess();
      }
      if(this.mode==='results'&&status.campaignId){
        // Never show a published state before successfully reading the authorized results.
        this.status={...status,published:false};
        const result=await firstValueFrom(this.api.publicResults(status.campaignId));
        if(!this.alive)return;
        this.status=result;
        this.winners=result.published?(result.winners??[]):[];
        this.teacherPodiums=publishedPodiums(this.winners,'TEACHER');
        this.studentPodiums=publishedPodiums(this.winners,'STUDENT');
      }
    }catch{if(this.alive)this.error=this.t('Impossible de charger la campagne. Réessayez dans quelques instants.','تعذّر تحميل الحملة. حاول مرة أخرى بعد قليل.');}
    finally{this.statusRequest=false;this.loading=false;}
  }
  private async readReceipt(){
    const id=this.campaignId;if(!id)return;
    try{const receipt=await this.receipts.read(id);if(this.campaignId===id&&!this.busy)this.receipt=receipt??'none';}
    catch{if(this.campaignId===id&&!this.busy)this.receipt='unavailable';}
  }
  private lockSurveyAccess(){
    this.surveyToken='';this.surveyTokenCampaign=null;this.surveyCode='';this.confirmed=false;
  }
  private expiredAccess(){
    this.lockSurveyAccess();
    this.error=this.t('Votre accès a expiré ou le code a changé. Saisissez de nouveau le code. Vos réponses saisies sont conservées sur cette page.',
      'انتهت صلاحية الدخول أو تغيّر الرمز. أدخلوا الرمز مجدداً. تبقى إجاباتكم محفوظة في هذه الصفحة.');
  }
  surveyCodeChanged(){this.error='';}
  async authorizeSurvey(){
    const id=this.campaignId,code=this.normalizedSurveyCode;
    if(!id||!this.canAuthorizeSurvey)return;
    this.accessBusy=true;this.error='';
    try{
      const grant=await firstValueFrom(this.api.surveyAccess(id,code));
      if(!grant.accepted||!grant.accessToken)throw new Error('UNCONFIRMED');
      const classes=await firstValueFrom(this.api.publicClasses(id,grant.accessToken));
      if(!this.alive||this.campaignId!==id)return;
      this.classes=classes;
      this.surveyToken=grant.accessToken;this.surveyTokenCampaign=id;this.surveyCode='';
      // Another tab may already have sent its questionnaire while this code was checked.
      await this.readReceipt();
      if(this.receipt!=='none')this.lockSurveyAccess();
    }catch(err){
      if(this.alive&&this.campaignId===id){
        this.surveyToken='';this.surveyTokenCampaign=null;
        if(err instanceof HttpErrorResponse){
          if(err.status===403)this.error=this.t('Code incorrect, expiré ou remplacé. Vérifiez le dernier code transmis par l’établissement.','الرمز غير صحيح أو منتهي أو تم استبداله. تحقّقوا من آخر رمز أرسلته المؤسسة.');
          else if(err.status===429)this.error=this.t('Trop de tentatives ou serveur occupé. Patientez une minute avant de réessayer.','محاولات كثيرة أو الخادم مشغول. انتظروا دقيقة ثم حاولوا مجدداً.');
          else if(err.status===409)this.error=this.t('L’accès à l’enquête n’est pas encore disponible. Contactez l’établissement ou actualisez la page.','الدخول إلى الاستبيان غير متاح حالياً. تواصلوا مع المؤسسة أو حدّثوا الصفحة.');
          else this.error=this.t('Impossible de vérifier le code. Réessayez.','تعذّر التحقق من الرمز. حاولوا مجدداً.');
        }else this.error=this.t('Impossible de vérifier le code. Réessayez.','تعذّر التحقق من الرمز. حاولوا مجدداً.');
      }
    }finally{if(this.alive)this.accessBusy=false;}
  }
  changeCycle(){this.classId=null;this.clearForm();}
  changeClass(){this.clearForm();}
  private clearForm(){this.formRequest++;this.form=null;this.formLoading=false;this.questionAnswers={};this.serviceAnswers={};this.confirmed=false;this.error='';}
  async startSurvey(){
    const id=this.campaignId,classId=this.classId;
    if(!id||!classId||!this.respondent||this.formLoading||this.receipt!=='none'||!this.surveyAccessGranted||!this.status?.open)return;
    if(this.form){this.goStep(2);return;}
    const request=++this.formRequest;
    this.formLoading=true;this.error='';
    try{
      const form=await firstValueFrom(this.api.form(id,classId,this.surveyToken));
      if(!this.alive||request!==this.formRequest)return;
      this.form=form;
      this.questionAnswers={};this.serviceAnswers={};
      for(const q of form.questions)this.questionAnswers[q.id]={score:null,comment:''};
      for(const s of form.services)this.serviceAnswers[s.code]={score:null,comment:''};
      this.goStep(2);
    }catch(err){
      if(request===this.formRequest){
        if(err instanceof HttpErrorResponse&&err.status===403)this.expiredAccess();
        else this.error=this.t('Le questionnaire n’a pas pu être chargé. Vérifiez que la campagne est ouverte.','تعذّر تحميل الاستبيان. تأكد من أن الحملة مفتوحة.');
      }
    }
    finally{if(request===this.formRequest)this.formLoading=false;}
  }
  goStep(step:number){this.step=step;this.confirmed=false;this.error='';window.scrollTo({top:0,behavior:'smooth'});}
  async submitSurvey(){
    const id=this.campaignId,classId=this.classId,respondent=this.respondent,token=this.surveyToken;
    if(!id||!classId||!respondent||!this.confirmed||!this.responseCount||this.busy||this.receipt!=='none'||!this.status?.open||!this.surveyAccessGranted)return;
    this.busy=true;this.error='';
    let reserved=false;
    try{
      reserved=await this.receipts.reserve(id);
      if(!reserved){this.receipt=(await this.receipts.read(id))??'pending';return;}
      this.receipt='pending';
    }catch{
      this.receipt='unavailable';this.error=this.t('Le navigateur ne permet pas de vérifier la participation unique. Aucun envoi effectué.','لا يمكن التحقق من المشاركة الواحدة في هذا المتصفح. لم يتم الإرسال.');return;
    }finally{if(!reserved)this.busy=false;}
    // No answer content or identity is persisted on the device.
    const payload:SurveyPayload={
      classId,respondent,
      ratings:Object.entries(this.questionAnswers).map(([questionId,a])=>({questionId:Number(questionId),score:a.score,comment:a.comment.trim()})).filter(a=>a.score!==null||a.comment.length>0),
      services:Object.entries(this.serviceAnswers).map(([serviceCode,a])=>({serviceCode,score:a.score,comment:a.comment.trim()})).filter(a=>a.score!==null||a.comment.length>0)
    };
    try{
      const result=await firstValueFrom(this.api.submit(id,payload,token));
      if(!result.accepted) throw new Error('UNCONFIRMED');
      this.receipt='submitted';
      try{await this.receipts.mark(id,'submitted');}catch{/* pending receipt still prevents a duplicate */}
      this.questionAnswers={};this.serviceAnswers={};this.form=null;this.lockSurveyAccess();
      window.scrollTo({top:0,behavior:'smooth'});
    }catch(err){
      // A clear client/validation rejection means the transaction was not accepted.
      // For a timeout, network or server error the commit status is unknown: keep the receipt.
      if(err instanceof HttpErrorResponse && [400,403,404,409,422].includes(err.status)){
        try{await this.receipts.mark(id,null);this.receipt='none';}
        catch{this.receipt='pending';}
        if(err.status===403)this.expiredAccess();
        else this.error=this.t('La réponse a été refusée. Vérifiez les champs ou la période de participation.','تم رفض الرد. تحقق من الحقول أو فترة المشاركة.');
      }else{
        this.receipt='pending';
        this.error=this.t('La réception du questionnaire n’a pas pu être confirmée. Pour éviter un doublon, ne renvoyez pas de réponse.','لم يتم تأكيد استلام الاستبيان. لتجنب التكرار، لا ترسل رداً آخر.');
      }
    }finally{this.busy=false;}
  }
  credentialChanged(){this.candidates=[];this.selected=null;this.searched=false;this.voteConfirmed=false;this.error='';}
  queryChanged(){this.candidates=[];this.selected=null;this.searched=false;this.voteConfirmed=false;this.error='';}
  private get credential():VoteCredentials{return {code:this.voteCredentials.code.trim(),lastName:this.voteCredentials.lastName.trim(),firstName:this.voteCredentials.firstName.trim()};}
  async search(){
    if(!this.canSearch||!this.campaignId)return;
    this.busy=true;this.error='';this.searched=false;this.selected=null;this.voteConfirmed=false;this.candidates=[];
    try{this.candidates=await firstValueFrom(this.api.search(this.campaignId,this.credential,this.query.trim()));this.searched=true;}
    catch(err){this.voteError(err);}
    finally{this.busy=false;}
  }
  choose(candidate:Candidate){if(!this.busy){this.selected=candidate;this.voteConfirmed=false;}}
  async castVote(){
    if(!this.selected||!this.campaignId||!this.voteConfirmed||this.busy||this.voted||!this.voteDisclosureReady||!this.status?.open)return;
    this.busy=true;this.error='';
    try{
      const result=await firstValueFrom(this.api.vote(this.campaignId,this.credential,this.selected.id,this.voteConfirmed));
      if(!result.accepted)throw new Error('UNCONFIRMED');
      this.voted=true;this.clearVote();window.scrollTo({top:0,behavior:'smooth'});
    }catch(err){this.voteError(err);}
    finally{this.busy=false;}
  }
  private clearVote(){this.voteCredentials={code:'',lastName:'',firstName:''};this.query='';this.selected=null;this.candidates=[];this.voteConfirmed=false;}
  private voteError(err:unknown){
    if(err instanceof HttpErrorResponse){
      const reason=[err.error?.message,err.error?.detail,err.error?.code].filter(x=>typeof x==='string').join(' ');
      if(reason.includes('VOTE_DISCLOSURE_REQUIRED')){this.error=this.t('Confirmez que vous avez compris les conditions de confidentialité du vote.','أكدوا فهمكم لشروط سرية التصويت.');return;}
      if(err.status===403){this.error=this.t('Code, nom ou prénom incorrect, ou code révoqué.','الرمز أو اللقب أو الاسم غير صحيح، أو تم إلغاء الرمز.');return;}
      if(err.status===409){this.error=this.t('Vote indisponible : vous avez déjà voté avec votre compte ou votre code, ou la campagne est fermée.','التصويت غير متاح: سبق لكم التصويت بالحساب أو الرمز، أو أُغلقت الحملة.');return;}
    }
    this.error=this.t('Impossible de confirmer cette opération. Réessayez avec le même code. Un enseignant ne peut voter qu’une fois, même avec son compte.','تعذّر تأكيد العملية. حاول مرة أخرى بنفس الرمز. لا يمكن للأستاذ التصويت أكثر من مرة، حتى باستعمال حسابه.');
  }
}

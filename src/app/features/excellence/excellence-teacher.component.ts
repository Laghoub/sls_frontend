import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ExcellenceService } from './excellence.service';
import { Candidate, CycleCode, cycleName, schoolDate, TeacherVoteStatus } from './excellence.models';

@Component({
  selector:'app-excellence-teacher',standalone:true,imports:[CommonModule,FormsModule,RouterLink],
  templateUrl:'./excellence-teacher.component.html',styleUrl:'./excellence-teacher.component.scss'
})
export class ExcellenceTeacherComponent implements OnInit,OnDestroy {
  private api=inject(ExcellenceService);
  private alive=true;
  status:TeacherVoteStatus|null=null;
  loading=true;
  busy=false;
  error='';
  cycle:CycleCode|null=null;
  query='';
  candidates:Candidate[]=[];
  searched=false;
  selected:Candidate|null=null;
  confirmed=false;
  cycleLabel=cycleName;
  dateLabel=schoolDate;
  get disclosureReady(){return this.status?.votePrivacy==='ADMIN_VISIBLE'&&this.status.voteDisclosureRequired===true;}
  get voteNotice(){return this.status?.voteNoticeFr||'Votre identité et votre choix sont consultables par l’administration, mais ne sont pas publiés.';}
  get canVote(){return !!this.status?.campaignId&&this.status.open&&this.status.eligible&&!this.status.voted&&this.disclosureReady;}
  get canSearch(){return this.canVote&&!!this.cycle&&this.query.trim().length>=2&&!this.busy&&!this.loading;}
  ngOnInit(){void this.load();}
  ngOnDestroy(){this.alive=false;this.clearChoice();this.query='';}
  private clearChoice(){this.candidates=[];this.selected=null;this.searched=false;this.confirmed=false;}
  changeCycle(){this.query='';this.clearChoice();this.error='';}
  changeQuery(){this.clearChoice();this.error='';}
  choose(c:Candidate){if(!this.busy&&!this.loading&&this.canVote){this.selected=c;this.confirmed=false;}}
  async load(){
    if(this.busy)return;
    this.loading=true;this.error='';this.clearChoice();this.query='';
    // Do not allow another submission while the server status is unknown.
    this.status=null;this.cycle=null;
    try{const s=await firstValueFrom(this.api.teacherStatus());if(this.alive)this.applyStatus(s);}
    catch(err){if(this.alive)this.error=this.errorMessage(err);}
    finally{if(this.alive)this.loading=false;}
  }
  private applyStatus(s:TeacherVoteStatus){
    this.status=s;
    this.cycle=s.votingCycle??(s.cycles.length===1?s.cycles[0]:null);
    if(s.voted){this.clearChoice();this.query='';}
  }
  async search(){
    if(!this.canSearch||!this.status?.campaignId||!this.cycle)return;
    const id=this.status.campaignId,cycle=this.cycle,query=this.query.trim();
    this.clearChoice();this.error='';this.busy=true;
    try{
      const data=await firstValueFrom(this.api.teacherSearch(id,cycle,query));
      if(this.alive){this.candidates=data;this.searched=true;}
    }catch(err){
      if(this.alive){this.error=this.errorMessage(err);if(err instanceof HttpErrorResponse&&[403,409].includes(err.status))await this.reconcile();}
    }finally{if(this.alive)this.busy=false;}
  }
  async vote(){
    if(!this.canVote||!this.status?.campaignId||!this.cycle||!this.selected||!this.confirmed||this.busy||this.loading)return;
    const id=this.status.campaignId,cycle=this.cycle,candidateId=this.selected.id;
    this.busy=true;this.error='';
    try{
      const result=await firstValueFrom(this.api.teacherVote(id,cycle,candidateId,this.confirmed));
      if(!result.accepted)throw new Error('UNCONFIRMED');
      if(this.alive&&this.status){this.status={...this.status,voted:true,votingCycle:cycle};this.clearChoice();this.query='';}
    }catch(err){
      if(this.alive){this.error=this.errorMessage(err);await this.reconcile();}
    }finally{if(this.alive)this.busy=false;}
  }
  // An error may arrive after the DB commit, or a code may have been used on another device.
  private async reconcile(){
    this.status=null;this.cycle=null;this.clearChoice();this.query='';
    try{
      const status=await firstValueFrom(this.api.teacherStatus());
      if(this.alive){this.applyStatus(status);if(status.voted)this.error='';}
    }catch{if(this.alive)this.error='Impossible de vérifier l’état du vote. Actualisez la page avant toute nouvelle tentative.';}
  }
  private errorMessage(err:unknown):string{
    if(err instanceof HttpErrorResponse){
      const reason=[err.error?.message,err.error?.detail,err.error?.code].filter(x=>typeof x==='string').join(' ');
      if(reason.includes('VOTE_DISCLOSURE_REQUIRED'))return 'Confirmez que vous avez compris les conditions de confidentialité du vote.';
      if(reason.includes('ALREADY_VOTED'))return 'Votre vote a déjà été enregistré.';
      if(reason.includes('VOTING_CYCLE_MISMATCH'))return 'Le cycle de vote ne correspond pas à votre affectation. Actualisez la campagne.';
      if(reason.includes('CAMPAIGN_NOT_OPEN'))return 'La campagne de vote est fermée.';
      if(reason.includes('INVALID_CANDIDATE'))return 'Cet élève n’est plus éligible. Lancez une nouvelle recherche.';
      if(err.status===401)return 'Votre session a expiré. Reconnectez-vous.';
      if(err.status===403)return 'Votre compte enseignant ne permet pas de participer à cette campagne.';
      if(err.status===409)return 'Le vote n’est plus disponible. Vérification de votre participation…';
      if(err.status===400)return 'Vérifiez le cycle et l’élève sélectionné.';
    }
    return 'L’opération n’a pas pu être confirmée. Votre participation sera vérifiée avant tout nouveau vote.';
  }
}

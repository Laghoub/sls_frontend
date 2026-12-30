import { AuthService } from '../../core/config/auth/services/auth.service';
import { hasAdministrativePermission } from '../../core/admin-module-access';
import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { BulletinService } from './bulletin.service';
import { BulletinTableComponent } from './bulletin-table.component';
import { ExternalClass, InternalClass, Page } from './digitization.models';
import { AdminBulletin, BulletinConfiguration, BulletinStatistics, DispenseChoice, bulletinStatus, profileLabel } from './bulletin.models';

@Component({selector:'app-bulletin-admin',standalone:true,imports:[CommonModule,FormsModule,BulletinTableComponent],
  templateUrl:'./bulletin-admin.component.html',styleUrl:'./bulletin-admin.component.scss'})
export class BulletinAdminComponent implements OnChanges,OnDestroy {
  @Input({required:true}) year!:number;
  @Input() groups:ExternalClass[]=[];
  @Input() internalClasses:InternalClass[]=[];
  private auth=inject(AuthService);
  get canManage(){return hasAdministrativePermission(this.auth,'NUMERISATION_BULLETINS_GERER');}
  private api=inject(BulletinService);
  readonly bulletinStatus=bulletinStatus;readonly profileLabel=profileLabel;
  readonly size=15;mode:'class'|'statistics'='class';term=1;groupId:number|null=null;published=false;
  cycle='';classFilter:number|null=null;busy=false;error='';success='';private alive=true;private generation=0;
  config:BulletinConfiguration|null=null;chosenProfile='';confirmConfig=false;dirty=false;rulePage=0;
  results:Page<AdminBulletin>|null=null;stats:Page<BulletinStatistics>|null=null;selected:AdminBulletin|null=null;selectedStat:BulletinStatistics|null=null;statSubjectPage=0;
  dispenseKey='';dispenseChoice:DispenseChoice='AUTO';
  ngOnChanges(){this.groupId=this.groups.find(g=>g.id===this.groupId&&g.class_group_id!==null)?.id??this.mappedGroups[0]?.id??null;this.reset();void this.load();}
  ngOnDestroy(){this.alive=false;++this.generation;}
  isBonus(key:string){return key==="project"||key==="read";}
  get mappedGroups(){return this.groups.filter(g=>g.class_group_id!==null);}
  get statsClasses(){return this.internalClasses.filter(c=>!this.cycle||c.cycle_code===this.cycle);}
  get rules(){return this.config?.subjects.slice(this.rulePage*this.size,(this.rulePage+1)*this.size)??[];}
  get rulePages(){return Math.max(1,Math.ceil((this.config?.subjects.length??0)/this.size));}
  get canConfigure(){return this.canManage && !!this.config && this.config.availableProfiles.includes(this.config.profile) && this.confirmConfig && !this.busy &&
    (this.config.profile==='1AP'||this.config.subjects.some(s=>s.included&&!this.isBonus(s.key))) && this.config.subjects.every(s=>((!s.included||this.isBonus(s.key)||this.config?.profile==='1AP')&&s.coefficient==null)||
      (s.coefficient!=null&&Number.isFinite(s.coefficient)&&s.coefficient>0&&s.coefficient<=100));}
  get dispenseSubjects(){return this.selected?.subjects.filter(s=>!this.isBonus(s.key))??[];}
  private reset(){this.config=null;this.chosenProfile='';this.confirmConfig=false;this.dirty=false;this.rulePage=0;this.results=null;this.stats=null;this.selected=null;this.selectedStat=null;this.error='';this.success='';}
  private current(n:number){return this.alive&&n===this.generation;}
  private async run(work:(n:number)=>Promise<void>){const n=++this.generation;this.busy=true;this.error='';
    try{await work(n);}catch(e:any){if(this.current(n))this.error=e?.error?.message||e?.error?.detail||'Impossible de terminer cette opération.';}
    finally{if(this.current(n))this.busy=false;}}
  async load(page=0,keepConfig=false){
    this.selected=null;this.selectedStat=null;this.success='';
    await this.run(async n=>{
      if(this.mode==='statistics'){
        this.stats=null;const r=await firstValueFrom(this.api.statistics(this.year,this.term,this.cycle,this.classFilter,this.published,page));
        if(this.current(n))this.stats=r;return;
      }
      const c=this.groupId;if(c===null)return;
      this.results=null;
      if(!keepConfig){this.config=null;this.confirmConfig=false;this.rulePage=0;
        const cfg=await firstValueFrom(this.api.configuration(c,this.term));if(!this.current(n))return;this.applyConfig(cfg);}
      const r=await firstValueFrom(this.api.results(c,this.term,this.published,page));if(this.current(n))this.results=r;
    });
  }
  private applyConfig(c:BulletinConfiguration){this.config=c;this.chosenProfile=c.profile;this.confirmConfig=false;this.dirty=false;this.rulePage=0;}
  changeContext(){this.reset();void this.load();}
  changeCycle(){this.classFilter=null;this.changeContext();}
  changed(){if(!this.canManage)return;this.dirty=true;this.confirmConfig=false;}
  async selectProfile(){if(!this.canManage)return;
    if(!this.groupId||!this.chosenProfile||this.busy)return;
    if(this.dirty&&!window.confirm('Abandonner les modifications des coefficients non enregistrées ?')){this.chosenProfile=this.config?.profile||'';return;}
    await this.run(async n=>{const c=await firstValueFrom(this.api.configuration(this.groupId!,this.term,this.chosenProfile));if(this.current(n)){this.applyConfig(c);this.dirty=true;}});
  }
  async saveConfig(){
    if(!this.canConfigure||this.groupId===null||!this.config)return;
    if(!window.confirm('Confirmer les matières et coefficients de cette classe pour ce trimestre ? Les moyennes des bulletins publiés peuvent changer.'))return;
    const id=this.groupId,term=this.term,c=this.config;
    await this.run(async n=>{const saved=await firstValueFrom(this.api.configure(id,term,c));if(!this.current(n))return;this.applyConfig(saved);this.selected=null;
      const result=await firstValueFrom(this.api.results(id,term,this.published,0));if(this.current(n)){this.results=result;this.success='Configuration enregistrée. Moyennes recalculées.';}});
  }
  open(r:AdminBulletin){this.selected=r;this.dispenseKey='';this.dispenseChoice='AUTO';}
  changeDispense(){this.dispenseChoice=this.selected?.subjects.find(s=>s.key===this.dispenseKey)?.dispenseChoice??'AUTO';}
  async saveDispense(){if(!this.canManage)return;
    const r=this.selected;if(!r||!this.dispenseKey||!this.config?.confirmed||this.dirty||this.busy)return;
    if(!window.confirm('Confirmer ce réglage individuel de dispense ? Il affecte le calcul des moyennes.'))return;
    const page=this.results?.page??0;
    await this.run(async n=>{await firstValueFrom(this.api.dispense(r.roster_id,this.term,this.dispenseKey,this.dispenseChoice));if(!this.current(n))return;
      const p=await firstValueFrom(this.api.results(r.externalClassId,this.term,this.published,page));if(!this.current(n))return;this.results=p;this.selected=p.content.find(x=>x.roster_id===r.roster_id)??null;this.success='Dispense enregistrée. Moyenne recalculée.';});
  }
  openStat(s:BulletinStatistics){this.selectedStat=s;this.statSubjectPage=0;}
  openClass(s:BulletinStatistics){if(!this.mappedGroups.some(g=>g.id===s.id))return;this.groupId=s.id;this.mode='class';this.changeContext();}
  pages<T>(p:Page<T>|null){return Math.max(1,Math.ceil((p?.totalElements??0)/this.size));}
  percent(n:number,total:number){return total?Math.round(n*100/total):0;}
}

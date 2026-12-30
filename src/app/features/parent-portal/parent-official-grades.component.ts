import { Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ParentPortalService } from './parent-portal.service';
import { Bulletin } from '../digitization/bulletin.models';
import { ParentBulletinAnalysisComponent } from './parent-bulletin-analysis.component';
import { BulletinTableComponent } from '../digitization/bulletin-table.component';

@Component({selector:'app-parent-official-grades',standalone:true,imports:[CommonModule,FormsModule,BulletinTableComponent,ParentBulletinAnalysisComponent],
  templateUrl:'./parent-official-grades.component.html',styleUrl:'./parent-official-grades.component.scss'})
export class ParentOfficialGradesComponent implements OnChanges, OnDestroy {
  @Input() studentId:number|null=null;
  private api=inject(ParentPortalService);
  private request?:Subscription;
  private generation=0;
  loading=false;error='';rows:Bulletin[]=[];
  yearId:number|null=null;term:number|null=null;
  ngOnChanges(){this.load();}
  ngOnDestroy(){++this.generation;this.request?.unsubscribe();}
  load(){
    const n=++this.generation;this.request?.unsubscribe();this.rows=[];this.yearId=null;this.term=null;this.error='';this.loading=false;
    const id=this.studentId;if(id===null)return;
    this.loading=true;
    this.request=this.api.officialBulletins(id).subscribe({
      next:r=>{
        if(n!==this.generation||id!==this.studentId)return;
        this.rows=r||[];this.yearId=this.years[0]?.id??null;this.term=this.terms[0]??null;this.loading=false;
      },
      error:()=>{if(n!==this.generation||id!==this.studentId)return;this.loading=false;this.error='Impossible de charger les bulletins officiels. Veuillez réessayer.';}
    });
  }
  get years(){
    const values=new Map<number,string>();
    for(const r of this.rows)values.set(r.schoolYearId,r.schoolYear||String(r.schoolYearId));
    return Array.from(values,([id,label])=>({id,label})).sort((a,b)=>b.label.localeCompare(a.label)||b.id-a.id);
  }
  get terms(){return [...new Set(this.rows.filter(r=>r.schoolYearId===this.yearId).map(r=>r.term))].sort((a,b)=>b-a);}
  changeYear(){this.term=this.terms[0]??null;}
  get filtered(){return this.rows.filter(r=>r.schoolYearId===this.yearId&&r.term===this.term);}
  trackBulletin(_i:number,b:Bulletin){return b.externalClassId+'-'+b.term;}
}

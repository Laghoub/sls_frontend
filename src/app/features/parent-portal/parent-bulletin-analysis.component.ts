import { Component, Input, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AnalysisBand, AnalysisSubject, BulletinAnalysis } from '../digitization/bulletin-analysis.models';

@Component({selector:'app-parent-bulletin-analysis',standalone:true,imports:[CommonModule,FormsModule],
  templateUrl:'./parent-bulletin-analysis.component.html',styleUrl:'./parent-bulletin-analysis.component.scss'})
export class ParentBulletinAnalysisComponent implements OnChanges {
  @Input({required:true}) analysis!:BulletinAnalysis;
  lang:'fr'|'ar'='fr';
  comparisonKey:string|null=null;
  historyKey:string|null=null;
  showAllSubjects=false;
  readonly visibleLimit=15;
  ngOnChanges(){
    this.showAllSubjects=false;
    // Prefer a priority subject when components exist there; never use another child's selection.
    this.comparisonKey=this.analysis.priorities.find(s=>this.analysis.assessmentComparison.some(c=>c.key===s.key))?.key
      ??this.analysis.assessmentComparison[0]?.key??null;
    this.historyKey=this.analysis.priorities.find(s=>this.analysis.subjectHistory.some(c=>c.key===s.key))?.key
      ??this.analysis.subjectHistory[0]?.key??null;
  }
  t(fr:string,ar:string){return this.lang==='ar'?ar:fr;}
  get graded(){return this.analysis.subjectScores.filter(s=>s.included&&!s.exempt&&!s.bonus&&s.average!=null);}
  get displayedSubjects(){return this.showAllSubjects?this.graded:this.graded.slice(0,this.visibleLimit);}
  get distributionTotal(){return this.analysis.distribution.reduce((n,r)=>n+r.count,0);}
  get weakCount(){return this.analysis.distribution.find(d=>d.band==='PRIORITY')?.count??0;}
  get strongCount(){return this.analysis.distribution.find(d=>d.band==='STRENGTH')?.count??0;}
  get comparison(){return this.analysis.assessmentComparison.find(s=>s.key===this.comparisonKey);}
  get comparisonBars(){
    const s=this.comparison;if(!s)return [];
    return [
      {label:this.t('Contrôle continu','التقويم المستمر'),score:s.controlContinuous,kind:'continuous'},
      {label:this.t('Devoirs (moyenne)','متوسط الفروض'),score:s.testsAverage,kind:'test'},
      {label:this.t('TP / Oral','الأعمال التطبيقية / الشفهي'),score:s.practicalOrOral,kind:'practical'},
      {label:this.t('Examen','الاختبار'),score:s.exam,kind:'exam'}
    ].filter(r=>r.score!=null);
  }
  get selectedHistory(){return this.analysis.subjectHistory.find(s=>s.key===this.historyKey);}
  get hasHistory(){return this.analysis.history.some(p=>p.average!=null);}
  get hasGraphData(){return this.graded.length>0||this.analysis.assessmentComparison.length>0||this.hasHistory;}
  get trendAvailable(){return this.analysis.trend.comparable&&this.analysis.trend.change!=null;}
  get trendText(){
    if(!this.trendAvailable)return this.t('Pas encore de comparaison valable','لا توجد مقارنة صالحة بعد');
    const change=this.analysis.trend.change!;
    if(change>0)return this.t('En progression','في تحسن');
    if(change<0)return this.t('À consolider','يحتاج إلى تعزيز');
    return this.t('Stable','مستقر');
  }
  subjectName(s:{subject:string;subjectAr:string}){return this.lang==='ar'?(s.subjectAr||s.subject):s.subject;}
  bandLabel(b:AnalysisBand){
    return b==='STRENGTH'?this.t('Point fort','نقطة قوة'):
      b==='CONSOLIDATE'?this.t('À consolider','للتثبيت'):
      b==='PRIORITY'?this.t('À renforcer','يحتاج إلى تعزيز'):this.t('Non disponible','غير متاح');
  }
  bandClass(b:AnalysisBand){return b==='STRENGTH'?'strong':b==='PRIORITY'?'priority':'consolidate';}
  percent(value:number|null,max=20){return value==null||!max?0:Math.min(100,Math.max(0,100*value/max));}
  signed(value:number|null){if(value==null)return '—';return (value>0?'+':'')+new Intl.NumberFormat(this.lang==='ar'?'ar-DZ':'fr-FR',{maximumFractionDigits:2}).format(value);}
  number(value:number|null,digits=2){return value==null?'—':new Intl.NumberFormat(this.lang==='ar'?'ar-DZ':'fr-FR',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);}
}

import {CommonModule} from '@angular/common';
import {Component, OnInit, inject} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {API_CONFIG} from '../../core/api.config';
import {SchoolYearService} from '../school/school-years/services/school-year.service';
import {SchoolYear} from '../school/school-years/models/school-year.model';
import {PaginatedTableDirective} from '../../shared/directives/paginated-table.directive';
import {downloadPdf} from '../../shared/download-pdf';
type Row={expected_count:number;entered_count:number;missing_count:number;completion_percent:number;class_group_id?:number;class_name?:string;teacher_id?:number;teacher_name?:string;subject_id?:number;subject_name?:string};
type Stats={summary:Row;classes:Row[];teachers:Row[];assignments:Row[]};
@Component({standalone:true,imports:[CommonModule,FormsModule,PaginatedTableDirective],templateUrl:'./grade-statistics.component.html',styleUrl:'./evaluation-statistics.component.scss'})
export class GradeStatisticsComponent implements OnInit {
 private http=inject(HttpClient); private yearsApi=inject(SchoolYearService); private base=`${API_CONFIG.baseUrl}/grade-statistics`;
 years:SchoolYear[]=[]; year=0; from=''; to=''; type='DEVOIR'; classId=0; teacherId=0; subjectId=0; busy=false; exporting=false; error=''; data?:Stats; options:Row[]=[]; view:'classes'|'teachers'|'assignments'='assignments';
 private loadedParams?:Record<string,string>;
 ngOnInit(){this.yearsApi.getAll().subscribe({next:y=>{this.years=y;this.year=(y.find(x=>x.currentYear)||y[0])?.id||0;this.changeYear();},error:()=>this.error='Chargement des années impossible.'});}
 changeYear(){const y=this.years.find(x=>x.id===this.year);this.from=y?.startDate?.slice(0,10)||'';this.to=y?.endDate?.slice(0,10)||'';this.resetOptions();}
 resetOptions(){this.classId=0;this.teacherId=0;this.subjectId=0;this.options=[];this.data=undefined;this.loadedParams=undefined;}
 get valid(){return !!this.year&&!!this.from&&!!this.to&&this.from<=this.to;}
 get params():Record<string,string>{const p:Record<string,string>={schoolYearId:String(this.year),from:this.from,to:this.to,type:this.type};if(this.classId)p['classGroupId']=String(this.classId);if(this.teacherId)p['teacherId']=String(this.teacherId);if(this.subjectId)p['subjectId']=String(this.subjectId);return p;}
 get current(){return !!this.loadedParams&&JSON.stringify(this.loadedParams)===JSON.stringify(this.params);}
 get rows(){return this.data?.[this.view]||[];}
 choices(id:'class_group_id'|'teacher_id'|'subject_id',name:'class_name'|'teacher_name'|'subject_name'){return [...new Map(this.options.filter(r=>r[id]!=null).map(r=>[r[id]!,r[name]||String(r[id])])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));}
 load(){if(!this.valid||this.busy)return;this.busy=true;this.error='';this.data=undefined;this.loadedParams=undefined;const params=this.params;this.http.get<Stats>(this.base,{params}).subscribe({next:r=>{this.data=r;this.loadedParams=params;if(!params['classGroupId']&&!params['teacherId']&&!params['subjectId'])this.options=r.assignments;this.busy=false;},error:()=>{this.busy=false;this.error='Impossible de charger les statistiques.';}});}
 exportPdf(){if(!this.current||this.exporting||this.busy)return;this.exporting=true;this.http.get(`${this.base}/pdf`,{params:this.params,responseType:'blob'}).subscribe({next:b=>{downloadPdf(b,'statistiques-notes.pdf');this.exporting=false;},error:()=>{this.exporting=false;this.error='Export PDF impossible.';}});}
}

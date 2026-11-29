import {downloadPdf} from '../../shared/download-pdf';
import {CommonModule} from '@angular/common';
import {Component, OnInit, inject} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {HttpClient} from '@angular/common/http';
import {ActivatedRoute} from '@angular/router';
import {API_CONFIG} from '../../core/api.config';
import {AuthService} from '../../core/config/auth/services/auth.service';
import {SchoolYearService} from '../school/school-years/services/school-year.service';
interface Teacher {id:number; first_name:string; last_name:string; employee_number?:string}
interface Assignment extends Teacher {teacher_id:number; published:boolean}
interface Entry {entry_id:number; class_group_id:number; class_name:string; cycle_code:string; subject_name:string; assessment_date:string|number[]; start_time:string; end_time:string; room?:string; assignments?:Assignment[]; term:number}
@Component({standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./exam-invigilation.component.html',styleUrls:['./assessment-planning.component.scss','./exam-invigilation.component.scss']})
export class ExamInvigilationComponent implements OnInit {
 private http=inject(HttpClient); private auth=inject(AuthService); private yearsApi=inject(SchoolYearService); private route=inject(ActivatedRoute);
 private base=`${API_CONFIG.baseUrl}/exam-invigilation`;
 mine=this.route.snapshot.data['mine']===true; years:{id:number;label:string}[]=[]; year=0; term=0; date=''; className=''; rows:Entry[]=[]; selected:Entry|null=null; teachers:Teacher[]=[]; teacherId=0; teacherQuery=''; busy=false; error=''; success='';
 get canWrite(){return this.auth.hasRole('ADMIN')||this.auth.hasPermission('SURVEILLANCE_EXAMEN_AFFECTER')}
 classId=0; exporting=false;
 get personalClasses(){return [...new Set(this.rows.map(r=>r.class_name))].sort();}
 get classes(){return [...new Map(this.rows.map(r=>[r.class_group_id,r.class_name])).entries()].sort((a,b)=>a[1].localeCompare(b[1]));}
 exportPdf(){if(this.mine||!this.year||this.exporting)return;const params:Record<string,string>={schoolYearId:String(this.year)};if(this.term)params['term']=String(this.term);if(this.date)params['date']=this.date;if(this.classId)params['classGroupId']=String(this.classId);this.exporting=true;this.http.get(`${this.base}/pdf`,{params,responseType:'blob'}).subscribe({next:b=>{downloadPdf(b,'surveillances-examens.pdf');this.exporting=false;},error:()=>{this.exporting=false;this.error='Export PDF impossible.';}});}
 get visible(){return this.rows.filter(r=>(this.mine?(!this.className||r.class_name===this.className):(!this.classId||r.class_group_id===this.classId))&&(!this.date||this.dateKey(r.assessment_date)===this.date)&&(!this.term||r.term===this.term))}
 dateKey(value:string|number[]):string {if(Array.isArray(value)){return value.length>=3?`${value[0]}-${String(value[1]).padStart(2,'0')}-${String(value[2]).padStart(2,'0')}`:'';}const raw=String(value??'');const iso=raw.match(/^\d{4}-\d{2}-\d{2}/);if(iso)return iso[0];const fr=raw.match(/^(\d{2})[\/.-](\d{2})[\/.-](\d{4})$/);return fr?`${fr[3]}-${fr[2]}-${fr[1]}`:raw;}
 private normalize(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();}
 get matchingTeachers(){const tokens=this.normalize(this.teacherQuery).split(/\s+/).filter(Boolean);return this.teachers.filter(t=>!(this.selected?.assignments||[]).some(a=>a.teacher_id===t.id)&&tokens.every(q=>this.normalize(`${t.last_name||''} ${t.first_name||''} ${t.employee_number||''}`).includes(q)));}
 get chosenTeacher(){return this.teachers.find(t=>t.id===this.teacherId);}
 selectTeacher(t:Teacher){this.teacherId=t.id;this.teacherQuery='';}
 ngOnInit(){if(this.mine){this.load();return;}this.busy=true;this.yearsApi.getAll().subscribe({next:r=>{this.years=r;this.year=r[0]?.id||0;this.busy=false;this.load()},error:e=>this.fail(e)})}
 fail(e:any){this.busy=false;this.error=e?.error?.detail||e?.error?.message||'Opération impossible. Vérifiez les droits et la connexion.'}
 load(){this.selected=null;this.rows=[];this.className='';this.classId=0;this.error='';if(!this.mine&&!this.year)return;this.busy=true;this.http.get<Entry[]>(this.mine?`${this.base}/me`:`${this.base}/entries`,this.mine?{}:{params:{schoolYearId:String(this.year)}}).subscribe({next:r=>{this.rows=r.map(row=>({...row,assessment_date:this.dateKey(row.assessment_date)}));this.busy=false},error:e=>this.fail(e)})}
 open(r:Entry){this.selected=r;this.teachers=[];this.teacherId=0;this.teacherQuery='';this.error='';this.busy=true;this.http.get<Teacher[]>(`${this.base}/entries/${r.entry_id}/teachers`).subscribe({next:t=>{this.teachers=t;this.busy=false},error:e=>this.fail(e)})}
 assign(){if(!this.selected||!this.teacherId||!this.canWrite||this.busy)return;this.change(this.http.post<Assignment[]>(`${this.base}/entries/${this.selected.entry_id}/assignments`,{teacherId:this.teacherId}))}
 publish(){if(!this.selected||!this.canWrite||this.busy||!confirm('Publier les surveillances de ce créneau ?'))return;this.change(this.http.patch<Assignment[]>(`${this.base}/entries/${this.selected.entry_id}/publish`,{}))}
 private change(call:import('rxjs').Observable<Assignment[]>){const row=this.selected!;this.busy=true;this.error='';this.success='';call.subscribe({next:a=>{row.assignments=a;this.teacherId=0;this.teacherQuery='';this.busy=false;this.success='Affectations mises à jour.'},error:e=>this.fail(e)})}
 remove(a:Assignment){if(!this.selected||!this.canWrite||this.busy||!confirm('Retirer cette surveillance ?'))return;const row=this.selected;this.busy=true;this.error='';this.http.delete<void>(`${this.base}/entries/${row.entry_id}/assignments/${a.id}`).subscribe({next:()=>{row.assignments=(row.assignments||[]).filter(x=>x.id!==a.id);this.busy=false},error:e=>this.fail(e)})}
}

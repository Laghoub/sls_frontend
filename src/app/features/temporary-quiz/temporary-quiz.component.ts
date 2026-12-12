import { Component, OnInit, OnDestroy, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { API_CONFIG } from '../../core/api.config';

type Lang = 'ar'|'fr'|'en';
interface Status { serverTime:string; opensAt:string; open:boolean; }
interface View { attemptId:string; finished:boolean; serverTime:string; position:number; total:number; question?:string; difficulty?:string; options?:string[]; deadline?:string; }
const BASE = API_CONFIG.baseUrl + '/temporary-quiz/public';
const KEY = 'sl-temporary-quiz-20261212';
@Component({standalone:true, imports:[CommonModule,FormsModule], templateUrl:'./temporary-quiz.component.html', styleUrl:'./temporary-quiz.component.scss'})
export class TemporaryQuizComponent implements OnInit, OnDestroy {
 private http=inject(HttpClient); lang:Lang='ar'; lastName=''; firstName=''; level='1AS'; status?:Status; view?:View; busy=false; error=''; remaining=0; offset=0; timer?:ReturnType<typeof setInterval>; retryAt=0; id=''; selected:number|null=null;
 t(ar:string,fr:string,en:string){return this.lang==='ar'?ar:this.lang==='fr'?fr:en;}
 ngOnInit(){try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved&&typeof saved.id==='string'){this.id=saved.id; if(['ar','fr','en'].includes(saved.lang))this.lang=saved.lang;}}catch{} if(this.id)this.refresh();else this.loadStatus();this.timer=setInterval(()=>this.tick(),250);}
 ngOnDestroy(){if(this.timer)clearInterval(this.timer);}
 sync(time:string){this.offset=Date.parse(time)-Date.now();}
 tick(){const deadline=this.view?.deadline||this.status?.opensAt;this.remaining=deadline?Math.max(0,Math.ceil((Date.parse(deadline)-Date.now()-this.offset)/1000)):0;if(this.busy||Date.now()<this.retryAt)return;if(this.id&&!this.view?.finished&&(!this.view||this.remaining===0))this.refresh();else if(!this.id&&(!this.status||(!this.status.open&&this.remaining===0)))this.loadStatus();}
 get countdown(){const n=this.remaining;return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0'));}
 fail(e:HttpErrorResponse){this.busy=false;this.retryAt=Date.now()+2500;this.error=e.status===409?this.t('لقد شاركت سابقا في هذا الاختبار.','Vous avez déjà participé à cette évaluation.','You have already taken this test.'):e.status===400?this.t('تحقق من الاسم واللقب.','Vérifiez le nom et le prénom.','Check your first and last names.'):this.t('تعذر الاتصال. حاول مجددا.','Connexion impossible. Réessayez.','Connection failed. Please retry.');}
 loadStatus(){if(this.busy)return;this.busy=true;this.http.get<Status>(BASE+'/status').subscribe({next:s=>{this.status=s;this.sync(s.serverTime);this.busy=false;this.error='';this.tick();},error:e=>this.fail(e)});}
 accept(v:View){this.view=v;this.id=v.attemptId;this.sync(v.serverTime);this.selected=null;this.busy=false;this.error='';try{localStorage.setItem(KEY,JSON.stringify({id:this.id,lang:this.lang}));}catch{}this.tick();}
 start(){if(this.busy||!this.status?.open||!this.lastName.trim()||!this.firstName.trim())return;this.busy=true;this.http.post<View>(BASE+'/start',{lastName:this.lastName,firstName:this.firstName,level:this.level,language:this.lang}).subscribe({next:v=>this.accept(v),error:e=>this.fail(e)});}
 refresh(){if(this.busy||!this.id)return;this.busy=true;this.http.get<View>(BASE+'/attempts/'+encodeURIComponent(this.id)).subscribe({next:v=>this.accept(v),error:e=>this.fail(e)});}
 answer(){if(this.busy||!this.view||this.selected===null||this.remaining===0)return;this.busy=true;this.http.post<View>(BASE+'/attempts/'+encodeURIComponent(this.id)+'/answer',{position:this.view.position,choice:this.selected}).subscribe({next:v=>this.accept(v),error:e=>this.fail(e)});}
 get active(){return !!this.view&&!this.view.finished;}
 @HostListener('document:visibilitychange') tab(){if(document.hidden&&this.active)this.http.post(BASE+'/attempts/'+encodeURIComponent(this.id)+'/tab-change',{}).subscribe({error:()=>{}});else if(!document.hidden&&this.active)this.refresh();}
 @HostListener('document:copy',['$event']) @HostListener('document:cut',['$event']) @HostListener('document:paste',['$event']) @HostListener('document:contextmenu',['$event']) block(e:Event){if(this.active)e.preventDefault();}
 @HostListener('document:keydown',['$event']) keys(e:KeyboardEvent){if(this.active&&(e.ctrlKey||e.metaKey)&&['c','v','x','a','p','s'].includes(e.key.toLowerCase()))e.preventDefault();}
 pdf(){if(this.view?.finished)window.location.assign(BASE+'/attempts/'+encodeURIComponent(this.id)+'/pdf');}
 difficulty(){const d=(this.view?.difficulty||'').toLowerCase();return ['hard','difficult','difficile'].includes(d)?this.t('صعب','Difficile','Hard'):['medium','intermediate','intermédiaire'].includes(d)?this.t('متوسط','Intermédiaire','Intermediate'):this.t('سهل','Facile','Easy');}
}

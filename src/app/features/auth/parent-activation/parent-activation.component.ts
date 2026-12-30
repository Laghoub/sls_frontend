import { CommonModule } from '@angular/common';
import { Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription, timeout } from 'rxjs';
import { AccountActivationService, ParentActivationRequest } from '../../../core/services/account-activation.service';

type Language='fr'|'ar';
type Method=ParentActivationRequest['method'];
export function normalizeOfficialNumber(value:string):string {
  // Strings, not numbers: preserve leading zeroes and every digit.
  return value.trim().replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x06F0?0x06F0:0x0660)));
}
export function isArabicName(value:string):boolean{
  const s=value.trim();
  return s.length>0&&s.length<=100&&/[\p{Script=Arabic}]/u.test(s)&&/\p{L}/u.test(s)
    &&/^[\p{Script=Arabic}\p{M}\s\-\u200c\u200d]+$/u.test(s);
}

@Component({
  selector:'app-parent-activation',standalone:true,imports:[CommonModule,FormsModule,RouterLink],
  templateUrl:'./parent-activation.component.html',styleUrl:'./parent-activation.component.scss'
})
export class ParentActivationComponent implements OnDestroy {
  private api=inject(AccountActivationService);
  private request?:Subscription;
  lang:Language=this.readLanguage();
  method:Method='MATRICULE';
  matricule='';
  lastNameAr='';
  firstNameAr='';
  birthDate='';
  busy=false;
  accepted=false;
  error:'invalid'|'network'|''='';
  readonly today=this.localDate(new Date());

  get rtl(){return this.lang==='ar';}
  t(fr:string,ar:string){return this.rtl?ar:fr;}
  private readLanguage():Language{try{return localStorage.getItem('site-language')==='ar'?'ar':'fr';}catch{return 'fr';}}
  setLang(lang:Language){this.lang=lang;try{localStorage.setItem('site-language',lang);}catch{/* preference only */}}
  chooseMethod(method:Method){if(this.busy||this.accepted)return;this.method=method;this.error='';}
  private localDate(date:Date){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');}
  private validDate(value:string):boolean{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>this.today)return false;
    const [y,m,d]=value.split('-').map(Number);
    const date=new Date(y,m-1,d);
    return this.localDate(date)===value;
  }
  get valid():boolean{
    return this.method==='MATRICULE'?/^\d{6,32}$/.test(normalizeOfficialNumber(this.matricule))
      :isArabicName(this.lastNameAr)&&isArabicName(this.firstNameAr)&&this.validDate(this.birthDate);
  }
  submit():void{
    if(this.busy||this.accepted)return;
    if(!this.valid){this.error='invalid';return;}
    const payload:ParentActivationRequest=this.method==='MATRICULE'
      ?{method:'MATRICULE',matricule:normalizeOfficialNumber(this.matricule)}
      :{method:'IDENTITE',lastNameAr:this.lastNameAr.trim(),firstNameAr:this.firstNameAr.trim(),birthDate:this.birthDate};
    this.busy=true;this.error='';
    this.request=this.api.requestParentActivation(payload).pipe(timeout(25000)).subscribe({
      next:r=>{
        this.busy=false;
        if(!r?.accepted){this.error='network';return;}
        this.accepted=true;
        // Never keep student identity in storage, history, URL, or the confirmation page.
        this.matricule='';this.lastNameAr='';this.firstNameAr='';this.birthDate='';
      },
      error:()=>{this.busy=false;this.error='network';}
    });
  }
  restart(){if(this.busy)return;this.accepted=false;this.error='';this.method='MATRICULE';}
  ngOnDestroy(){this.request?.unsubscribe();}
}

import { CommonModule, Location } from '@angular/common';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, timeout } from 'rxjs';
import { AccountActivationService, TokenStatus } from '../../../core/services/account-activation.service';

@Component({
  selector:'app-activation',standalone:true,imports:[CommonModule,FormsModule,RouterLink],
  templateUrl:'./activation.component.html',styleUrl:'./activation.component.scss'
})
export class ActivationComponent implements OnDestroy {
  private api=inject(AccountActivationService);
  private route=inject(ActivatedRoute);
  private location=inject(Location);
  private request?:Subscription;
  private token='';
  lang:'fr'|'ar'=this.readLanguage();
  readonly status=signal<TokenStatus|null>(null);
  readonly checking=signal(true);
  readonly saving=signal(false);
  readonly success=signal(false);
  readonly error=signal<'link'|'length'|'mismatch'|'save'|''>('');
  password='';
  confirm='';
  showPassword=false;

  constructor(){
    this.token=this.route.snapshot.queryParamMap.get('token')||'';
    if(!this.token){this.error.set('link');this.checking.set(false);return;}
    this.request=this.api.status(this.token).pipe(timeout(25000)).subscribe({
      next:s=>{
        this.checking.set(false);
        if(s?.valid&&s.matricule)this.status.set(s);
        else this.error.set('link');
      },
      error:()=>{this.error.set('link');this.checking.set(false);}
    });
  }
  private readLanguage():'fr'|'ar'{try{return localStorage.getItem('site-language')==='ar'?'ar':'fr';}catch{return 'fr';}}
  get rtl(){return this.lang==='ar';}
  t(fr:string,ar:string){return this.rtl?ar:fr;}
  setLang(l:'fr'|'ar'){this.lang=l;try{localStorage.setItem('site-language',l);}catch{/* preference only */}}
  get errorText(){
    switch(this.error()){
      case 'link':return this.t('Ce lien d’activation est invalide, expiré ou déjà utilisé.','رابط التفعيل غير صالح أو منتهي الصلاحية أو سبق استخدامه.');
      case 'length':return this.t('Le mot de passe doit contenir au moins 8 caractères.','يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.');
      case 'mismatch':return this.t('Les deux mots de passe ne correspondent pas.','كلمتا المرور غير متطابقتين.');
      case 'save':return this.t('Impossible d’activer le compte. Vérifiez le lien et réessayez, ou contactez l’administration.','تعذّر تفعيل الحساب. تحققوا من الرابط وأعيدوا المحاولة أو تواصلوا مع الإدارة.');
      default:return '';
    }
  }
  submit(){
    if(!this.status()?.valid||this.checking()||this.saving()||this.success())return;
    this.error.set('');
    if(this.password.length<8){this.error.set('length');return;}
    if(this.password!==this.confirm){this.error.set('mismatch');return;}
    this.saving.set(true);
    this.request=this.api.setPassword(this.token,this.password,this.confirm).pipe(timeout(25000)).subscribe({
      next:()=>{
        this.saving.set(false);this.success.set(true);
        this.password='';this.confirm='';this.token='';
        // The link has been consumed: remove its secret from the displayed address.
        this.location.replaceState('/activation');
      },
      error:()=>{this.error.set('save');this.saving.set(false);}
    });
  }
  ngOnDestroy(){this.request?.unsubscribe();this.password='';this.confirm='';this.token='';}
}

import { Component, Input, OnChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Observable, map, switchMap, of } from 'rxjs';
interface AccountStatusResponse { id?: number; status: string; }
import { AuthService } from '../core/config/auth/services/auth.service';
import { API_CONFIG } from '../core/api.config';
import { HrService } from '../features/hr/services/hr.service';
@Component({selector:'app-account-status',standalone:true,imports:[CommonModule,FormsModule],template:`
@if(auth.hasRole('ADMIN')) {
 <div class="account"><span>{{labels[status] || status}}</span>
 @if(status==='ACTIVE'||status==='DISABLED'){<button type="button" (click)="open=true;reason='';error=''" [disabled]="busy">{{status==='ACTIVE'?'Suspendre':'Réactiver'}}</button>}
 @if(error&&!open){<small role="alert">{{error}}</small><button type="button" (click)="ngOnChanges()">Réessayer</button>}
 </div>
 @if(open){<div class="overlay"><section role="dialog" aria-modal="true" aria-label="Modifier le compte"><h3>{{status==='ACTIVE'?'Suspendre':'Réactiver'}} le compte</h3><p>Cette action concerne uniquement l’accès à la plateforme.</p><label>Motif obligatoire<textarea [(ngModel)]="reason" maxlength="500" rows="3"></textarea></label><small role="alert">{{error}}</small><div class="actions"><button type="button" (click)="open=false" [disabled]="busy">Annuler</button><button type="button" (click)="save()" [disabled]="busy||!reason.trim()">Confirmer</button></div></section></div>}
}`,styles:[`.account{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px}.account span{font-weight:600}button{border:1px solid #cbd5e1;border-radius:6px;background:white;color:#24476b;padding:6px 9px;cursor:pointer}button:disabled{opacity:.5;cursor:default}.overlay{position:fixed;inset:0;background:#0006;z-index:10000;display:grid;place-items:center}.overlay section{background:white;color:#152940;border-radius:12px;padding:24px;width:min(440px,92vw);box-shadow:0 12px 40px #0003}.overlay textarea{display:block;width:100%;margin:8px 0;box-sizing:border-box}.actions{display:flex;justify-content:flex-end;gap:8px}small{color:#b42318}`]})
export class AccountStatusComponent implements OnChanges {
 @Input() personId?:number; @Input() employeeId?:number;
 auth=inject(AuthService); private http=inject(HttpClient); private hr=inject(HrService);
 status='Chargement…'; id?:number; open=false; busy=false; reason=''; error='';
 labels:Record<string,string>={ACTIVE:'Compte actif',DISABLED:'Compte suspendu',PENDING:'En attente',LOCKED:'Verrouillé',ARCHIVED:'Archivé',NO_ACCOUNT:'Non créé'};
 ngOnChanges(){if(!this.auth.hasRole('ADMIN'))return;this.error='';this.id=undefined;this.status='Chargement…';const person: Observable<number | undefined> = this.personId?of(this.personId):this.employeeId?this.hr.employee(this.employeeId).pipe(map(e=>e.personId ?? undefined)):of(undefined);person.pipe(switchMap((id): Observable<AccountStatusResponse> =>id?this.http.get<AccountStatusResponse>(`${API_CONFIG.baseUrl}/account-status/person/${id}`):of<AccountStatusResponse>({id:undefined,status:'NO_ACCOUNT'}))).subscribe({next:(r: AccountStatusResponse)=>{this.id=r.id;this.status=r.status},error:()=>{this.status='Indisponible';this.error='Statut inaccessible.'}})}
 save(){if(!this.id||!this.reason.trim()||this.busy)return;this.busy=true;this.error='';this.http.patch<{status:string}>(`${API_CONFIG.baseUrl}/account-status/${this.id}`,{suspended:this.status==='ACTIVE',reason:this.reason.trim()}).subscribe({next:r=>{this.status=r.status;this.busy=false;this.open=false},error:e=>{this.busy=false;this.error=e?.error?.message||e?.error?.detail||'Modification impossible.'}})}
}

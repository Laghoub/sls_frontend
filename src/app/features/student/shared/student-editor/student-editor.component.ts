import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, of, switchMap, map } from 'rxjs';
import { AuthService } from '../../../../core/config/auth/services/auth.service';
import { Student, StudentUpdateRequest } from '../../models/student.model';
import { Person, PersonCreateRequest } from '../../models/person.model';
import { StudentService } from '../../services/student.service';
import { PersonService } from '../../services/person.service';

@Component({
  selector:'app-student-editor',
  standalone:true,
  imports:[CommonModule,FormsModule],
  templateUrl:'./student-editor.component.html',
  styleUrl:'./student-editor.component.scss'
})
export class StudentEditorComponent implements OnInit,AfterViewInit,OnDestroy {
  @Input({required:true}) studentId!:number;
  @Output() closed=new EventEmitter<void>();
  @Output() saved=new EventEmitter<Student>();
  @ViewChild('editorDialog') private dialog?:ElementRef<HTMLDialogElement>;
  private readonly ss=inject(StudentService);
  private readonly ps=inject(PersonService);
  private readonly auth=inject(AuthService);
  private request?:Subscription;
  private saveRequest?:Subscription;
  student:Student|null=null;
  person:Person|null=null;
  form:PersonCreateRequest|null=null;
  loading=true;
  saving=false;
  error='';
  admissionDate='';
  status='';
  readonly statuses=['ACTIVE','INACTIVE','ARCHIVED'];
  readonly sexOptions=[{value:'',label:'Non renseigné'},{value:'M',label:'Masculin'},{value:'F',label:'Féminin'}];

  get canEditIdentity(){return this.auth.hasPermission('PERSONNE_MODIFIER')&&this.auth.hasPermission('PERSONNE_CONSULTER');}
  get canSave(){return !!this.student&&this.student.status!=='MERGED_PEDAGOGICAL'&&!this.loading&&!this.saving&&this.auth.hasPermission('ELEVE_MODIFIER')&&(!this.canEditIdentity||!!this.form);}
  get statusOptions(){return this.status&&!this.statuses.includes(this.status)?[this.status,...this.statuses]:this.statuses;}
  get studentName(){return [this.person?.lastName??this.student?.lastName,this.person?.firstName??this.student?.firstName].filter(Boolean).join(' ');}
  ngOnInit(){this.load();}
  ngAfterViewInit(){if(this.dialog&&!this.dialog.nativeElement.open)this.dialog.nativeElement.showModal();}
  ngOnDestroy(){this.request?.unsubscribe();this.saveRequest?.unsubscribe();}

  load():void{
    this.request?.unsubscribe();this.student=null;this.person=null;this.form=null;this.loading=true;this.error='';
    if(!this.auth.hasPermission('ELEVE_MODIFIER')){this.loading=false;this.error='Vous ne disposez pas des droits nécessaires.';return;}
    this.request=this.ss.getById(this.studentId).pipe(
      switchMap(student=>this.canEditIdentity&&student.status!=='MERGED_PEDAGOGICAL'
        ?this.ps.getById(student.personId).pipe(map(person=>({student,person})))
        :of({student,person:null}))
    ).subscribe({
      next:({student,person})=>{
        this.student=student;this.person=person;this.admissionDate=this.dateOnly(student.initialAdmissionDate);this.status=student.status;
        if(person){
          // A complete, freshly fetched identity, never the incomplete list-row fallback.
          this.form={
            lastName:person.lastName,firstName:person.firstName,
            birthDate:this.dateOnly(person.birthDate),
            birthPlace:person.birthPlace??'',nationality:person.nationality??'',sex:person.sex??'',
            address:person.address??'',phone:person.phone??'',secondaryPhone:person.secondaryPhone??'',
            email:person.email??'',photoReference:person.photoReference??null
          };
        }
        this.loading=false;
        if(student.status==='MERGED_PEDAGOGICAL')this.error='Ce profil a déjà été rapproché d’un autre dossier. Il ne peut pas être modifié.';
      },
      error:()=>{this.loading=false;this.error='Impossible de charger le dossier complet. Réessayez avant de le modifier.';}
    });
  }
  // These API values are LocalDate strings; never apply UTC conversion to a date of birth.
  private dateOnly(v:string|null|undefined):string{
    return v&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):'';
  }
  private nullable(v:string|null|undefined):string|null{return v?.trim()||null;}
  save():void{
    if(!this.canSave||!this.student)return;
    const request:StudentUpdateRequest={initialAdmissionDate:this.admissionDate||null,status:this.status};
    if(this.canEditIdentity&&this.form&&this.person){
      const f=this.form;
      if(!f.lastName.trim()||!f.firstName.trim()){this.error='Le nom et le prénom sont obligatoires.';return;}
      if(f.email&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()))){this.error='Veuillez vérifier l’adresse e-mail.';return;}
      request.person={
        lastName:f.lastName.trim(),firstName:f.firstName.trim(),
        birthDate:f.birthDate||null,birthPlace:this.nullable(f.birthPlace),nationality:this.nullable(f.nationality),
        sex:this.nullable(f.sex),address:this.nullable(f.address),phone:this.nullable(f.phone),
        secondaryPhone:this.nullable(f.secondaryPhone),email:this.nullable(f.email),
        photoReference:this.person.photoReference
      };
    }
    this.error='';this.saving=true;
    this.saveRequest=this.ss.update(this.student.id,request).subscribe({
      next:student=>{this.saving=false;this.closeDialog();this.saved.emit(student);},
      error:e=>{this.saving=false;this.error=typeof e?.error?.message==='string'?e.error.message:
        (typeof e?.error?.detail==='string'?e.error.detail:'Impossible d’enregistrer les modifications. Vérifiez les données et réessayez.');}
    });
  }
  private closeDialog(){if(this.dialog?.nativeElement.open)this.dialog.nativeElement.close();}
  dismiss(){if(!this.saving){this.closeDialog();this.closed.emit();}}
  cancel(event:Event){event.preventDefault();this.dismiss();}
}

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_CONFIG } from '../../core/api.config';
import { Page } from './digitization.models';
import { GradePreview, GradeImportResult, PendingGradeFile, OfficialRevision, GradeBatch, GradeBatchSummary, GradeEvent, BatchAction } from './official-grades.models';

@Injectable({providedIn:'root'})
export class OfficialGradesService {
  private http = inject(HttpClient);
  private base = API_CONFIG.baseUrl + '/digitization/admin';
  private page(page: number) { return new HttpParams().set('page',String(page)).set('size','15'); }
  private form(file: File) { const data=new FormData(); data.append('file',file,file.name); return data; }
  preview(year: number,file: File) { return this.http.post<GradePreview>(this.base+'/years/'+year+'/grades/preview',this.form(file)); }
  importFile(year: number,file: File,token: string) {
    const data=this.form(file); data.append('previewToken',token); data.append('confirmed','true');
    return this.http.post<GradeImportResult>(this.base+'/years/'+year+'/grades/imports',data);
  }
  pending(year:number,page=0){return this.http.get<Page<PendingGradeFile>>(this.base+'/years/'+year+'/grades/pending',{params:this.page(page)});}
  pendingPreview(id:number){return this.http.get<GradePreview>(this.base+'/grades/pending/'+id+'/preview');}
  integratePending(id:number,token:string){return this.http.post<GradeImportResult>(this.base+'/grades/pending/'+id+'/integrate',{confirmed:true,previewToken:token});}
  results(year: number,term: number|null,classId: number|null,page=0,subjectId:number|null=null) {
    let params=this.page(page); if(term!=null)params=params.set('term',String(term)); if(classId!=null)params=params.set('classGroupId',String(classId)); if(subjectId!=null)params=params.set('subjectId',String(subjectId));
    return this.http.get<Page<OfficialRevision>>(this.base+'/years/'+year+'/grades',{params});
  }
  batches(year: number,page=0) { return this.http.get<Page<GradeBatchSummary>>(this.base+'/years/'+year+'/grades/imports',{params:this.page(page)}); }
  batchRows(id: number,page=0) { return this.http.get<Page<OfficialRevision>&{batch:GradeBatch}>(this.base+'/grades/imports/'+id+'/rows',{params:this.page(page)}); }
  events(id: number,page=0) { return this.http.get<Page<GradeEvent>>(this.base+'/grades/imports/'+id+'/events',{params:this.page(page)}); }
  history(id: number,page=0) { return this.http.get<Page<OfficialRevision>>(this.base+'/grades/'+id+'/history',{params:this.page(page)}); }
  action(id:number,action:BatchAction) { return this.http.post<{batchId:number;publishedCount?:number;unpublishedCount?:number;restoredCount?:number}>(this.base+'/grades/imports/'+id+'/'+action,{confirmed:true}); }
}

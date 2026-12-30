import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_CONFIG } from '../../core/api.config';
import { Page } from './digitization.models';
import { AdminBulletin, BulletinConfiguration, BulletinStatistics, DispenseChoice } from './bulletin.models';

@Injectable({providedIn:'root'})
export class BulletinService {
  private http=inject(HttpClient);
  private base=API_CONFIG.baseUrl+'/digitization/admin';
  private paged(page:number,published:boolean){return new HttpParams().set('page',page).set('size',15).set('published',published);}
  private classUrl(id:number,term:number){return this.base+'/classes/'+id+'/bulletins/'+term;}
  configuration(id:number,term:number,profile?:string){
    const params=profile?new HttpParams().set('profile',profile):new HttpParams();
    return this.http.get<BulletinConfiguration>(this.classUrl(id,term)+'/configuration',{params});
  }
  configure(id:number,term:number,c:BulletinConfiguration){
    const {profile,roundSubject,includeBonus,bonusBlankZero,subjects}=c;
    return this.http.put<BulletinConfiguration>(this.classUrl(id,term)+'/configuration',{profile,roundSubject,includeBonus,bonusBlankZero,subjects,confirmed:true});
  }
  results(id:number,term:number,published:boolean,page=0){
    return this.http.get<Page<AdminBulletin>>(this.classUrl(id,term),{params:this.paged(page,published)});
  }
  statistics(year:number,term:number,cycle:string,classId:number|null,published:boolean,page=0){
    let params=this.paged(page,published).set('term',term);
    if(cycle)params=params.set('cycle',cycle);
    if(classId!==null)params=params.set('classGroupId',classId);
    return this.http.get<Page<BulletinStatistics>>(this.base+'/years/'+year+'/bulletins/statistics',{params});
  }
  dispense(roster:number,term:number,subjectKey:string,choice:DispenseChoice){
    return this.http.put<{rosterId:number;subjectKey:string;choice:DispenseChoice}>(this.base+'/regularization/'+roster+'/bulletins/'+term+'/dispense',{subjectKey,choice,confirmed:true});
  }
}

import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges } from '@angular/core';
import { Bulletin, BulletinSubject, bulletinStatus, displayMark, subjectStatus } from './bulletin.models';
import { markLabel } from './official-grades.models';
@Component({selector:'app-bulletin-table',standalone:true,imports:[CommonModule],
  templateUrl:'./bulletin-table.component.html',styleUrl:'./bulletin-table.component.scss'})
export class BulletinTableComponent implements OnChanges {
  @Input({required:true}) bulletin!:Bulletin;
  @Input() admin=false;
  readonly displayMark=displayMark;readonly subjectStatus=subjectStatus;readonly bulletinStatus=bulletinStatus;readonly markLabel=markLabel;
  page=0;readonly size=15;
  ngOnChanges(){this.page=0;}
  get rows(){return this.bulletin.subjects.slice(this.page*this.size,(this.page+1)*this.size);}
  get pages(){return Math.max(1,Math.ceil(this.bulletin.subjects.length/this.size));}
  get hasPractical(){return this.bulletin.subjects.some(s=>s.practicalOrOral!==null);}
  get hasSecondTest(){return this.bulletin.subjects.some(s=>s.tests.some(m=>m.component_code==='04'));}
  test(s:BulletinSubject,code:string){return s.tests.find(m=>m.component_code===code);}
  extras(s:BulletinSubject){return s.components.filter(m=>!['01','02','03','04','09'].includes(m.component_code));}
}

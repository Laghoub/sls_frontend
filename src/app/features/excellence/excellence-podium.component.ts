import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { CycleCode, cycleName, Language, Winner } from './excellence.models';
import { podiumPosition } from './excellence-podium';

@Component({
  selector:'app-excellence-podium',
  standalone:true,
  imports:[CommonModule],
  templateUrl:'./excellence-podium.component.html',
  styleUrl:'./excellence-podium.component.scss'
})
export class ExcellencePodiumComponent {
  @Input() winners:Winner[]=[];
  @Input() cycleCode:CycleCode='CO';
  @Input() lang:Language='fr';
  get title(){return this.cycleCode==='ALL'?(this.lang==='ar'?'الترتيب العام':'Classement général'):cycleName(this.cycleCode,this.lang);}
  position=podiumPosition;
  place(w:Winner){
    const p=this.position(w);
    return this.lang==='ar'?({1:'المرتبة الأولى',2:'المرتبة الثانية',3:'المرتبة الثالثة'}[p]):
      ({1:'1re place',2:'2e place',3:'3e place'}[p]);
  }
}

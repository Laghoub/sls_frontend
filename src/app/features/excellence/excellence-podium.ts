import { CYCLES, CycleCode, DistinctionKind, PodiumPosition, Winner } from './excellence.models';

export const POSITIONS: readonly PodiumPosition[] = [1,2,3];
export interface PodiumOption { id:string; name:string; detail:string; rank:number; }
export interface PodiumGroup { key:string; kind:DistinctionKind; cycleCode:CycleCode; options:PodiumOption[]; }
export interface PublishedPodium { cycleCode:CycleCode; winners:Winner[]; }
export function placeKey(group:PodiumGroup,position:PodiumPosition):string {return group.key+':'+position;}
/** Match the server: the best remaining ranking must be chosen, with ties left to the administrator. */
export function availableOptions(group:PodiumGroup,position:PodiumPosition,selected:Record<string,string>):PodiumOption[] {
  const prior=new Set<string>();
  for(const p of POSITIONS){
    if(p>=position)break;
    const id=selected[placeKey(group,p)];
    if(!id)return [];
    prior.add(id);
  }
  const remaining=group.options.filter(o=>!prior.has(o.id));
  const min=Math.min(...remaining.map(o=>o.rank));
  return remaining.filter(o=>o.rank===min);
}
export function podiumPosition(w:Winner):PodiumPosition {return w.position??1;}
/** Keep the general teacher award first, then the three cycles. Never invent absent laureates. */
export function publishedPodiums(winners:Winner[],kind:DistinctionKind):PublishedPodium[]{
  const ordered=[CYCLES[3],...CYCLES.slice(0,3)].filter(c=>kind==='TEACHER'||c.code!=='ALL');
  return ordered.map(c=>({cycleCode:c.code,winners:winners.filter(w=>w.kind===kind&&w.cycle_code===c.code)
    .sort((a,b)=>podiumPosition(a)-podiumPosition(b))})).filter(g=>g.winners.length>0);
}

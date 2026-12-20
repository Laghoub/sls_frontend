import { availableOptions, placeKey, PodiumGroup, publishedPodiums, podiumPosition } from './excellence-podium';
import { Winner } from './excellence.models';

describe('Excellence podium',()=>{
  const group:PodiumGroup={key:'TEACHER:CO',kind:'TEACHER',cycleCode:'CO',options:[
    {id:'a',name:'A',rank:1,detail:''},{id:'b',name:'B',rank:1,detail:''},
    {id:'c',name:'C',rank:2,detail:''},{id:'d',name:'D',rank:3,detail:''}
  ]};
  it('only offers the best remaining rank, while allowing ties',()=>{
    const choice:Record<string,string>={};
    expect(availableOptions(group,1,choice).map(o=>o.id)).toEqual(['a','b']);
    expect(availableOptions(group,2,choice)).toEqual([]);
    choice[placeKey(group,1)]='b';
    expect(availableOptions(group,2,choice).map(o=>o.id)).toEqual(['a']);
    choice[placeKey(group,2)]='a';
    expect(availableOptions(group,3,choice).map(o=>o.id)).toEqual(['c']);
  });
  it('groups authorized winners only, keeping general ranking and existing first places',()=>{
    const rows:Winner[]=[
      {kind:'TEACHER',cycle_code:'CO',display_name:'B',detail:'',position:2},
      {kind:'TEACHER',cycle_code:'CO',display_name:'A',detail:'',position:1},
      {kind:'TEACHER',cycle_code:'ALL',display_name:'C',detail:''},
      {kind:'STUDENT',cycle_code:'LY',display_name:'D',detail:'',position:1},
    ];
    const result=publishedPodiums(rows,'TEACHER');
    expect(result.map(r=>r.cycleCode)).toEqual(['ALL','CO']);
    expect(podiumPosition(result[0].winners[0])).toBe(1);
    expect(result[1].winners.map(w=>w.display_name)).toEqual(['A','B']);
    expect(publishedPodiums(rows,'STUDENT').map(r=>r.cycleCode)).toEqual(['LY']);
  });
});

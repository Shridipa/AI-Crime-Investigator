import type {Clue,Suspect} from "./caseData";
export type SuspectScore={id:string;probability:number;explanation:string};
type Row={x:number[];y:number};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
function rng(seed:number){let x=seed;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296;};}
function noise(r:()=>number){return (r()+r()+r()+r()+r()+r()-3)*.22;}
function train(){
 const r=rng(902109), rows:Row[]=[];
 for(let i=0;i<420;i++){const y=i%2,means=y?[.68,.76,.78,.72,.75]:[.42,.39,.31,.36,.28];rows.push({y,x:means.map(m=>clamp(m+noise(r)))});}
 const groups=[0,1].map(y=>rows.filter(v=>v.y===y));
 const stats=groups.map(g=>Array.from({length:5},(_,j)=>{const mean=g.reduce((a,v)=>a+v.x[j],0)/g.length;return {mean,variance:Math.max(.012,g.reduce((a,v)=>a+(v.x[j]-mean)**2,0)/g.length)};}));
 return (x:number[])=>{const lp=[0,1].map(y=>{let p=Math.log(groups[y].length/rows.length);for(let j=0;j<5;j++){const {mean,variance}=stats[y][j];p+=-.5*Math.log(2*Math.PI*variance)-((x[j]-mean)**2)/(2*variance);}return p;});const m=Math.max(...lp),e=lp.map(v=>Math.exp(v-m));return e[1]/(e[0]+e[1]);};
}
const predict=train();
function vector(s:Suspect,clues:Clue[],interviewCount:number){
 const sum=(k:keyof Clue["features"])=>clues.reduce((n,c)=>n+(c.features[k]||0),0);
 const opp=clamp(sum("opportunity")),motive=clamp(sum("motive")),corro=clamp(sum("corroboration"));
 const contradiction=clamp((1-s.features.alibi)*.45+Math.min(.35,interviewCount*.12)+opp*.35);
 const witness=clamp((1-s.features.witness)*.65+(clues.some(c=>c.id==="mud"||c.id==="reset")&&s.id==="leon"?.35:0));
 return [clamp(s.features.motive*.55+motive*.45),clamp(s.features.opportunity*.5+opp*.5),clamp(s.features.alibi*.55+(1-contradiction)*.45),clamp(s.features.witness*.55+(1-witness)*.45),clamp(s.features.corroboration*.4+corro*.6)];
}
export function analyzeSuspects(suspects:Suspect[],clues:Clue[],dialogue:Record<string,string[]>):SuspectScore[]{
 const rows=suspects.map(s=>({s,p:predict(vector(s,clues,dialogue[s.id]?.length||0))})),total=rows.reduce((a,v)=>a+v.p,0)||1;
 return rows.map(({s,p})=>({id:s.id,probability:p/total*100,explanation:`Fit from ${clues.length} pinned clue(s) and ${dialogue[s.id]?.length||0} interview detail(s).`})).sort((a,b)=>b.probability-a.probability);
}
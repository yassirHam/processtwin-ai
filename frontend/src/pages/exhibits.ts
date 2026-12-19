import story from "./storyData.json";
import {drawTwin} from "./twinFilm";
import {drawAdvisor} from "./advisorFilm";

export const duration=10;
const W=1536,H=864;
const palettes=[
  ["#010f14","#004043","#29ffc8","#cefff5"],
  ["#160709","#6c220a","#ff792f","#ffe2c4"],
  ["#0b0825","#372484","#b388ff","#f1eaff"],
  ["#020d24","#0b4376","#4de8ff","#dafbff"],
];
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const ease=(v:number)=>clamp(v)**2*(3-2*clamp(v));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const clock=(v:number)=>v.toFixed(1)+" h";

export function createFilm(index:number) {
  const canvas=document.createElement("canvas");
  canvas.width=W; canvas.height=H;
  const c=canvas.getContext("2d",{alpha:false})!;
  const [dark,mid,accent,pale]=palettes[index];

  function glow(x:number,y:number,r:number,col:string) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col);
    g.addColorStop(1,col.slice(0,7)+"00");
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function label(x:number,y:number,txt:string,size=30,color=pale,align:CanvasTextAlign="left",mono=false) {
    c.textAlign=align;
    c.fillStyle=color;
    c.font=mono ? size+'px "JetBrains Mono", monospace' : '500 '+size+'px "DM Sans", sans-serif';
    c.fillText(txt,x,y);
  }
  function line(x:number,y:number,ex:number,ey:number,col=pale+"99",weight=2){
    c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.lineWidth=weight;c.strokeStyle=col;c.stroke();
  }
  function pin(x:number,y:number,r=10){
    glow(x,y,7*r,accent+"a9");
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle="#fff";c.fill();
    c.beginPath();c.arc(x,y,r*1.9,0,Math.PI*2);c.strokeStyle=pale+"80";c.lineWidth=2;c.stroke();
  }
  function ribbon(x:number,y:number,ex:number,ey:number,t:number,phase:number,color=accent) {
    c.save();c.globalCompositeOperation="lighter";
    const w=ex-x;
    // Every strand converges at the next event. The leading point follows the same curve.
    c.beginPath();c.rect(x-2,0,w*t+3,H);c.clip();
    for(let i=0;i<54;i++){
      const wave=44*Math.sin(i*.112+phase),turn=62*Math.cos(i*.076+phase);
      c.beginPath();c.moveTo(x,y);
      c.bezierCurveTo(x+w/3,y+wave,ex-w/3,ey+turn,ex,ey);
      c.lineWidth=i%7?1.4:3;c.strokeStyle=color+(i%7?"39":"72");c.stroke();
    }
    c.restore();
  }
  c.fillStyle=dark;c.fillRect(0,0,W,H);
  glow(770,400,875,mid);
  for(let x=0;x<=W;x+=48)line(x,0,x,H,pale+"0e",1);
  for(let y=0;y<=H;y+=48)line(0,y,W,y,pale+"0e",1);
  let seed=4576;
  const random=()=> (seed=Math.imul(seed,16807)>>>0)/4294967296;
  for(let i=0;i<2500;i++) {
    c.fillStyle=pale+(i%8?"19":"70");
    c.fillRect(random()*W,random()*H,1.5,1.5);
  }
  for(const x of [48,W-48])for(const y of [48,H-48]){
    line(x-9,y,x+9,y);line(x,y-9,x,y+9);
  }
  const base=document.createElement("canvas");
  base.width=W;base.height=H;
  base.getContext("2d")!.drawImage(canvas,0,0);

  function journey(t:number) {
    const names=["Request","Budget","Approval","Vendor","Order sent","Delivery","Invoice","Payment"];
    // Compress the long waits, while the counter follows the original event timestamps.
    const beats=[0,.09,.32,.42,.50,.77,.85,.96];
    const ys=[425,372,460,398,485,380,450,400];
    let elapsed=0,active=0;
    story.events.forEach(({elapsedHours},i)=>{
      const x=127+183*i,y=ys[i];
      const progress=i===0?1:clamp((t-beats[i-1])/(beats[i]-beats[i-1]));
      const arrived=progress===1;
      if(i&&progress>0) {
        const u=ease(progress);
        elapsed=mix(story.events[i-1].elapsedHours,elapsedHours,progress);
        ribbon(x-183,ys[i-1],x,y,u,12*t+i);
        active=i;
        if(!arrived){
          const px=x-183+183*u, py=mix(ys[i-1],y,ease(u));
          glow(px,py,92,accent+"ac");
          c.save();c.translate(px,py);c.rotate(Math.PI/4+t*6);
          c.fillStyle="#fff";c.fillRect(-15,-15,30,30);c.restore();
        }
      }
      const end=i%2?239:604;
      c.save();c.globalAlpha=arrived?1:.37;
      line(x,y,x,end,pale+"99");
      if(arrived)pin(x,y,10+6*(1-ease((t-beats[i])/.08)));
      else {c.beginPath();c.arc(x,y,8,0,Math.PI*2);c.stroke();}
      label(x,end+(i%2?-18:44),names[i],33,"white","center");
      if(arrived)label(x,end+(i%2?-61:88),clock(elapsedHours),28,accent,"center",true);
      c.restore();
    });
    label(90,110,story.caseId,33,accent,"left",true);
    label(1446,110,"Elapsed  "+clock(elapsed),34,pale,"right",true);
    const message=[
      "Purchase requested","Checking the budget","Waiting for management approval",
      "Choosing a supplier","Issuing the purchase order","Waiting for delivery","Checking the invoice","Releasing payment",
    ];
    label(768,790,t>=.96?"Paid "+clock(story.actualHours-story.deadlineHours)+" late":message[active],39,pale,"center");
  }

  function prediction(t:number){
    const {forecast,actualHours,deadlineHours}=story;
    const scale=(v:number)=>100+1310*v/320;
    const limit=scale(deadlineHours);
    const start=scale(forecast.elapsedHours), projected=scale(forecast.totalHours), paid=scale(actualHours);
    const scoring=ease((t-.12)/.21), estimate=ease((t-.32)/.25), actual=ease((t-.59)/.31);
    label(94,222,scoring===1?Math.round(forecast.breachProbability*100)+"%":"…",148,"white");
    label(100,287,"Risk of missing day ten",38);
    label(101,336,scoring===1?"Scored at approval":"Reading order history",28,accent,"left",true);
    if(scoring<1)line(100,374,100+scoring*390,374,accent,6);
    glow(limit,450,350,accent+"50");
    ribbon(100,529,start,529,ease(t/.14),9*t);
    c.setLineDash([10,9]);line(limit,194,limit,708,"#ffeede",3);c.setLineDash([]);
    label(limit,158,"Due  "+deadlineHours+" h",32,pale,"center");
    for(const [x,y,progress,col] of [[projected,332,estimate,accent],[paid,627,actual,pale]] as const) {
      if(!progress)continue;
      ribbon(start,529,x,y,progress,13*t,col);
      pin(mix(start,x,progress),mix(529,y,ease(progress)),progress===1?10:16);
    }
    if(estimate===1){
      label(projected,240,"Forecast",31,pale,"center");
      label(projected,287,clock(forecast.totalHours),35,"white","center",true);
    }
    if(actual===1){
      label(paid+38,602,"Paid",32);
      label(paid+38,650,clock(actualHours),34,"white","left",true);
    }
    pin(start,529);
    label(start,630,"Approval",30,pale,"center");
    label(start,672,clock(forecast.elapsedHours),30,accent,"center",true);
    line(100,728,1410,728);
    for(let h=0;h<=320;h+=10){
      const x=scale(h);
      line(x,728,x,h%80?739:752);
      if(!(h%80))label(x,792,h+" h",24,pale,"center",true);
    }
  }
  const draw=[journey,prediction,(t:number)=>drawTwin(c,t),(t:number)=>drawAdvisor(c,t)][index];
  let frame=-1;
  function seek(seconds:number){
    const next=Math.round(clamp(seconds/duration)*duration*30);
    if(next===frame)return false;
    frame=next;
    c.save();
    c.drawImage(base,0,0);
    draw(frame/(duration*30));
    c.restore();
    return true;
  }
  seek(duration);
  return {canvas,seek};
}

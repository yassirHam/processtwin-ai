import {useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {ArrowDown, ArrowUpRight, ArrowLeft, ArrowRight, RotateCcw, Pause, Play, RotateCw} from "lucide-react";
import {useAtmosphere} from "./useAtmosphere";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/dm-sans/latin-900.css";
import "../styles/landing.css";
import story from "./storyData.json";

const {caseId,forecast,simulation,approvalWait,deadlineHours,actualHours}=story;
const chapters=[
  {name:"Overview",title:"ProcessTwin",copy:"Follow one purchase order from request to payment."},
  {name:"Process mining",title:"Where did the order wait?",
    copy:`ProcessTwin connects eight timestamps for ${caseId}. Approval alone took ${approvalWait.toFixed(1)} hours after the budget check. Delivery took another ${(story.events[5].elapsedHours-story.events[4].elapsedHours).toFixed(1)} hours after the order was issued.`},
  {name:"Prediction",title:"Will payment miss day ten?",
    copy:`At approval, ProcessTwin estimated a ${Math.round(forecast.breachProbability*100)}% risk of late payment. A buyer could check with ${story.supplier.replace("_"," ")} before the deadline. The sample order was paid ${(actualHours-deadlineHours).toFixed(1)} hours late.`},
  {name:"Digital twin",title:"Could a different rule shorten the queue?",
    copy:`Across simulated orders, average approval time fell from ${simulation.baseline.toFixed(1)} to ${simulation.combined.toFixed(1)} hours with automatic approval below 5,000 MAD, one extra manager and 60% less invoice rework.`},
  {name:"AI advisor",title:"Which orders should still get a human review?",
    copy:`The advisor recommends checking budgets and flagging split purchases before automating small orders. Try the rule alongside existing approvals and review exceptions with finance.`},
];
const last=chapters.length-1;
const clips=["","mining","forecast","twin","advisor"];
const timestamp=(t:number)=>"0:"+String(Math.floor(t)).padStart(2,"0");
const labels=[null,"Synthetic order replay","Model replay","Simulated average","Proposed policy"];

export function LandingPage(){

  const root=useRef<HTMLElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const canvas=useRef<HTMLCanvasElement>(null);
  const screen=useRef<HTMLVideoElement>(null);
  const [playing,setPlaying]=useState(false);
  const [seconds,setSeconds]=useState(0);
  const [failed,setFailed]=useState(false);
  const [step,setStep]=useState(0);
  const [clarity,setClarity]=useState(80);
  const {enabled,toggle}=useAtmosphere();
  const distance=()=>root.current ? Math.max(1,(root.current.offsetHeight-innerHeight)/last) : innerHeight;
  const position=()=>Math.max(0,Math.min(last,scrollY/distance()));
  const current=chapters[step];
  function play(restart=false){
    const video=screen.current!;
    if(restart || video.ended) video.currentTime=0;
    void video.play().catch(()=>setPlaying(false));
  }
  useEffect(()=>{
    const video=screen.current!;
    setSeconds(0);
    setFailed(false);
    if(!step)return;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    function start(){
      if(reduced.matches && Number.isFinite(video.duration)){
        video.pause();
        video.currentTime=video.duration;
      } else play();
    }
    video.addEventListener("loadedmetadata",start,{once:true});
    reduced.addEventListener("change",start);
    let resume=false;
    function visibility(){
      if(document.hidden){
        resume=!video.paused;
        video.pause();
      }else if(resume)play();
    }
    document.addEventListener("visibilitychange",visibility);
    video.src="/"+clips[step]+".mp4";
    return ()=>{
      video.pause();
      video.removeEventListener("loadedmetadata",start);
      document.removeEventListener("visibilitychange",visibility);
      reduced.removeEventListener("change",start);
      video.removeAttribute("src");
      video.load();
    };
  },[step]);
  function go(i:number){
    window.scrollTo({top:i*distance(),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  useEffect(()=>{
    let alive=true,dispose:(()=>void)|undefined;
    const el=stage.current!;
    function sync(){if(!dispose)setStep(Math.round(position()));}
    // Group trackpad inertia into a single gesture while accepting short wheel ticks.
    let amount=0, lastWheel=0, lastMove=-1000, direction=0;
    function wheel(e:WheelEvent){
      if(e.ctrlKey || e.metaKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
      const now=performance.now();
      const sign=Math.sign(e.deltaY);
      const fresh=sign!==direction || now-lastWheel>165;
      if(fresh)amount=0;
      lastWheel=now;
      direction=sign;
      e.preventDefault();
      if(now-lastMove<500 || (!fresh && now-lastMove<900 && Math.abs(e.deltaY)<15))return;
      amount+=Math.abs(e.deltaY)*(e.deltaMode===0?1:e.deltaMode===1?24:innerHeight);
      if(amount<42)return;
      amount=0;
      lastMove=now;
      go(Math.max(0,Math.min(last,Math.round(position())+sign)));
    }
    function keys(e:KeyboardEvent){
      if(e.target instanceof HTMLInputElement || e.altKey || e.metaKey || e.ctrlKey)return;
      if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
        e.preventDefault();
        go(Math.max(0,Math.min(last,Math.round(position())+(e.key==="ArrowRight"?1:-1))));
      }
    }
    sync();
    addEventListener("scroll",sync,{passive:true});
    addEventListener("resize",sync);
    addEventListener("keydown",keys);
    el.addEventListener("wheel",wheel,{passive:false});
    import("./world").then(({mountWorld})=>{
      if(!alive)return;
      if(!canvas.current!.getContext("webgl2",{antialias:true,alpha:false})){
        el.classList.add("studio-fallback");
        return;
      }
      dispose=mountWorld(canvas.current!,el,position,go,setStep);
    }).catch(()=>el.classList.add("studio-fallback"));
    return ()=>{
      alive=false;dispose?.();
      removeEventListener("scroll",sync);
      removeEventListener("resize",sync);
      removeEventListener("keydown",keys);
      el.removeEventListener("wheel",wheel);
    };
  },[]);
  return <main className="studio" ref={root} style={{height:chapters.length*100+"vh"}}>
    {chapters.map((chapter,i)=><div key={chapter.name} className="studio-stop" style={{top:i*100+"vh"}} aria-hidden="true"/>)}
    <div className="studio-stage" ref={stage} data-clarity={clarity/100} data-step={step}>
      <h1>ProcessTwin</h1>
      <canvas ref={canvas} className="interactive-art" aria-label={step ? current.title : "Drag to rotate the glass sculpture"} />
      <video ref={screen} muted playsInline className="chapter-video" aria-label={current.title}
        onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onError={()=>setFailed(true)}
        onTimeUpdate={e=>setSeconds(e.currentTarget.currentTime)}/>
      <header>
        <button className="studio-brand" onClick={()=>go(0)} aria-label="ProcessTwin home">
          <img src="/twin.svg" alt=""/>ProcessTwin<span>AI</span>
        </button>
        <nav aria-label="Explore ProcessTwin">
          {chapters.slice(1).map(({name},i)=><button key={name} aria-current={step===i+1?"step":undefined} onClick={()=>go(i+1)}>{name}</button>)}

        </nav>
        <Link className="studio-open" to="/overview">Open workspace <ArrowUpRight size={17}/></Link>
      </header>
      <aside className="studio-tools">
        <canvas className="axis" height="192" width="192" aria-hidden="true"/>
        <button className="reset-view" aria-label="Reset sculpture rotation"><RotateCcw size={13}/> Reset view</button>
      </aside>
      <div className="studio-caption" aria-live="polite">
        {step===0 ? <p>Why was this purchase<br/>order paid late?</p> :
          <section key={step}>
            <span className="source">{labels[step]} · {step===3?"All orders":caseId}</span>
            <h2>{current.title}</h2><p>{current.copy}</p>

          </section>}
      </div>
      <footer>
        <button className="studio-sound" onClick={toggle} aria-pressed={enabled}>
          <span aria-hidden="true">{[6,13,19,9,16,10,6].map((height,i)=><i key={i} style={{height,animationDelay:i*-.25+"s"}}/>)}</span>
          Sound {enabled?"on":"off"}
        </button>
        {step===0 ? <button className="studio-scroll" onClick={()=>go(1)}>Follow the order <ArrowDown size={16}/></button>:
          <>
          {failed?<span role="status">Video unavailable</span>:<div className="film-controls" role="group" aria-label="Simulation playback">
            <button aria-label={playing?"Pause simulation":"Play simulation"} onClick={()=>playing?screen.current!.pause():play()}>
              {playing?<Pause size={17}/>:<Play size={17}/>}
            </button>
            <input type="range" aria-label="Simulation time" aria-valuetext={timestamp(seconds)} min={0} max={10} step={.05} value={seconds}
              style={{background:`linear-gradient(to right, white ${seconds*10}%, #ffffff4a ${seconds*10}%)`}}
              onChange={e=>{
                screen.current!.pause();
                const value=e.currentTarget.valueAsNumber;
                screen.current!.currentTime=value;
                setSeconds(value);
              }}/>
            <span>{timestamp(seconds)} / 0:10</span>
            <button aria-label="Replay simulation" onClick={()=>play(true)}><RotateCw size={16}/></button>
          </div>}
          <div className="studio-nav">
            <button aria-label="Previous chapter" onClick={()=>go(step-1)}><ArrowLeft size={18}/></button>
            0{step} / 0{last}
            <button aria-label={step===last?"Back to overview":"Next chapter"} onClick={()=>go((step+1)%chapters.length)}><ArrowRight size={18}/></button>
          </div></>}
        <label className="studio-glass">Glass
          <input type="range" min="0" max="100" aria-label="Glass transmission" value={clarity} onChange={e=>setClarity(e.currentTarget.valueAsNumber)}/>
          <output>{(clarity/100).toFixed(2)}</output>
        </label>
      </footer>
    </div>
  </main>;
}

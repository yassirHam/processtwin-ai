import {useEffect, useState} from "react";
import {Link} from "react-router-dom";
import {
  ArrowUpRight, CalendarDays, ChartNoAxesCombined, Clock3, Database, FileStack,
  GitFork, RefreshCw, Repeat2, Sparkles, Wallet
} from "lucide-react";
import {api, type OverviewResponse} from "../api/client";
import {useDataset} from "../context/DatasetContext";
import "../styles/overview.css";

const number = (value: number) => value.toLocaleString("en-US", {maximumFractionDigits: 1});
const month = (value: string, year = true) =>
  new Date(value + "-01T00:00:00").toLocaleDateString("en-US", {month:"short", year:year?"numeric":undefined});

const measures = [
  {key:"avg_cycle_hours", name:"Cycle time", unit:"h", description:"Average hours from request to payment"},
  {key:"cases", name:"Volume", unit:"", description:"Orders started each month"},
  {key:"sla_breach_pct", name:"Late rate", unit:"%", description:"Share of orders that missed the deadline"},
] as const;

function Trend({rows}: {rows: OverviewResponse["monthly_trend"]}) {
  const [metric,setMetric] = useState(0);
  const [focus,setFocus] = useState<number|null>(null);
  const selected=measures[metric];
  const values=rows.map(r=>r[selected.key]);
  const min=Math.min(...values), max=Math.max(...values);
  const interval=Math.max((max-min)/3, max*.025,selected.key==="cases"?1:.1);
  const power=10**Math.floor(Math.log10(interval));
  const tick=[1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*power>=interval)! * power;
  const floor=Math.max(0,Math.floor(((min+max)/2-2.5*tick)/tick)*tick);
  const ticks=Array.from({length:6},(_,i)=>floor+(5-i)*tick);
  const last=rows.length-1;
  const points=values.map((value,i)=>({
    x:last? i*100/last:50, y:100-(value-floor)*100/(tick*5)
  }));
  const path=points.map(({x,y},i)=>{
    if(!i)return `M ${x} ${y}`;
    const prev=points[i-1], mid=(prev.x+x)/2;
    return `C ${mid} ${prev.y} ${mid} ${y} ${x} ${y}`;
  }).join(" ");
  const stride=Math.max(1,Math.ceil(rows.length/7));
  return (
    <section className="sheet trend-panel">
      <div className="sheet__head">
        <h2 className="sheet-title">Monthly trends</h2>
        <div className="segmented" role="group" aria-label="Chart metric">
          {measures.map(({name},i)=><button key={name} aria-pressed={i===metric}
            className={"segmented__btn"+(i===metric?" is-active":"")} onClick={()=>setMetric(i)}>{name}</button>)}
        </div>
      </div>
      <p className="trend-description">{selected.description}</p>
      {!rows.length ? <p>No monthly records available.</p> :
      <div className="trend-plot" onMouseLeave={()=>setFocus(null)}>
        {ticks.map((v,i)=><div key={i} className="trend-grid" style={{top:i*20+"%"}}>
          <span>{Number(v.toPrecision(5))}{selected.unit}</span></div>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5a63f5" stopOpacity=".24"/>
              <stop offset="100%" stopColor="#5a63f5" stopOpacity=".015"/>
            </linearGradient>
          </defs>
          {last>0 && <path d={path+" L100 100 L0 100 Z"} fill="url(#trend-fill)"/>}
          <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2.8" vectorEffect="non-scaling-stroke"/>
        </svg>
        {points.map(({x,y},i)=>{
          const text=number(values[i])+selected.unit;
          return <div key={i} className="trend-point" style={{left:x+"%"}}>
            {(i===last || (i%stride===0 && (last-i>=stride || !i))) && <span className="trend-month">{month(rows[i].month,false)}</span>}
            <button style={{top:y+"%"}} aria-label={month(rows[i].month)+", "+text}
              onFocus={()=>setFocus(i)} onBlur={()=>setFocus(null)} onMouseEnter={()=>setFocus(i)} onClick={()=>setFocus(i)}>
              <span className="trend-dot"/>
            </button>
            {focus===i && <span className="trend-tip" style={{top:y+"%",transform:`translate(${x<15?-18:x>85?-85:-50}%,calc(-100% - 14px))`}}>
              {month(rows[i].month)} <b>{text}</b></span>}
          </div>;
        })}
      </div>}
    </section>
  );
}

function Dashboard({data}: {data:OverviewResponse}) {
  const rows=data.monthly_trend;
  const late=data.sla_breach_rate_pct;
  const timely=100-late;
  const hours=data.sla_threshold_hours;
  const target=hours%24===0 ? hours/24+" days" : number(hours)+" hours";
  const bottleneck=data.top_bottleneck;
  const cards=[
    {name:"Total orders", value:number(data.total_cases), sub:number(data.total_events)+" events", icon:FileStack, color:"indigo"},
    {name:"Avg. cycle time", value:number(data.avg_cycle_time_hours/24), unit:"days", sub:number(data.median_cycle_time_hours/24)+" days median",icon:Clock3,color:"teal"},
    {name:"Rework rate",value:number(data.rework_rate_pct)+"%",sub:number(data.maverick_rate_pct)+"% skipped budget review",icon:Repeat2,color:"orange"},
    {name:"Process cost",value:new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:2}).format(data.total_process_cost),unit:"MAD",sub:"Total execution cost",icon:Wallet,color:"purple"},
  ];

  return <div className="overview">
    <header className="overview-heading">
      <div>
        <h1 className="page-title">Procurement overview</h1>
        {rows.length>0 && <p><CalendarDays size={15}/> {month(rows[0].month)}{rows.length>1 && " – "+month(rows[rows.length-1].month)}</p>}
      </div>
      <Link className="btn btn--primary" to="/advisor"><Sparkles size={16}/> AI brief</Link>
    </header>
    <section aria-label="Key metrics" className="overview-metrics">
      {cards.map(({name,value,unit,sub,icon:Icon,color})=>
        <div className="sheet metric" key={name}>
          <div className="metric-name"><span className={color}><Icon size={17}/></span>{name}</div>
          <strong>{value}{unit && <small>{unit}</small>}</strong>
          <p>{sub}</p>
        </div>)}
    </section>
    <div className="overview-analysis">
      <Trend rows={rows}/>
      <section className="sheet deadline-panel">
        <h2 className="sheet-title">Deadline performance</h2>
        <p>Payment target of {target}</p>
        <div className="deadline-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" pathLength="100" stroke="#ff906b"/>
            <circle cx="60" cy="60" r="52" pathLength="100" stroke="#16a598" strokeDasharray={timely+" 100"}/>
            {late>0 && timely>0 && <circle cx="60" cy="60" r="52" pathLength="100" stroke="#fff" strokeDasharray={`0.7 ${timely} 0.7 100`} strokeDashoffset="0.35"/>}
          </svg>
          <div><strong>{number(timely)}%</strong><span>On time</span></div>
        </div>
        <div className="deadline-key"><span>On time <b>{number(timely)}%</b></span><span>Late <b>{number(late)}%</b></span></div>
      </section>
    </div>
    {bottleneck && <section className="sheet bottleneck-summary">
      <div className="bottleneck-name">
        <div><ChartNoAxesCombined size={17}/> Top bottleneck</div>
        <h2>{bottleneck.activity}</h2>
        <Link to="/process-map">Inspect process map <ArrowUpRight size={15}/></Link>
      </div>
      <dl>
        <div><dt>Mean wait</dt><dd>{bottleneck.avg_wait_hrs.toFixed(1)} h</dd></div>
        <div><dt>Executions</dt><dd>{number(bottleneck.frequency)}</dd></div>
        <div><dt>Resources</dt><dd>{number(bottleneck.resource_count)}</dd></div>
      </dl>
      <div className="bottleneck-test">
        <Link to="/digital-twin" className="btn"><GitFork size={16}/> Test a change</Link>
        <span>Score {number(bottleneck.bottleneck_score)}/100</span>
      </div>
    </section>}
  </div>;
}

function LogOverview({id}:{id:number}){
  const [data,setData]=useState<OverviewResponse|null>(null);
  const [failed,setFailed]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let active=true;
    api.getOverview(id).then(result=>{
      if(!result || !Array.isArray(result.monthly_trend))throw new Error("Invalid overview");
      if(active)setData(result);
    }).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[id,attempt]);

  if(failed)return <div className="api-warning" role="alert">
    Couldn’t load metrics for this log. Retry or select another event log.
    <button className="btn" onClick={()=>{setFailed(false);retry(v=>v+1);}}><RefreshCw size={15}/>Retry</button>
  </div>;
  if(!data)return <div role="status">Loading procurement metrics…<div className="progress-line"/></div>;
  if(!data.total_cases)return <p>This log contains no orders. Choose another event log.</p>;
  return <Dashboard data={data}/>;
}

export function OverviewPage(){
  const {activeDataset,loadSampleLog,loadingSample}=useDataset();
  if(activeDataset)return <LogOverview key={activeDataset.id} id={activeDataset.id}/>;
  return <section className="empty-sheet">
    <Database size={32} color="var(--accent)"/>
    <h1 className="page-title">Explore your first process</h1>
    <p>Load the sample to see where 1,500 purchase orders spent time, or import your own event log.</p>
    <div style={{display:"flex",gap:10}}>
      <button className="btn btn--primary" onClick={loadSampleLog} disabled={loadingSample}>
        {loadingSample?"Loading sample…":"Load sample log"}
      </button>
      <Link className="btn" to="/datasets">Import event log</Link>
    </div>
  </section>;
}

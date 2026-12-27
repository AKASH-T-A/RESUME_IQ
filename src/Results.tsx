import {PieChart,Pie,Cell} from 'recharts'
import {ArrowLeft,UserRound,Route,Target,Lightbulb,CheckCircle2} from 'lucide-react'
import type {Report} from './api'

function Items({name,items}:{name:string;items:string[]}){
 return items.length?<div><h3>{name}</h3><ul>{items.map((s,i)=><li key={i}>{s}</li>)}</ul></div>:null
}

export default function Results({report:r}:{report:Report}){
 const {profile:p,gap:g,advice:a,job}=r
 return <div className="saved report">
  <a href="#History" className="flex gap-2 items-center mb-6"><ArrowLeft size={16}/>Analysis history</a>
  <h1>{r.role}</h1><small>{r.filename} · {new Date(r.created).toLocaleString()}</small>
  <div className="panel flex flex-wrap items-center gap-7 my-6">
   <div className="relative mx-auto">
    <PieChart width={156} height={156}><Pie data={[{v:r.score},{v:100-r.score}]} dataKey="v" innerRadius={60} outerRadius={73} stroke="none" startAngle={90} endAngle={-270}><Cell fill="#9475ff"/><Cell fill="#28263b"/></Pie></PieChart>
    <strong className="absolute inset-0 grid place-items-center text-3xl">{r.score}%</strong>
   </div>
   <div className="flex-1 min-w-52"><h2><Target/>Estimated job compatibility</h2>
    <p>{g.earned} of {g.total} weighted points. Required skills count for 2 points and preferred skills count for 1. Partial matches earn half credit. Education and experience are shown separately.</p>
    <small>Experience · {job.experience}</small><small>Education · {job.education}</small>
    <details><summary>Job description</summary><p className="whitespace-pre-line">{r.description}</p></details>
   </div>
  </div>
  <div className="grid md:grid-cols-2 gap-5 items-start">
   <section className="panel"><h2><CheckCircle2/>Skill comparison</h2>
    {(['missing','partial','matched'] as const).map(key=>{
     const list=g.rows.filter(row=>row.status===key)
     return <div className={key} key={key}><h3 className="capitalize">{key} · {list.length}</h3>
      <div className="track"><div style={{width:list.length/g.rows.length*100+'%'}}/></div>
      {list.map(row=><div className="flex justify-between items-center gap-2 my-2" key={row.skill}><span>{row.skill}{key==='partial'&&<small>Related · {row.related_skill}</small>}</span><small>{row.category} · {row.priority}</small></div>)}
     </div>
    })}
   </section>
   <section className="panel"><h2><UserRound/>{p.name}</h2>
    {(['technical','soft'] as const).map(k=><div key={k}><h3 className="capitalize">{k} skills</h3>{p[k].length?p[k].map((s,i)=><span key={i} className="tag">{s}</span>):'None identified'}</div>)}
    <Items name="Education" items={p.education}/><Items name="Experience" items={p.experience}/><Items name="Projects" items={p.projects}/><Items name="Certifications" items={p.certifications}/>
   </section>
   <section className="panel"><h2><Lightbulb/>Career recommendations</h2><Items name="Skills to learn" items={a.learn}/><Items name="Resume improvements" items={a.improvements}/><Items name="Recommended projects" items={a.projects}/><Items name="Interview preparation" items={a.interview}/></section>
   <section className="panel"><h2><Route/>Learning roadmap</h2>{a.roadmap.map((step,i)=><div className="step" key={i}><h3>{step.period} · {step.goal}</h3><p>{step.action}</p></div>)}</section>
  </div>
  <a className="primary mt-6" href="#Analyzer">Analyze another resume</a>
 </div>
}

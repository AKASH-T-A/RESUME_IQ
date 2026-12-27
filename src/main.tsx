import {useEffect,useState,useRef,type FormEvent} from 'react'
import {createRoot} from 'react-dom/client'
import {motion} from 'framer-motion'
import {Layers, ScanLine, LayoutDashboard, History, CircleHelp, Sparkles, FileText, BriefcaseBusiness, ArrowUp, ArrowRight, LockKeyhole, X, Check, Activity, BrainCircuit, ListChecks, Route, LoaderCircle, ChevronRight, CircleAlert, Plus} from 'lucide-react'
import {analyze,request,hosted,limitMB,type Summary,type Report,type Progress} from './api'
import {lazy,Suspense} from 'react'
import './style.css'

const Results=lazy(()=>import('./Results'))

const nav=[['Analyzer',ScanLine],['Dashboard',LayoutDashboard],['History',History]] as const
const tasks=[
 ['Resume Analyzer','Extracts skills, education and experience from your PDF.',FileText],
 ['Job Analyzer','Identifies required and preferred skills in the posting.',BriefcaseBusiness],
 ['Skill Gap Analyzer','Compares your skills and calculates your weighted match.',ListChecks],
 ['Career Advisor','Builds a learning plan with projects and interview topics.',Route]
] as const
function Waves(){
 const ref=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  function draw(){
   const c=ref.current!, w=c.clientWidth,h=c.clientHeight,scale=Math.min(devicePixelRatio,2)
   c.width=w*scale;c.height=h*scale
   const ctx=c.getContext('2d')!
   ctx.scale(scale,scale)
   for(const side of [0,1]){
    ctx.save()
    if(side){ctx.translate(w,0);ctx.scale(-1,1)}
    const length=Math.min(w*.43,730)
    for(let j=0;j<46;j++){
     const k=j/45
     for(let x=0;x<length;x+=4.3){
      const t=x/length,y=143+95*t+Math.sin(t*6.9-1.4+k*2.5+side*.45)*55+(k-.5)*(113-45*t)+side*8
      const fade=Math.min(1,Math.max(0,(w/2-x-Math.min(270,w*.31))/170))
      const a=fade*(1-t**1.4)*(.17+.65*Math.pow(Math.cos(k*5+t*3),6))
      ctx.fillStyle='rgba('+ (123+Math.round(60*k))+',95,255,'+a+')'
      ctx.beginPath();ctx.arc(x,y,.85,0,Math.PI*2);ctx.fill()
     }
    }
    ctx.restore()
   }
  }
  draw();window.addEventListener('resize',draw)
  return ()=>window.removeEventListener('resize',draw)
 },[])
 return <canvas className="waves" ref={ref} aria-hidden/>
}
function Agents({progress,failed}:{progress:Progress[],failed:boolean}){
 const current=progress.at(-1)?.stage??-1
 return <section className="panel agents" aria-live="polite">
  <div className="flex items-center justify-between"><h2><Activity size={19}/> Agent activity</h2><small>{current===-1?'Ready to start':current===4?'Complete':failed?'Stopped':current+' of 4 complete'}</small></div>
  <div className="taskgrid">{tasks.map(([name,,Icon],i)=>{
   const done=current>i,active=current===i
   return <div key={name} className="flex items-center gap-3">
    <span className={'tile '+(done?'done':'')}>{done?<Check/>:active&&!failed?<LoaderCircle className="animate-spin"/>:<Icon/>}</span>
    <div><b>{name}</b><small>{done?progress.find(p=>p.stage===i+1)?.summary:active?failed?'Failed':progress.at(-1)?.extracted?'Text extracted · Analyzing':'Processing':'Waiting'}</small></div>
   </div>
  })}</div>
 </section>
}
function Analyzer(){
 const [file,setFile]=useState<File>(),[error,setError]=useState(''),[drag,setDrag]=useState(false)
 const [progress,setProgress]=useState<Progress[]>([]),[busy,setBusy]=useState(false)
 const input=useRef<HTMLInputElement>(null),status=useRef<HTMLDivElement>(null)
 function select(f?:File){
  if(!f||busy)return
  const invalid=!/\.pdf$/i.test(f.name)||f.type!=='application/pdf'?'Select a PDF resume.':!f.size||f.size>limitMB*1024*1024?'Select a non-empty PDF up to '+limitMB+' MB.':''
  setError(invalid);setFile(invalid?undefined:f);setProgress([])
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  if(!file){setError('Upload your PDF resume first.');return}
  const body=new FormData(e.currentTarget);body.set('resume',file)
  setError('');setBusy(true);setProgress([])
  status.current?.scrollIntoView({behavior:'smooth',block:'nearest'})
  try{
   const id=await analyze(body,p=>setProgress(prev=>[...prev,p]))
   location.hash='report/'+id
  }catch(err){setError((err as Error).message)}
  finally{setBusy(false)}
 }
 return <>
  <Waves/>
  <div className="hero text-center">
   <div className="pill"><Sparkles size={15}/> Powered by Gemini</div>
   <h1>AI Resume <span>Analyzer</span></h1>
   <p>Compare your resume with a job description and get a personalized career roadmap.</p>
  </div>
  <form onSubmit={submit} className="panel analysis">
   <fieldset disabled={busy} className="fields">
    <div className="flex flex-col">
     <h2><span className="tile"><FileText/></span> Your resume</h2>
     <input aria-label="Upload resume" ref={input} hidden type="file" accept=".pdf,application/pdf" onChange={e=>{select(e.target.files?.[0]);e.target.value=''}}/>
     <button type="button" className={'drop '+(drag?'drag':'')} onClick={()=>input.current?.click()} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);select(e.dataTransfer.files[0])}}>
      <div className="paper"><i/><i/><div><span/><span/><span/></div><b>{file?<Check/>:<ArrowUp/>}</b></div>
      <strong>{file?file.name:'Drag & drop your resume'}</strong>
      <div>{file?(file.size/1024).toFixed(1)+' KB · ':'or '}<em>{file?'Replace PDF':'browse files'}</em></div>
      <small>PDF only &nbsp;•&nbsp; Max {limitMB} MB</small>
     </button>
    </div>
    <div>
     <h2><span className="tile"><BriefcaseBusiness/></span> Job details</h2>
     <label>Job role<input required maxLength={120} name="role" placeholder="e.g. Python Developer"/></label>
     <label>Job description<textarea minLength={20} maxLength={16000} required name="description" placeholder="Paste the full job description here, including responsibilities and required skills..."/></label>
    </div>
   </fieldset>
   {error&&<div role="alert"><CircleAlert size={19}/>{error}</div>}
   <button className="primary w-full" disabled={busy}>{busy?<><LoaderCircle className="animate-spin"/>Analyzing resume…</>:<><Sparkles size={19}/>Analyze Resume<ArrowRight size={19}/></>}</button>
   <div className="privacy"><LockKeyhole size={13}/> PDF discarded after extraction. Text sent to Gemini. Reports saved locally.</div>
  </form>
  <div ref={status}><Agents progress={progress} failed={!!error}/></div>
 </>
}
const date=(s:string)=>new Date(s).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
function Saved({page}:{page:string}){
 const [rows,setRows]=useState<Summary[]>(),[error,setError]=useState('')
 useEffect(()=>{request('history').then(r=>r.json()).then(setRows).catch(e=>setError(e.message))},[])
 const dash=page==='Dashboard'
 return <div className="saved">
  <div className="flex justify-between items-center flex-wrap gap-4"><h1>{dash?'Welcome back': 'Analysis history'}</h1><a href="#Analyzer" className="primary"><Plus/>New analysis</a></div>
  {error&&<p role="alert">{error}</p>}
  {!rows&&!error&&<LoaderCircle className="animate-spin"/>}
  {rows&&<>
   {dash&&<div className="grid sm:grid-cols-2 gap-4 my-6"><section className="panel"><h2><BrainCircuit/>Total analyses</h2><h1>{rows.length}</h1></section>
    <section className="panel"><h2><Activity/>Latest analysis</h2>{rows.length?<a href={'#report/'+rows[0].id}><h1>{rows[0].score}%</h1>{rows[0].role}</a>:<p>No reports yet</p>}</section></div>}
   <section className="panel"><h2><History/>{dash?'Recent activity':'Saved reports'}</h2>
   {!rows.length&&<p>Your first completed analysis will appear here.</p>}
   {rows.slice(0,dash?5:undefined).map(item=><a className="row" key={item.id} href={'#report/'+item.id}><span className="tile"><FileText/></span><div className="flex-1">{item.role}<small>{item.filename} · {date(item.created)}</small></div><strong>{item.score}%</strong><ChevronRight/></a>)}</section>
  </>}
 </div>
}
function App(){
 const [page,setPage]=useState(location.hash.slice(1)||'Analyzer')
 const help=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const change=()=>{setPage(location.hash.slice(1)||'Analyzer');window.scrollTo(0,0)}
  window.addEventListener('hashchange',change)
  return ()=>window.removeEventListener('hashchange',change)
 },[])
 return <>
  <header><div className="bar">
   <a className="logo" href="#Analyzer"><Layers strokeWidth={2.5}/><div>Resume<span>IQ</span></div></a>
   <nav>{nav.map(([name,Icon])=><a className={page===name?'active':''} key={name} href={'#'+name}><Icon size={17}/>{name}</a>)}</nav>
   <button className="help" onClick={()=>help.current?.showModal()}><CircleHelp size={17}/> How it works</button>
  </div></header>
  <main><motion.div key={page} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}>
   {page.startsWith('report/')?<LoadReport id={page.slice(7)}/>:page==='History'||page==='Dashboard'?<Saved page={page}/>:<Analyzer/>}
  </motion.div></main>
  <dialog className="panel" ref={help}><button aria-label="Close" className="float-right" onClick={()=>help.current?.close()}><X/></button>
   <h2>How it works</h2><p>Upload a text-based PDF, enter a role and paste the job description. Select Analyze Resume to run four agents.</p>
   {tasks.map(([name,desc,Icon])=><div key={name} className="mt-5"><h2><Icon/>{name}</h2><p>{desc}</p></div>)}
   <p>Gemini receives extracted text and job details. Remove sensitive information first. {hosted?'Reports are saved in this browser on this domain. Clear site data to remove them.':'Anyone with access to this local app can view saved reports in History.'}</p>
  </dialog>
 </>
}
function LoadReport({id}:{id:string}){
 const [report,set]=useState<Report>(),[error,fail]=useState('')
 useEffect(()=>{request('history/'+encodeURIComponent(id)).then(r=>r.json()).then(set).catch(e=>fail(e.message))},[id])
 return report?<Suspense fallback={<LoaderCircle className="animate-spin mt-12"/>}><Results report={report}/></Suspense>:error?<p role="alert">{error}</p>:<LoaderCircle className="animate-spin mt-12"/>
}
createRoot(document.getElementById('root')!).render(<App/>)


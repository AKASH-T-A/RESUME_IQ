export type Summary={id:string;created:string;filename:string;role:string;score:number}
export type Report=Summary & {
 description:string
 profile:{name:string;education:string[];technical:string[];soft:string[];projects:string[];experience:string[];certifications:string[]}
 job:{education:string;experience:string}
 gap:{earned:number;total:number;rows:{skill:string;priority:string;category:string;related_skill:string;status:'matched'|'partial'|'missing'}[]}
 advice:{learn:string[];improvements:string[];projects:string[];interview:string[];roadmap:{period:string;goal:string;action:string}[]}
}
export type Progress={stage:number;summary?:string;extracted?:number;id?:string;error?:string}
export const hosted=!['127.0.0.1','localhost','[::1]'].includes(location.hostname)
export const limitMB=hosted?4:5
const prefix='resumeiq:report:'
function browserHistory(path:string){
 const id=path.split('/')[1]
 if(id){
  const report=localStorage.getItem(prefix+id)
  if(!report)throw Error('This report is unavailable in this browser.')
  return new Response(report)
 }
 const reports=Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>{
  const {id,role,created,score,filename}=JSON.parse(localStorage.getItem(k)!)
  return {id,role,created,score,filename}
 }).sort((a,b)=>b.created.localeCompare(a.created))
 return Response.json(reports)
}
export async function request(path:string, body?:FormData){
 if(hosted&&path.startsWith('history'))return browserHistory(path)
 const res=await fetch('/api/'+path,{headers:{'X-ResumeIQ':'1'},method:body?'POST':'GET',body})
 if(res.redirected)throw Error('Deployment access required. Sign in and reopen this deployment.')
 if(res.status===413)throw Error('Upload a smaller PDF (maximum '+limitMB+' MB).')
 if(res.status===404||res.status===405)throw Error('Analysis API not found. Check that the Python function was deployed.')
 if(res.status===504)throw Error('Analysis timed out. Try a shorter resume and job description.')
 if(!res.ok){
  const error=await res.json().catch(()=>({}))
  throw Error(typeof error.detail==='string'?error.detail:'Analysis request failed (HTTP '+res.status+'). Check the server logs.')
 }
 return res
}
export async function analyze(body:FormData,update:(p:Progress)=>void){
 const response=await request('analyze',body)
 if(!response.headers.get('content-type')?.includes('application/x-ndjson'))throw Error('Unexpected API response. Check deployment routing and access.')
 const reader=response.body!.pipeThrough(new TextDecoderStream()).getReader()
 let buffer=''
 while(true){
  const {done,value}=await reader.read()
  if(done)throw Error('Analysis interrupted. Check the server and retry.')
  buffer+=value
  const lines=buffer.split('\n')
  buffer=lines.pop()!
  for(const line of lines){
   const event=JSON.parse(line)
   if(event.error)throw Error(event.error)
   if(event.report){
    try{localStorage.setItem(prefix+event.id,JSON.stringify(event.report))}
    catch{throw Error('Report completed but could not be saved. Check browser storage permissions and available space.')}
   }
   update(event)
   if(event.id)return event.id
  }
 }
}

export type Summary={id:string;created:string;filename:string;role:string;score:number}
export type Report=Summary & {
 description:string
 profile:{name:string;education:string[];technical:string[];soft:string[];projects:string[];experience:string[];certifications:string[]}
 job:{education:string;experience:string}
 gap:{earned:number;total:number;rows:{skill:string;priority:string;category:string;related_skill:string;status:'matched'|'partial'|'missing'}[]}
 advice:{learn:string[];improvements:string[];projects:string[];interview:string[];roadmap:{period:string;goal:string;action:string}[]}
}
export type Progress={stage:number;summary?:string;extracted?:number;id?:string;error?:string}
export async function request(path:string, body?:FormData){
 const res=await fetch('/api/'+path,{headers:{'X-ResumeIQ':'1'},method:body?'POST':'GET',body})
 if(!res.ok){
  const error=await res.json().catch(()=>({}))
  throw Error(typeof error.detail==='string'?error.detail:'Unable to complete request. Check the server and inputs.')
 }
 return res
}
export async function analyze(body:FormData,update:(p:Progress)=>void){
 const reader=(await request('analyze',body)).body!.pipeThrough(new TextDecoderStream()).getReader()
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
   update(event)
   if(event.id)return event.id
  }
 }
}

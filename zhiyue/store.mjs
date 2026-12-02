const fields=['docs','chats','notes','projects','knowledge'];
export const blank=()=>({docs:[],chats:[],notes:[],projects:[],knowledge:[],settings:{}});
export async function openStore(){
 const request=indexedDB.open('zhiyue',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('workspace');
 const db=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error('请关闭其它知阅窗口后重试'))});
 const read=db.transaction('workspace').objectStore('workspace').get('current');
 const state=await new Promise((resolve,reject)=>{read.onsuccess=()=>resolve(read.result??blank());read.onerror=()=>reject(read.error)});
 return {state,save(){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('workspace','readwrite');
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
   tx.objectStore('workspace').put(state,'current');
  });
 }};
}
export function download(name,content,type){
 const url=URL.createObjectURL(new Blob([content],{type}));
 const a=document.createElement('a');a.href=url;a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export async function backup(state){
 const docs=await Promise.all(state.docs.map(async ({file,...doc})=>{
  const bytes=new Uint8Array(await file.arrayBuffer());
  return {...doc,data:btoa(Array.from({length:Math.ceil(bytes.length/16384)},(_,i)=>String.fromCharCode(...bytes.subarray(i*16384,(i+1)*16384))).join(''))};
 }));
 return JSON.stringify({...state,docs,version:1});
}
export function recover(raw,current,replace=false){
 const saved=JSON.parse(raw);
 if(saved?.version!==1||fields.some(key=>!Array.isArray(saved[key])))throw Error('备份格式不受支持');
 for(const key of fields){
  const ids=new Set();
  for(const item of saved[key]){
   if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id))throw Error('备份记录有无效或重复编号');
   ids.add(item.id);
  }
 }
 const next=replace?blank():structuredClone(current);
 const remap=new Map();
 for(const {data,...doc} of saved.docs){
  if(typeof doc.title!=='string'||typeof doc.hash!=='string'||!Array.isArray(doc.pages)||doc.pages.some(x=>typeof x!=='string')||typeof data!=='string')throw Error('备份中的文献格式有误');
  const bytes=Uint8Array.from(atob(data), character=>character.charCodeAt(0));
  if(new TextDecoder().decode(bytes.slice(0,1024)).indexOf('%PDF-')<0)throw Error('备份中含无效 PDF');
  const same=next.docs.find(item=>item.hash===doc.hash);
  const id=same?.id??(next.docs.some(d=>d.id===doc.id)?crypto.randomUUID():doc.id);
  remap.set(doc.id,id);
  if(!same)next.docs.push({...doc,id,file:new Blob([bytes],{type:'application/pdf'})});
 }
 const validDoc=id=>remap.get(id)??null;
 for(const chat of saved.chats){
  if(typeof chat.title!=='string'||!Array.isArray(chat.docs)||chat.docs.some(id=>!validDoc(id))||!Array.isArray(chat.messages)||chat.messages.some(m=>!m||!['user','assistant'].includes(m.role)||typeof m.text!=='string'))throw Error('备份中的对话格式有误');
  chat.docs=chat.docs.map(validDoc);
  for(const message of chat.messages)message.sources=(Array.isArray(message.sources)?message.sources:[]).filter(s=>s&&validDoc(s.doc)).map(s=>({...s,doc:validDoc(s.doc)}));
 }
 for(const note of saved.notes){
  if(typeof note.text!=='string'||typeof note.kind!=='string'||(note.doc&&!validDoc(note.doc)))throw Error('备份中的笔记格式有误');
  note.doc=validDoc(note.doc);
 }
 for(const project of saved.projects){
  if(typeof project.name!=='string'||!Array.isArray(project.docs)||project.docs.some(id=>!validDoc(id)))throw Error('备份中的项目格式有误');
  project.docs=project.docs.map(validDoc);
 }
 for(const item of saved.knowledge){
  if(typeof item.concept!=='string'||typeof item.result!=='string'||!Array.isArray(item.history))throw Error('备份中的学习记录格式有误');
 }
 for(const key of fields.slice(1))for(const item of saved[key])if(!next[key].some(x=>x.id===item.id))next[key].push(item);
 if(replace&&saved.settings&&typeof saved.settings==='object'){
  const {theme,preference,mode,active}=saved.settings;
  next.settings={theme,preference,mode,active};
 }
 return next;
}
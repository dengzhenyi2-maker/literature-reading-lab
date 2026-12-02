import {openStore,backup,recover,download} from './store.mjs';
import {importPdf} from './pdf.mjs';
import {ask} from './api.mjs';
import {context,protocol,unpack} from './protocol.mjs';
import {messageHtml,visibleDraft} from './markdown.mjs';
const $=id=>document.getElementById(id);
const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el};
const button=(label,action)=>{const el=node('button',label);el.type='button';el.onclick=()=>run(action);return el};
const status=text=>$('status').textContent=text;
async function run(fn){try{await fn()}catch(e){status(e.name==='QuotaExceededError'?'浏览器存储空间不足。请导出备份后整理空间。':e.message)}}
const {state,save}=await openStore().catch(error=>{status('无法打开本地数据库：'+error.message);$('compose').hidden=true;throw error});
let controller,importing=false,tab='路线',previewUrl;
let selection=[];
const active=()=>state.chats.find(c=>c.id===state.settings.active);
const docs=(chat=active())=>(chat?.docs??[]).map(id=>state.docs.find(d=>d.id===id)).filter(Boolean);
const uid=()=>crypto.randomUUID();
const persist=async()=>{await save();render()};
function modal(title){
 const body=$('dialogBody');body.replaceChildren(node('h2',title));
 if(!$('dialog').open)$('dialog').showModal();
 return body;
}
function field(parent,label,value='',type='text'){
 const wrapper=node('label',label);
 const input=node('input');input.type=type;input.value=value;
 wrapper.append(input);parent.append(wrapper);return input;
}
function select(values,current){
 const element=node('select');
 for(const v of values){const option=node('option',v);option.value=v;element.append(option)}
 element.value=current;return element;
}
function chooseChat(chat){
 state.settings.active=chat?.id;
 $('question').value='';$('panel').hidden=true;return persist();
}
function newChat(ids=[]){
 const chat={id:uid(),title:'新对话',docs:ids,messages:[],mode:state.settings.mode??'教师带读',updated:Date.now()};
 state.chats.push(chat);state.settings.active=chat.id;return chat;
}
function displayMessage(container,message,streaming=false){
 container.className='message';
 if(message.role==='user'){
  container.textContent=message.text;
  return;
 }
 container.classList.add('markdown');
 // Markdown escapes raw HTML. Citation controls are created as DOM nodes.
 container.innerHTML=messageHtml(message.text,streaming);
 if(!message.sources?.length)return;
 const sources=new Map(message.sources.map(source=>['['+source.ref+']',source]));
 const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
 const cited=[];
 while(walker.nextNode()){
  const item=walker.currentNode;
  if(!item.parentElement.closest('a,code,pre')&&/\[D\d+:p\d+\]/.test(item.data))cited.push(item);
 }
 for(const item of cited){
  const parts=item.data.split(/(\[D\d+:p\d+\])/g);
  item.replaceWith(...parts.map(part=>{
   const ref=sources.get(part);
   return ref?button('原文 '+ref.ref.replace(':p',' · 第 ')+' 页',()=>showPdf(ref.doc,ref.page)):part;
  }));
 }
}
function render(){
 const chat=active();
 const linked=docs();
 $('title').textContent=chat?.title??'学术阅读';
 $('mode').value=chat?.mode??state.settings.mode??'教师带读';
 $('details').hidden=!linked.length;
 $('attachment').textContent=linked.map(d=>d.title).join(' · ');
 $('history').replaceChildren();
 const query=$('search').value.toLowerCase();
 for(const c of [...state.chats].filter(c=>(query||!c.archived)&&(c.title+' '+c.messages.map(m=>m.text).join(' ')).toLowerCase().includes(query)).sort((a,b)=>Number(!!b.pin)-Number(!!a.pin)||b.updated-a.updated)){
  const item=button((c.pin?'★ ':'')+(c.archived?'归档 · ':'')+c.title,async()=>{if(!controller&&!importing)await chooseChat(c)});
  if(c===chat)item.className='selected';
  $('history').append(item);
 }
 if(chat)$('history').append(button('管理当前对话',()=>manageChat(chat)));
 const feed=$('feed');feed.replaceChildren();
 if(!chat?.messages.length){const headline=node('h1','今天想读什么？');headline.className='empty';feed.append(headline)}
 for(const [index,m] of (chat?.messages??[]).entries()){
  const article=node('article');article.className=m.role;
  article.append(node('small',m.role==='user'?'我':'知阅'));
  const content=node('div');displayMessage(content,m,m.partial);article.append(content);
  if(m.partial)article.append(node('small','生成未完成'));
  const actions=node('footer');
  actions.append(button('复制',()=>navigator.clipboard.writeText(m.text)),button('加入笔记',()=>editNote({id:uid(),doc:linked[0]?.id??null,kind:m.role==='user'?'我的理解':'AI 讲解',text:m.text,chat:chat.id,message:index,created:Date.now()})));
  if(!controller){
   actions.append(button('分支',async()=>{const branch=newChat([...chat.docs]);branch.title=chat.title+' · 分支';branch.mode=chat.mode;branch.messages=structuredClone(chat.messages.slice(0,index+1));branch.reading=[...branch.messages].reverse().find(m=>m.reading)?.reading;await persist()}));
   if(m.role==='user')actions.append(button('编辑',()=>{const body=modal('编辑消息并开启分支');const input=node('textarea');input.value=m.text;body.append(input,button('发送编辑后的消息',async()=>{if(!input.value.trim()||!token())return;$('dialog').close();const branch=newChat([...chat.docs]);branch.title=chat.title+' · 分支';branch.mode=chat.mode;branch.messages=structuredClone(chat.messages.slice(0,index));branch.reading=[...branch.messages].reverse().find(m=>m.reading)?.reading;await generate(input.value.trim(),branch)}))}));
  }
  article.append(actions);feed.append(article);
 }
 if(chat?.messages.some(m=>m.role==='user')&&!controller)feed.append(button('重新生成最后一轮',()=>retry(chat)));
 feed.scrollTop=feed.scrollHeight;
 if(!$('panel').hidden&&tab!=='PDF')panel();
}
function manageChat(chat){
 const body=modal('管理对话');const name=field(body,'名称',chat.title);
 body.append(button('保存名称',async()=>{chat.title=name.value.trim()||chat.title;await persist();$('dialog').close()}),
 button(chat.pin?'取消置顶':'置顶',async()=>{chat.pin=!chat.pin;await persist();$('dialog').close()}),
 button(chat.archived?'取消归档':'归档',async()=>{chat.archived=!chat.archived;await persist();$('dialog').close()}),
 button('删除对话',async()=>{if(controller||importing||!confirm('永久删除这段对话？'))return;state.chats=state.chats.filter(c=>c!==chat);await chooseChat(null);$('dialog').close()}));
}
function token(){const value=sessionStorage.getItem('zhiyue-access');if(!value){status('请在设置中输入 Worker 访问密码。');settings()}return value}
async function retry(chat){
 if(controller||importing||!token())return;
 const last=chat.messages.findLastIndex(m=>m.role==='user');
 if(last<0)return;
 const message=chat.messages[last];
 chat.messages=chat.messages.slice(0,last);
 chat.reading=[...chat.messages].reverse().find(m=>m.reading)?.reading;
 await generate(message.text,chat);
}
async function generate(text,chat=active()){
 if(controller||importing)return;
 const password=token();if(!password)return;
 chat??=newChat();
 chat.messages.push({role:'user',text});
 if(chat.title==='新对话')chat.title=text.slice(0,28);
 chat.updated=Date.now();
 const signalSource=new AbortController();controller=signalSource;
 $('send').hidden=true;$('stop').hidden=false;
 let timer,partial='',sourceRefs=[];
 try {
  await persist();$('question').value='';
  const linked=docs(chat);
  const sources=context(linked,text,chat.reading?.current);
  sourceRefs=sources.map(({doc,ref,page})=>({doc,ref,page}));
  const metadata=linked.map((d,i)=>({source:'D'+(i+1),title:d.title,outline:d.outline,pages:d.pages.length,textPages:d.pages.filter(Boolean).length}));
  const history=chat.messages.filter(m=>!m.partial).slice(-14).map(m=>({role:m.role,content:m.text.slice(0,3500)}));
  const instructions=protocol+'\n当前模式：'+chat.mode+'\n偏好：'+(state.settings.preference??'')+'\n阅读状态：'+JSON.stringify(chat.reading??{});
  const messages=[{role:'system',content:instructions},...history.slice(0,-1),{role:'user',content:JSON.stringify({question:text,metadata,passages:sources.map(({ref,text})=>({ref,text}))})}];
  status(sources.length?'检索原文：'+[...new Set(sources.map(s=>s.ref))].join('、'):'正在生成回答…');
  const draft=node('article'),content=node('div');draft.className='assistant';content.className='message';draft.append(node('small','知阅'),content);$('feed').append(draft);
  timer=setTimeout(()=>signalSource.abort('timeout'),90000);
  const result=await ask({token:password,messages,signal:signalSource.signal,onText:value=>{
   partial=visibleDraft(value);
   displayMessage(content,{role:'assistant',text:partial,sources:sourceRefs},true);
   $('feed').scrollTop=$('feed').scrollHeight;
  }});
  const answer=unpack(result.text);
  if(answer.state){chat.reading=answer.state;recordAssessment(answer.state.assessment,chat,text)}
  chat.messages.push({role:'assistant',text:visibleDraft(answer.text),reading:answer.state,usage:result.usage,sources:sourceRefs});
  status(result.usage?.total_tokens?'本次使用 '+result.usage.total_tokens+' Token':'回答已保存');
 }catch(error){
  if(partial)chat.messages.push({role:'assistant',text:partial,partial:true,sources:sourceRefs});
  status(signalSource.signal.aborted?(signalSource.signal.reason==='timeout'?'请求超时，可重新生成。':'已停止生成'):(error instanceof TypeError?'网络或接口异常，请检查连接后重试。':error.message));
 }finally{
  clearTimeout(timer);controller=null;$('send').hidden=false;$('stop').hidden=true;await persist();
 }
}
function recordAssessment(result,chat,answer){
 if(!result||typeof result.concept!=='string'||typeof result.evidence!=='string'||!['需要学习','理解不稳定','初步掌握','稳定掌握'].includes(result.result))return;
 let existing=state.knowledge.find(k=>k.concept===result.concept);
 if(!existing){existing={id:uid(),concept:result.concept,history:[]};state.knowledge.push(existing)}
 existing.result=result.result;
 existing.history.push({answer,evidence:result.evidence,docs:[...chat.docs],at:Date.now()});
}
async function upload(files){
 if(importing||controller||!files.length)return;
 importing=true;
 try{
  for(const file of files){
   try{
    const doc=await importPdf(file,h=>state.docs.find(d=>d.hash===h),(n,total)=>status('解析 '+file.name+' · '+n+'/'+total));
    if(!state.docs.includes(doc))state.docs.push(doc);
    const chat=active()?.messages.length?newChat():active()??newChat();
    if(!chat.docs.includes(doc.id))chat.docs.push(doc.id);
    if(chat.title==='新对话')chat.title=doc.title;
    await persist();
    status(doc.pages.some(Boolean)?'已导入 '+doc.title:'已保留原件。未提取到正文，可能是扫描版。');
   }catch(e){status('导入失败，可重新选择文件。'+e.message)}
  }
 }finally{importing=false;$('pdf').value=''}
}
function showPdf(id,page=1){
 const doc=state.docs.find(d=>d.id===id);if(!doc)return;
 $('dialog').close();
 $('panel').hidden=false;tab='PDF';panel();
 if(previewUrl)URL.revokeObjectURL(previewUrl);
 previewUrl=URL.createObjectURL(doc.file);
 const iframe=node('iframe');iframe.title=doc.title+' · PDF 第 '+page+' 页';iframe.src=previewUrl+'#page='+page;
 const open=node('a','在新标签页打开 PDF');open.href=iframe.src;open.target='_blank';open.rel='noopener';
 $('panel').append(node('h3',doc.title),open,iframe,node('h4','第 '+page+' 页提取文本'),node('p',doc.pages[page-1]||'此页无可提取文本'));
}
function panel(){
 const p=$('panel');p.replaceChildren();
 const nav=node('div');nav.className='row';p.append(nav);
 for(const name of ['PDF','路线','进度','笔记'])nav.append(button(name,()=>{tab=name;if(name==='PDF')showPdf(docs()[0]?.id);else panel()}));
 const chat=active();
 if(tab==='路线'){
  p.append(node('h3','阅读路线'));
  if(!chat?.reading?.route?.length)p.append(node('p','发起带读后，路线会显示在这里。'));
  for(const step of chat?.reading?.route??[])p.append(node('p',(step===chat.reading.current?'当前 · ':'')+step));
 }
 if(tab==='进度'){
  p.append(node('h3',chat?.reading?.current||'尚无小节记录'));
  for(const issue of chat?.reading?.open??[])p.append(node('p',issue));
 }
 if(tab==='笔记')notes(p,chat?.docs??[],chat?.id);
}
const kinds=['原文摘录','AI 讲解','我的理解','我的疑问','批判性思考','研究灵感'];
function editNote(note){
 const body=modal('阅读笔记');const kind=select(kinds,note.kind);kind.setAttribute('aria-label','笔记类型');
 const text=node('textarea');text.value=note.text;text.setAttribute('aria-label','笔记内容');
 const tags=field(body,'标签（逗号分隔）',(note.tags??[]).join(', '));
 body.append(kind,text,button('保存笔记',async()=>{
  if(!text.value.trim())return;
  Object.assign(note,{text:text.value,kind:kind.value,tags:tags.value.split(/[,，]/).map(s=>s.trim()).filter(Boolean)});
  if(!state.notes.includes(note))state.notes.push(note);
  await persist();$('dialog').close();
 }));
}
function notes(parent,ids,chat){
 const list=state.notes.filter(n=>ids.includes(n.doc)||(chat&&n.chat===chat));
 parent.append(button('新建笔记',()=>editNote({id:uid(),doc:ids[0]??null,chat,kind:'我的理解',text:'',created:Date.now()})));
 if(list.length)parent.append(button('导出 Markdown',()=>download('阅读笔记.md',list.map(n=>'## '+n.kind+'\n\n'+n.text).join('\n\n'),'text/markdown')));
 for(const n of list){const item=node('div');item.className='record';item.append(node('strong',n.kind),node('p',n.text),button('编辑',()=>editNote(n)));parent.append(item)}
}
function library(){
 const body=modal('我的文献库');
 const filter=field(body,'搜索标题、作者、标签或全文');
 const bar=node('div'),results=node('div');bar.className='row';
 const states=select(['全部','待读','阅读中','已读','星标'],'全部');states.setAttribute('aria-label','阅读状态筛选');
 body.append(bar,results);
 bar.append(button('导入 PDF',()=>$('pdf').click()),states,button('研究项目',projects),button('知识盲区',knowledge),
 button('研讨已选文献',async()=>{if(!selection.length||controller||importing)return;const c=newChat([...selection]);c.mode='深度研讨';c.title='跨文献研讨';selection=[];$('dialog').close();await persist()}));
 const list=()=>{
  results.replaceChildren();
  for(const doc of [...state.docs].sort((a,b)=>Number(b.star)-Number(a.star)||b.created-a.created)){
   const q=filter.value.trim().toLowerCase();
   if(q&&![doc.title,doc.author,...(doc.tags??[]),...doc.pages].some(s=>s.toLowerCase().includes(q)))continue;
   if(states.value!=='全部'&&(states.value==='星标'?!doc.star:states.value!==doc.status))continue;
   const item=node('div');item.className='record';
   const check=node('input');check.type='checkbox';check.checked=selection.includes(doc.id);check.setAttribute('aria-label','选择 '+doc.title);
   check.onchange=()=>{if(check.checked&&selection.length>=8){check.checked=false;status('一次最多选择八篇文献。');return}selection=check.checked?[...selection,doc.id]:selection.filter(id=>id!==doc.id)};
   item.append(check,node('strong',doc.title),node('p',[doc.author,doc.type,doc.status,...(doc.tags??[])].filter(Boolean).join(' · ')),
   button('开始阅读',async()=>{if(controller||importing)return;const c=newChat([doc.id]);c.title=doc.title;doc.status=doc.status==='待读'?'阅读中':doc.status;$('dialog').close();await persist();$('question').value='带我读这篇文献。';$('question').focus()}),
   button('原文',()=>showPdf(doc.id)),button('编辑',()=>editDoc(doc)),button(doc.star?'取消星标':'星标',async()=>{doc.star=!doc.star;await persist();list()}),button('笔记',()=>notes(modal(doc.title),[doc.id])));
   results.append(item);
  }
  if(!results.childElementCount)results.append(node('p','没有匹配的文献。'));
 };
 filter.oninput=list;states.onchange=list;list();
}
function editDoc(doc){
 const body=modal('编辑文献信息');
 const fields=['title','author','year','journal','doi','type','tags'];
 const inputs=fields.map((key,i)=>field(body,['标题','作者','年份','期刊或出版来源','DOI','文献类型（自动提取待核对）','标签（逗号分隔）'][i],key==='tags'?doc.tags.join(', '):doc[key]??''));
 const reading=select(['待读','阅读中','已读'],doc.status);reading.setAttribute('aria-label','阅读状态');body.append(reading);
 body.append(button('保存',async()=>{fields.forEach((k,i)=>doc[k]=k==='tags'?[...new Set(inputs[i].value.split(/[,，]/).map(s=>s.trim()).filter(Boolean))]:inputs[i].value.trim());doc.title||=doc.name;doc.status=reading.value;await persist();library()}));
}
function projects(){
 const body=modal('研究项目');
 const name=field(body,'新项目名称');
 body.append(button('创建项目',async()=>{if(!name.value.trim())return;state.projects.push({id:uid(),name:name.value.trim(),docs:[...selection]});await persist();projects()}));
 for(const project of state.projects){
  const item=node('div');item.className='record';item.append(node('strong',project.name),node('p',project.docs.map(id=>state.docs.find(d=>d.id===id)?.title).filter(Boolean).join(' · ')),
  button('加入文献库中已选文献',async()=>{project.docs=[...new Set([...project.docs,...selection])];await persist();projects()}),
  button('项目笔记',()=>notes(modal(project.name),project.docs)),
  button('研讨项目',async()=>{if(controller||importing||!project.docs.length)return;const c=newChat([...project.docs].slice(0,8));c.title=project.name+' · 研讨';c.mode='深度研讨';$('dialog').close();await persist();if(project.docs.length>8)status('本次研讨关联项目中的前八篇文献。')}));
  body.append(item);
 }
 body.append(button('返回文献库',library));
}
function knowledge(){
 const body=modal('知识盲区');
 const levels=['尚未评估','需要学习','理解不稳定','初步掌握','稳定掌握'];
 if(!state.knowledge.length)body.append(node('p','练习和批改后，可在此查看作答依据。'));
 for(const item of state.knowledge){
  const row=node('div');row.className='record';
  const last=item.history.at(-1);
  const result=select(levels,item.result);result.setAttribute('aria-label','掌握状态');result.onchange=()=>run(async()=>{item.result=result.value;await persist()});
  row.append(node('strong',item.concept),node('p',last?.evidence??''),result,button('复习',async()=>{
   if(controller||importing)return;
   const chat=newChat(last?.docs??[]);chat.title='复习 · '+item.concept;$('dialog').close();await persist();$('question').value='请就「'+item.concept+'」出一道主动回忆题。';$('question').focus();
  }));
  body.append(row);
 }
}
function settings(){
 const body=modal('设置与备份');
 const credential=field(body,'Worker 访问密码（此标签页会话有效）',sessionStorage.getItem('zhiyue-access')??'','password');
 const pref=field(body,'教学偏好',state.settings.preference??'');
 body.append(button('保存设置',async()=>{if(credential.value.trim())sessionStorage.setItem('zhiyue-access',credential.value.trim());else sessionStorage.removeItem('zhiyue-access');state.settings.preference=pref.value.trim();await persist();$('dialog').close()}));
 body.append(node('p','数据保存在当前浏览器。清除站点数据、换设备或换域名之前，请先导出备份。'));
 navigator.storage?.estimate().then(({usage,quota})=>body.append(node('p','站点存储约 '+Math.round(usage/1048576)+' MB / '+Math.round(quota/1048576)+' MB'))).catch(()=>{});
 const total=state.chats.reduce((sum,c)=>sum+c.messages.reduce((n,m)=>n+(m.usage?.total_tokens??0),0),0);
 body.append(node('p','已记录 Token：'+total),button('完整备份',async()=>download('知阅备份.json',await backup(state),'application/json')));
 const input=field(body,'选择备份文件','','file');input.accept='.json,application/json';
 const restore=async replace=>{
  if(controller||importing||!input.files[0])return;
  const next=recover(await input.files[0].text(),state,replace);
  if(replace&&!confirm('替换会删除当前工作区数据。确认已保存当前备份？'))return;
  const previous={...state};
  Object.assign(state,next);
  try{await persist()}catch(e){Object.assign(state,previous);throw e}
  $('dialog').close();status('备份已恢复');
 };
 body.append(button('合并恢复',()=>restore(false)),button('替换恢复',()=>restore(true)));
 if(['progress','notes','answers'].some(key=>localStorage.getItem('litlab_'+key+'_v1')))body.append(button('导出旧版学习数据',()=>{
  const data=Object.fromEntries(['progress','notes','answers'].map(key=>[key,localStorage.getItem('litlab_'+key+'_v1')]));
  download('旧版阅读实验室数据.json',JSON.stringify(data,null,2),'application/json');
 }));
}
$('new').onclick=()=>run(()=>{if(!controller&&!importing)return chooseChat(null)});
$('library').onclick=library;$('settings').onclick=settings;
$('search').oninput=render;
$('menu').onclick=()=>{$('nav').hidden=!$('nav').hidden;$('menu').setAttribute('aria-expanded',String(!$('nav').hidden))};
if(matchMedia('(max-width:730px)').matches){$('nav').hidden=true;$('menu').setAttribute('aria-expanded','false')}
$('details').onclick=()=>{$('panel').hidden=!$('panel').hidden;if(!$('panel').hidden){tab='路线';panel()}};
$('pdf').onchange=()=>run(async()=>{await upload([...$('pdf').files]);if($('dialog').open)library()});
$('compose').ondragover=e=>e.preventDefault();
$('compose').ondrop=e=>{e.preventDefault();run(()=>upload([...e.dataTransfer.files]))};
$('mode').onchange=()=>run(async()=>{state.settings.mode=$('mode').value;if(active())active().mode=$('mode').value;await persist()});
$('compose').onsubmit=e=>{e.preventDefault();const text=$('question').value.trim();if(text)run(()=>generate(text))};
$('question').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('compose').requestSubmit()}};
$('stop').onclick=()=>controller?.abort();
render();

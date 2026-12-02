import assert from 'node:assert/strict';
import test from 'node:test';
import {context,unpack} from '../zhiyue/protocol.mjs';
import {ask} from '../zhiyue/api.mjs';
import {backup,blank,recover} from '../zhiyue/store.mjs';
import worker from '../worker/worker.mjs';
import {messageHtml,visibleDraft} from '../zhiyue/markdown.mjs';

test('检索定位长文献后段并保存来源编号',()=>{
 const docs=[{id:'one',pages:['开头', '教育治理 '.repeat(2500), '信度与效度']}];
 assert.ok(context(docs,'信度与效度').some(source=>source.ref==='D1:p3'));
 assert.deepEqual(context([], '任意问题'),[]);
 assert.equal(unpack('讲解<reading>{"route":["方法"],"current":"方法"}</reading>').state.current,'方法');
});
test('流式响应跨分片组装并记录用量',async()=>{
 const frames=['data: {"choices":[{"delta":{"content":"知','阅"}}]}\n','data: {"usage":{"total_tokens":42}}\n','data: [DONE]'];
 const body=new ReadableStream({start(controller){for(const frame of frames)controller.enqueue(new TextEncoder().encode(frame));controller.close()}});
 const result=await ask({fetcher:async()=>new Response(body,{headers:{'content-type':'text/event-stream'}}),token:'test',messages:[],onText(){}});
 assert.deepEqual(result,{text:'知阅',usage:{total_tokens:42}});
});
test('支持旧 Worker 的 JSON 返回，拒绝截断流和错误密码',async()=>{
 const call=fetcher=>ask({fetcher,token:'test',messages:[],onText(){}});
 assert.equal((await call(async()=>Response.json({choices:[{message:{content:'中文回答'}}]}))).text,'中文回答');
 await assert.rejects(call(async()=>new Response(null,{status:401})),/访问密码/);
 await assert.rejects(call(async()=>new Response('data: {"choices":[]}\n',{headers:{'content-type':'text/event-stream'}})),/中断/);
});
test('备份保留 PDF、对话、笔记，重复合并不会复制记录',async()=>{
 const state=blank();
 state.docs.push({id:'doc',title:'测试',hash:'test',pages:['甲'],file:new Blob(['%PDF-1.7'],{type:'application/pdf'})});
 state.chats.push({id:'chat',title:'测试',docs:['doc'],messages:[{role:'assistant',text:'回答',sources:[{doc:'doc',ref:'D1:p1',page:1}]}]});
 state.notes.push({id:'note',doc:'doc',kind:'我的理解',text:'想法'});
 state.projects.push({id:'project',name:'研究',docs:['doc']});
 const raw=await backup(state);
 const merged=recover(raw,recover(raw,blank()));
 assert.equal(merged.docs.length,1);
 assert.equal(await merged.docs[0].file.text(),'%PDF-1.7');
 assert.equal(merged.chats[0].messages[0].sources[0].doc,'doc');
 assert.equal(merged.notes.length,1);
 assert.equal(merged.projects.length,1);
 assert.throws(()=>recover('{}',blank()),/格式/);
});
test('候选 Worker 的来源、访问密码和频率限制',async()=>{
 const env={ALLOWED_ORIGINS:'https://example.com',ACCESS_TOKEN:'test',DEEPSEEK_API_KEY:'test',CHAT_LIMIT:{limit:async()=>({success:true})}};
 const request=(method,origin,token)=>new Request('https://example.com/',{method,headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:method==='POST'?'{}':undefined});
 assert.equal((await worker.fetch(request('OPTIONS','https://bad.test'),env)).status,403);
 const preflight=await worker.fetch(request('OPTIONS','https://example.com'),env);
 assert.equal(preflight.status,204);
 assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),'https://example.com');
 assert.equal((await worker.fetch(request('POST','https://example.com','wrong'),env)).status,401);
 assert.equal((await worker.fetch(request('POST','https://example.com','test'),env)).status,400);
 env.CHAT_LIMIT.limit=async()=>({success:false});
 assert.equal((await worker.fetch(request('POST','https://example.com','test'),env)).status,429);
});
test('历史回答正确渲染 Markdown 并保留原文定位',()=>{
 const html=messageHtml('### 方法\n\n**关键概念** [D1:p2]\n\n> 原文\n\n- 要点');
 assert.match(html,/<h3>方法<\/h3>/);
 assert.match(html,/<strong>关键概念<\/strong> \[D1:p2\]/);
 assert.match(html,/<blockquote>/);
 assert.match(html,/<li>要点<\/li>/);
});

test('Markdown 转义 HTML、禁止危险链接并禁止远程图片加载',()=>{
 const html=messageHtml('<script>test</script>\n\n[链接](javascript:alert%281%29)\n\n![替代文字](https://example.com/image.png)');
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/替代文字/);
 assert.doesNotMatch(html,/<(?:script|img)|href=/i);
 assert.match(messageHtml('[论文](https://example.com)'),/href="https:\/\/example\.com"/);
});

test('流式回答隐藏未完成的粗体标记和教学状态',()=>{
 assert.equal(messageHtml('**关键',true),'<p>关键</p>\n');
 assert.equal(messageHtml('**关键**',true),'<p><strong>关键</strong></p>\n');
 assert.equal(visibleDraft('正文\n<read'),'正文\n');
 assert.equal(visibleDraft('正文\n<reading>{"current":"方法"}'),'正文\n');
});

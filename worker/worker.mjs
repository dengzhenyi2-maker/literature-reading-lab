const maxBytes=128*1024;
const roles=new Set(['system','user','assistant']);
export default {async fetch(request,env){
 const origin=request.headers.get('Origin');
 const allowed=new Set((env.ALLOWED_ORIGINS??'').split(',').map(value=>value.trim()).filter(Boolean));
 const headers={'Cache-Control':'no-store',Vary:'Origin'};
 if(origin&&allowed.has(origin)){
  headers['Access-Control-Allow-Origin']=origin;
  headers['Access-Control-Allow-Methods']='POST, OPTIONS';
  headers['Access-Control-Allow-Headers']='Authorization, Content-Type';
 }
 const error=(status,message)=>Response.json({error:message},{status,headers});
 if(origin&&!allowed.has(origin))return error(403,'来源未获授权');
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST')return error(405,'请使用 POST');
 if(!env.ACCESS_TOKEN||!env.DEEPSEEK_API_KEY||!env.CHAT_LIMIT)return error(503,'服务尚未配置');
 if(!request.headers.get('content-type')?.includes('application/json'))return error(415,'请发送 JSON');
 if(Number(request.headers.get('content-length'))>maxBytes)return error(413,'请求过长');
 const client=request.headers.get('CF-Connecting-IP')??'unknown';
 if(!(await env.CHAT_LIMIT.limit({key:client})).success)return error(429,'请求过于频繁');
 const supplied=request.headers.get('Authorization')??'';
 if(supplied.length>2048)return error(401,'访问密码错误');
 const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
 const [left,right]=await Promise.all([digest(supplied),digest('Bearer '+env.ACCESS_TOKEN)]);
 if(left.reduce((difference,value,i)=>difference|(value^right[i]),0))return error(401,'访问密码错误');
 const reader=request.body?.getReader();
 if(!reader)return error(400,'请求缺少正文');
 const decoder=new TextDecoder();
 let size=0,text='';
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>maxBytes){await reader.cancel();return error(413,'请求过长')}
   text+=decoder.decode(value,{stream:true});
  }
  text+=decoder.decode();
 }catch{return error(400,'无法读取正文')}
 let payload;
 try{payload=JSON.parse(text)}catch{return error(400,'JSON 格式有误')}
 if(!payload||!Array.isArray(payload.messages)||!payload.messages.length||payload.messages.length>32||payload.messages.some(m=>!m||!roles.has(m.role)||typeof m.content!=='string'||!m.content.trim()))return error(400,'消息格式有误');
 const stream=payload.stream===true;
 const body={model:env.DEEPSEEK_MODEL||'deepseek-flash',thinking:{type:'disabled'},messages:payload.messages.map(({role,content})=>({role,content})),stream,max_tokens:Math.min(2048,Math.max(1,Math.floor(Number(payload.max_tokens)||1400)))};
 if(stream)body.stream_options={include_usage:true};
 try{
  const response=await fetch('https://api.deepseek.com/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+env.DEEPSEEK_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.any([request.signal,AbortSignal.timeout(85000)])});
  if(!response.ok){
   await response.body?.cancel();
   return error([402,429].includes(response.status)?response.status:502,'模型服务暂不可用');
  }
  return new Response(response.body,{headers:{...headers,'Content-Type':stream?'text/event-stream; charset=utf-8':'application/json; charset=utf-8'}});
 }catch(e){return error(e.name==='TimeoutError'?504:502,'模型服务连接失败')}
}};

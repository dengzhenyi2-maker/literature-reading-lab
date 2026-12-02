export const endpoint='https://literature-reading-api.dengzhenyi2.workers.dev/';
const errors={400:'请求格式有误',401:'访问密码错误或已失效',402:'模型账户余额不足',403:'接口拒绝访问',413:'请求过长',429:'请求过于频繁'};
export async function ask({fetcher=fetch,token,messages,signal,onText}){
 const response=await fetcher(endpoint,{method:'POST',credentials:'omit',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({messages,stream:true,stream_options:{include_usage:true},max_tokens:1400}),signal});
 if(!response.ok)throw Error(errors[response.status]||'接口请求失败（'+response.status+'）');
 if(!response.headers.get('content-type')?.includes('text/event-stream')){
  const data=await response.json();
  const text=data.choices?.[0]?.message?.content;
  if(!text?.trim())throw Error('接口未返回有效回答');
  onText(text);
  return {text,usage:data.usage};
 }
 let text='',usage,pending='',complete=false;
 const stream=response.body.pipeThrough(new TextDecoderStream());
 for await (const chunk of stream){
  pending+=chunk;
  const lines=pending.split(/\r?\n/);
  pending=lines.pop();
  for(const line of lines){
   if(!line.startsWith('data:'))continue;
   const raw=line.slice(5).trim();
   if(raw==='[DONE]'){complete=true;continue}
   const data=JSON.parse(raw);
   if(data.error)throw Error('模型返回错误');
   usage=data.usage||usage;
   const delta=data.choices?.[0]?.delta?.content;
   if(delta){text+=delta;onText(text)}
  }
 }
 if(pending.trim()==='data: [DONE]')complete=true;
 if(!complete||!text.trim())throw Error('回答中断，请重新生成');
 return {text,usage};
}
const base='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';
export async function importPdf(file, find, progress) {
 const bytes=new Uint8Array(await file.arrayBuffer());
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 const existing=find(hash);
 if(existing)return existing;
 const pdfjs=await import(base+'build/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=base+'build/pdf.worker.min.mjs';
 const task=pdfjs.getDocument({data:bytes,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',isEvalSupported:false});
 try {
  const pdf=await task.promise;
  const pages=[];
  for(let n=1;n<=pdf.numPages;n++){
   progress(n,pdf.numPages);
   const page=await pdf.getPage(n);
   const {items}=await page.getTextContent();
   pages.push(items.map(item=>item.str===undefined?'':item.str+(item.hasEOL?'\n':' ')).join('').trim());
  }
  const {info}=await pdf.getMetadata().catch(()=>({info:{}}));
  const outline=(await pdf.getOutline().catch(()=>null))?.map(item=>item.title)??[];
  const pageLabels=await pdf.getPageLabels().catch(()=>null);
  const first=pages.slice(0,3).join('\n');
  const method=[['混合研究',/混合研究|mixed methods/i],['定性研究',/质性研究|定性研究|qualitative research/i],['定量研究',/定量研究|量化研究|quantitative research/i],['文献综述',/系统综述|systematic review|meta-analysis/i]].find(([,pattern])=>pattern.test(first));
  return {id:crypto.randomUUID(),hash,file,name:file.name,title:info.Title?.trim()||file.name.replace(/\.pdf$/i,''),author:info.Author||'',doi:first.match(/\b10\.\d{4,9}\/[\w.()/;:-]+/i)?.[0]?.replace(/[.)]+$/,'')||'',type:method?.[0]||'',tags:method?[method[0]]:[],outline,pageLabels,pages,created:Date.now(),status:'待读',star:false};
 } finally {await task.destroy()}
}
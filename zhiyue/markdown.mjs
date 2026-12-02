import MarkdownIt from './vendor/markdown-it.mjs';

const markdown = new MarkdownIt({html:false, breaks:true});
const validateLink = markdown.validateLink;
markdown.validateLink = url => validateLink(url) && /^(?:https?:\/\/|mailto:|#)/i.test(url);
markdown.renderer.rules.image = (tokens, index, options, env, renderer) =>
 markdown.utils.escapeHtml(renderer.renderInlineAsText(tokens[index].children, options, env));

export function visibleDraft(text){
 // Withhold the state trailer even when its opening tag straddles two chunks.
 const marker = '<reading>';
 const start = text.indexOf(marker);
 if(start !== -1)return text.slice(0,start);
 for(let length=marker.length-1;length>0;length--){
  if(text.endsWith(marker.slice(0,length)))return text.slice(0,-length);
 }
 return text;
}

export function messageHtml(text, streaming = false){
 const tokens = markdown.parse(text, {});
 if(streaming){
  // Completed emphasis already has its own tokens. Hide unfinished delimiters
  // in the live paragraph while keeping code spans and earlier blocks intact.
  const inline = tokens.findLast(token => token.type === 'inline');
  for(const token of inline?.children ?? []){
   if(token.type === 'text')token.content = token.content.replace(/\*{2,}|_{2,}/g,'').replace(/[\x60*_]$/,'');
  }
 }
 return markdown.renderer.render(tokens, markdown.options, {});
}

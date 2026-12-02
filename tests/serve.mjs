import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
const root=resolve('.');
const mime={html:'text/html; charset=utf-8',css:'text/css',mjs:'text/javascript; charset=utf-8'};
createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname).replace(/\/$/,'/index.html');
  const file=resolve(root,'.'+path);
  const kind=mime[file.split('.').at(-1)];
  if(!file.startsWith(root+sep)||!kind)throw Error();
  res.writeHead(200,{'Content-Type':kind});
  res.end(await readFile(file));
 }catch{if(!res.headersSent)res.writeHead(404);res.end()}
}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173/zhiyue/'));

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import app from './community.mjs'
process.chdir(import.meta.dirname)
const db=new DatabaseSync('local.sqlite')
db.exec(fs.readFileSync('drizzle/0000_community.sql','utf8'))
const DB={
 prepare(sql){const s=db.prepare(sql);return {bind(...a){return {
  all:()=>({results:s.all(...a)}),first:()=>s.get(...a),run:()=>({meta:s.run(...a)})
 }}}},
 batch:queries=>queries.map(q=>q.all())
}
const root=path.resolve('public'), mime={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',svg:'image/svg+xml',png:'image/png',webp:'image/webp',ttf:'font/ttf',mp3:'audio/mpeg',ogg:'audio/ogg'}
const srv=http.createServer(async(req,res)=>{
 try{
 const host='127.0.0.1:'+srv.address().port
 if(req.headers.host!==host || req.headers['sec-fetch-site']==='cross-site')return res.writeHead(403).end()
 const url=new URL(req.url,'http://'+host)
 if(url.pathname.startsWith('/api/')){
 const body=[]
 let size=0
 for await(const b of req){if((size+=b.length)>12000)return res.writeHead(413).end(); body.push(b)}
 const r=await app.fetch(new Request(url,{method:req.method,headers:req.headers,body:body.length?Buffer.concat(body):undefined}),{DB})
 res.writeHead(r.status,Object.fromEntries(r.headers));return res.end(Buffer.from(await r.arrayBuffer()))
 }
 let f=path.resolve(root,'.'+decodeURIComponent(url.pathname))
 if(f!==root&&!f.startsWith(root+path.sep))return res.writeHead(403).end()
 if(fs.statSync(f).isDirectory())f=path.join(f,'index.html')
 const len=fs.statSync(f).size
 const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
 const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(+range[2],len-1):len-1
 if(start>end)return res.writeHead(416).end()
 if(range)res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+len)
 res.writeHead(range?206:200,{'Content-Type':mime[path.extname(f).slice(1)]||'application/octet-stream','Content-Length':end-start+1,'Accept-Ranges':'bytes'})
 fs.createReadStream(f,{start,end}).pipe(res)
 }catch{res.writeHead(404).end()}
})
srv.listen(18379,'127.0.0.1',()=>console.log('http://127.0.0.1:18379/'))


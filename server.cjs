const http=require('http'),fs=require('fs')
const stats=require('./stats.cjs')
const rooms=require('./rooms.cjs')
const ranks=require('./ranks.cjs')
rooms.onFinish=stats.archiveRoom
module.exports=http.createServer((req,res)=>{
 const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html'
 if(file==='api/room')return rooms(req,res)
 if(file==='api/ranks')return ranks(req,res)
 if(file.startsWith('api/'))return stats(req,res,file)
 const type={json:'application/json',js:'text/javascript',css:'text/css',html:'text/html',wasm:'application/wasm',svg:'image/svg+xml',txt:'text/plain',gz:'application/gzip',wav:'audio/wav',webp:'image/webp'}[file.split('.').pop()]
 if(!/^[\w.-]+$/.test(file)||!type)return res.writeHead(404).end()
 fs.readFile(__dirname+'/public/'+file,(err,data)=>err?res.writeHead(404).end():res.writeHead(200,{'Content-Type':type,'Content-Length':data.length}).end(data))
}).listen(Number(process.env.KNIGHT_PORT??18945),'127.0.0.1')





const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const base=__dirname;
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const server=http.createServer((req,res)=>{let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}const file=path.resolve(base,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end('Not found');return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});fs.createReadStream(file).pipe(res);});
server.listen(4173,'0.0.0.0',()=>{
  console.log('MyUang komputer: http://localhost:4173');
  for(const list of Object.values(os.networkInterfaces()))for(const address of list)if(address.family==='IPv4'&&!address.internal)console.log('MyUang HP (Wi-Fi yang sama): http://'+address.address+':4173');
});

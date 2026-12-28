'use strict';
const http=require('http'),fs=require('fs'),path=require('path');
const {randomBytes,randomInt,randomUUID}=require('crypto');
const {WebSocketServer}=require('ws');
const G=require('./game');

function createServer(file=process.env.DATA_FILE||path.join(__dirname,'rooms.json')){
  let rooms={};
  try{rooms=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
  Object.values(rooms).forEach(r=>r.players.forEach(p=>p.online=false));
  const save=()=>{fs.writeFileSync(file+'.tmp',JSON.stringify(rooms));fs.renameSync(file+'.tmp',file)};
  const server=http.createServer((req,res)=>{
    if(req.url.split('?')[0]!=='/'){res.writeHead(404);return res.end()}
    res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
    fs.createReadStream(path.join(__dirname,'index.html')).pipe(res);
  });
  const wss=new WebSocketServer({server,maxPayload:2048});
  const send=(ws,m)=>ws.readyState===1&&ws.send(JSON.stringify(m));
  const broadcast=r=>wss.clients.forEach(c=>c.code===r.code&&send(c,{type:'state',state:G.view(r,c.pid)}));
  const newCode=()=>{let c;do c=Array.from({length:6},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[randomInt(31)]).join('');while(rooms[c]);return c};

  wss.on('connection',ws=>{
    ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>{});
    ws.on('message',raw=>{
      try{
        const m=JSON.parse(raw);
        if(['create','join','resume'].includes(m.type)){
          if(ws.code)throw new Error('Je zit al in een room');
          let r,p;
          const name=String(m.name||'').trim().slice(0,16);
          if(m.type==='create'){
            if(!name)throw new Error('Vul een naam in');
            r={code:newCode(),players:[],phase:'lobby',version:0};
          }else r=rooms[String(m.code||'').toUpperCase()];
          if(!r||!Object.hasOwn(r,'players'))throw new Error('Room niet gevonden');
          if(m.type==='resume'){
            p=r.players.find(x=>x.token===m.token);
            if(!p)throw new Error('Sessie niet gevonden');
          }else{
            if(!name)throw new Error('Vul een naam in');
            if(r.phase==='play')throw new Error('Wacht tot de ronde voorbij is');
            if(r.players.length>=8)throw new Error('Room is vol');
            if(r.players.some(x=>x.name.toLowerCase()===name.toLowerCase()))throw new Error('Naam is al in gebruik');
            p={id:randomUUID(),token:randomBytes(24).toString('hex'),name};
            r.players.push(p);r.host=r.host||p.id;rooms[r.code]=r;
          }
          p.online=true;ws.code=r.code;ws.pid=p.id;r.version++;
          send(ws,{type:'session',code:r.code,token:p.token});
          save();return broadcast(r);
        }
        const r=rooms[ws.code];
        if(!r)throw new Error('Niet in een room');
        // verouderde of dubbele acties worden geweigerd
        if(m.version!==r.version)throw new Error('De tafel is veranderd, probeer opnieuw');
        if(m.type==='start'){
          if(ws.pid!==r.host)throw new Error('Alleen de host kan starten');
          G.start(r);
        }else if(m.type==='skip'){
          const p=r.phase==='play'&&r.players[r.turn];
          if(!p||p.online)throw new Error('Alleen een offline speler kan worden overgeslagen');
          G.act(r,p.id,{type:'pass'});
        }else G.act(r,ws.pid,m);
        r.version++;save();broadcast(r);
      }catch(e){send(ws,{type:'error',message:e.message})}
    });
    ws.on('close',()=>{
      const r=rooms[ws.code];
      if(!r||[...wss.clients].some(c=>c!==ws&&c.pid===ws.pid&&c.readyState===1))return;
      r.players.find(p=>p.id===ws.pid).online=false;r.version++;save();broadcast(r);
    });
  });
  const beat=setInterval(()=>wss.clients.forEach(c=>{if(!c.alive)return c.terminate();c.alive=false;c.ping()}),25000);
  server.on('close',()=>clearInterval(beat));
  server.wss=wss;
  return server;
}
module.exports={createServer};
if(require.main===module){
  const port=process.env.PORT||3000;
  createServer().listen(port,()=>console.log('Silly Poker draait op http://localhost:'+port));
}

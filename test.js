const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),os=require('os');
const G=require('./game'),{createServer}=require('./server'),WebSocket=require('ws');
const mk=n=>({players:Array.from({length:n},(_,i)=>({id:'p'+i,name:'p'+i})),phase:'lobby',version:0});
const h=s=>s.split(' ');
// stapel waarbij hands[0] naar speler 0 gaat, enz.
const rig=(hands,river)=>{const used=[...hands,river].flatMap(h);return[...G.deck().filter(c=>!used.includes(c)),...h(river),...hands.slice().reverse().flatMap(h)]};
const A='2S 4H 6D 8C 10S',B='3S 5H 7D 9C 11S',R='2H 4D 6C 8S 12H';
const all=g=>[...g.stock,...g.discard,...g.river,...g.players.flatMap(p=>p.hand)];

test('delen met 8 spelers, 52 unieke kaarten',()=>{const g=mk(8);G.start(g);assert.equal(new Set(all(g)).size,52);assert(g.players.every(p=>p.hand.length===5));assert.equal(g.river.length,5)});
test('alle pokerhanden in volgorde, gelijkspel en kickers',()=>{
  const l=['2S 4H 6D 8C 10S','2S 2H 6D 8C 10S','2S 2H 6D 6C 10S','2S 2H 2D 8C 10S','14S 2H 3D 4C 5S','2S 4S 6S 8S 10S','2S 2H 2D 8C 8S','2S 2H 2D 2C 10S','9S 10S 11S 12S 13S','10S 11S 12S 13S 14S'];
  l.forEach((x,i)=>assert.equal(G.evaluate(h(x))[0],i));
  assert.equal(G.compare(G.evaluate(h(A)),G.evaluate(h('2H 4D 6C 8S 10H'))),0);
  assert(G.compare(G.evaluate(h('9S 9H 14D 3C 2S')),G.evaluate(h('9D 9C 13D 3H 2H')))>0);
});
test('vuile was',()=>{const g=mk(2);G.start(g,rig([A,B],'2H 3D 4C 5S 6H'));assert(g.washed);assert.equal(g.discard.length,5);assert.equal(new Set(all(g)).size,52)});
test('drie ruilacties, beurtcontrole en nieuwe stapel',()=>{
  const g=mk(2);G.start(g,rig([A,B],R));g.dealer=1;g.turn=0;
  assert.throws(()=>G.act(g,'p1',{type:'pass'}));
  G.act(g,'p0',{type:'river',hand:0,river:4});assert.equal(g.players[0].hand[0],'12H');assert.equal(g.river[4],'2S');
  g.discard.push(...g.stock.splice(0));const n=g.discard.length;
  G.act(g,'p1',{type:'blind',hand:0});assert.equal(g.stock.length,n-1);assert.deepEqual(g.discard,['3S']);
  const river=[...g.river],hand=[...g.players[0].hand];G.act(g,'p0',{type:'all'});
  assert.deepEqual(g.players[0].hand,river);assert.deepEqual(g.river,hand);assert.equal(new Set(all(g)).size,52);
});
test('passen geeft anderen precies één beurt; dealer schuift door',()=>{
  const g=mk(3);G.start(g);const d=g.dealer;const who=()=>g.players[g.turn].id;
  G.act(g,who(),{type:'pass'});G.act(g,who(),{type:'pass'});assert.equal(g.phase,'play');
  G.act(g,who(),{type:'pass'});assert.equal(g.phase,'end');G.start(g);assert.equal(g.dealer,(d+1)%3);
});
test('royal flush wint direct, gedeelde winst bij showdown',()=>{
  const g=mk(2);G.start(g,rig(['10H 11H 12H 13H 14H',B],R));assert.deepEqual(g.winners,['p0']);
  const t=mk(2);G.start(t,rig([A,'2H 4D 6C 8S 10H'],'2D 3D 7C 9S 12H'));
  while(t.phase==='play')G.act(t,t.players[t.turn].id,{type:'pass'});assert.equal(t.winners.length,2);
});
test('websockets: geheime kaarten, disconnect, reconnect, herstart',async()=>{
  const file=os.tmpdir()+'/silly-'+process.pid+'.json';
  let srv=createServer(file);await new Promise(r=>srv.listen(0,r));
  const client=async()=>{const ws=new WebSocket('ws://localhost:'+srv.address().port),c={ws,log:[]};ws.on('message',m=>c.log.push(JSON.parse(m)));await new Promise(r=>ws.on('open',r));return c};
  const wait=async f=>{for(let i=0;i<200;i++){const v=f();if(v)return v;await new Promise(r=>setTimeout(r,10))}throw new Error('timeout')};
  const state=c=>c.log.filter(m=>m.type==='state').pop()?.state;
  const a=await client();a.ws.send('{"type":"create","name":"An"}');
  const sa=await wait(()=>a.log.find(m=>m.type==='session'));
  const b=await client();b.ws.send(JSON.stringify({type:'join',code:sa.code,name:'Bo'}));
  await wait(()=>state(a)?.players.length===2&&state(b));
  a.ws.send(JSON.stringify({type:'start',version:state(a).version}));
  await wait(()=>state(a).round===1&&state(b).round===1);
  const s=state(b);if(s.phase==='play'){assert.equal(s.players[0].hand,null);assert(!('stock'in s&&Array.isArray(s.stock)))}
  assert(!JSON.stringify(b.log).includes(sa.token));
  a.ws.close();await wait(()=>state(b).players[0].online===false);
  b.ws.close();srv.wss.clients.forEach(c=>c.terminate());await new Promise(r=>srv.close(r));
  srv=createServer(file);await new Promise(r=>srv.listen(0,r));
  const again=await client();again.ws.send(JSON.stringify({type:'resume',code:sa.code,token:sa.token}));
  await wait(()=>state(again)?.players[0].hand.length===5);
  again.ws.close();srv.close();fs.rmSync(file,{force:true});
});

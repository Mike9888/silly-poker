'use strict';
const {randomInt}=require('crypto');
// true = bij "ruil met river" gaat je oude kaart naar de discard pile en komt er een nieuwe in de river
const RIVER_SWAP_DISCARDS=false;
const fail=m=>{throw new Error(m)};
const deck=()=>[...'SHDC'].flatMap(s=>[2,3,4,5,6,7,8,9,10,11,12,13,14].map(r=>r+s));
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
// [categorie 0..9, ...beslissende waarden]
function evaluate(h){
  const r=h.map(c=>parseInt(c)).sort((a,b)=>b-a);
  const flush=h.every(c=>c.slice(-1)===h[0].slice(-1));
  const n={};r.forEach(x=>n[x]=(n[x]||0)+1);
  const g=Object.keys(n).map(Number).sort((a,b)=>n[b]-n[a]||b-a);
  let high=0;
  if(g.length===5){if(r[0]-r[4]===4)high=r[0];else if(r.join()==='14,5,4,3,2')high=5}
  if(high&&flush)return[high===14?9:8,high];
  if(n[g[0]]===4)return[7,...g];
  if(n[g[0]]===3&&n[g[1]]===2)return[6,...g];
  if(flush)return[5,...r];
  if(high)return[4,high];
  if(n[g[0]]===3)return[3,...g];
  if(n[g[0]]===2)return[n[g[1]]===2?2:1,...g];
  return[0,...r];
}
function compare(a,b){for(let i=0;i<Math.max(a.length,b.length);i++){const d=(a[i]||0)-(b[i]||0);if(d)return d}return 0}
const NAMES=['Hoge kaart','Eén paar','Twee paar','Three of a Kind','Straight','Flush','Full House','Four of a Kind','Straight Flush','Royal Flush'];

function draw(g){
  if(!g.stock.length){g.stock=shuffle(g.discard);g.discard=[]}
  return g.stock.pop();
}
function finish(g,winners){
  g.phase='end';g.turn=null;
  if(!winners){
    const s=g.players.map(p=>[p,evaluate(p.hand)]);
    const best=s.map(x=>x[1]).sort(compare).pop();
    winners=s.filter(x=>!compare(x[1],best)).map(x=>x[0]);
  }
  g.winners=winners.map(p=>p.id);
}
function royal(g,list){const w=list.filter(p=>evaluate(p.hand)[0]===9);if(w.length)finish(g,w);return w.length>0}
function start(g,cards){
  if(g.phase==='play')fail('De ronde loopt al');
  const n=g.players.length;
  if(n<2||n>8)fail('Er zijn 2 tot 8 spelers nodig');
  g.dealer=g.dealer==null?randomInt(n):(g.dealer+1)%n;
  g.stock=cards||shuffle(deck());g.discard=[];
  g.players.forEach(p=>{p.hand=g.stock.splice(-5);p.passed=false});
  g.river=g.stock.splice(-5);
  g.washed=evaluate(g.river)[0]>=4;
  if(g.washed){g.discard.push(...g.river);g.river=g.stock.splice(-5)}
  g.phase='play';g.blinds=0;g.winners=[];g.last=null;g.turn=(g.dealer+1)%n;g.round=(g.round||0)+1;
  royal(g,g.players);
}
function advance(g){
  if(g.last){
    g.last=g.last.filter(id=>!g.players.find(p=>p.id===id).passed);
    if(!g.last.length)return finish(g);
  }
  const n=g.players.length;
  for(let i=1;i<=n;i++){
    const k=(g.turn+i)%n,p=g.players[k];
    if(!p.passed&&(!g.last||g.last.includes(p.id))){g.turn=k;return}
  }
  finish(g);
}
function act(g,id,a){
  if(g.phase!=='play')fail('Er is geen ronde bezig');
  const p=g.players[g.turn];
  if(p.id!==id)fail('Je bent niet aan de beurt');
  const valid=i=>Number.isInteger(i)&&i>=0&&i<5;
  if(a.type==='river'){
    if(!valid(a.hand)||!valid(a.river))fail('Kies één eigen kaart en één riverkaart');
    const old=p.hand[a.hand];p.hand[a.hand]=g.river[a.river];
    if(RIVER_SWAP_DISCARDS){g.discard.push(old);g.river[a.river]=draw(g)}else g.river[a.river]=old;
  }else if(a.type==='blind'){
    if(!valid(a.hand))fail('Kies één eigen kaart');
    const card=draw(g);g.discard.push(p.hand[a.hand]);p.hand[a.hand]=card;
  }else if(a.type==='all'){
    [p.hand,g.river]=[g.river,p.hand];
  }else if(a.type==='pass'){
    p.passed=true;
    if(!g.last)g.last=g.players.filter(x=>x!==p&&!x.passed).map(x=>x.id);
  }else fail('Onbekende actie');
  // na 3 keer blind ruilen op rij komt er een nieuwe river
  g.blinds=a.type==='blind'?(g.blinds||0)+1:0;
  if(g.blinds===3){
    const fresh=Array.from({length:5},()=>draw(g));
    g.discard.push(...g.river);g.river=fresh;g.blinds=0;
  }
  if(g.last)g.last=g.last.filter(x=>x!==id);
  if(!royal(g,[p]))advance(g);
}
// Alleen wat deze speler mag zien
function view(g,id){
  const end=g.phase==='end';
  return{code:g.code,phase:g.phase,version:g.version,round:g.round||0,washed:!!g.washed,you:id,host:g.host,
    river:g.river||[],stock:(g.stock||[]).length,discard:(g.discard||[]).length,lastRound:!!g.last,
    turn:g.phase==='play'?g.players[g.turn].id:null,winners:g.winners||[],
    players:g.players.map((p,i)=>({id:p.id,name:p.name,online:!!p.online,passed:!!p.passed,dealer:i===g.dealer,
      cards:(p.hand||[]).length,hand:(end||p.id===id)?p.hand||[]:null,
      rank:end&&p.hand?NAMES[evaluate(p.hand)[0]]:null}))};
}
module.exports={deck,shuffle,evaluate,compare,start,act,view};

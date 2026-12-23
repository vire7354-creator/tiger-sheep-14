import {initial,apply,phase,destinations,SHEEP,TIGER} from './game.js';
import {Network,validCode} from './net.js';
const $=id=>document.getElementById(id);
let state=initial(),net=null,mode='home',host=false,hostSide=TIGER,round=0,selected=null,ready={host:false,guest:false},pending=false;
const sideName=s=>s===SHEEP?'羊方':'虎方';
const mySide=()=>host?hostSide:(hostSide===SHEEP?TIGER:SHEEP);
const notice=t=>{$('notice').textContent=t};
function showGame(){ $('home').hidden=true;$('game').hidden=false;render() }
function render(){
  $('turn').textContent=state.result?'本局結束':'輪到'+sideName(state.turn);
  $('phase').textContent=(phase(state)==='place'?'放羊':'走羊')+' · 手上 '+state.hand+' 隻';
  $('score').textContent='已吃 '+state.captured+' / 5 · '+state.ply+' 步';
  $('result').textContent=state.result?(state.result.winner==='draw'?'和局':sideName(state.result.winner)+'獲勝')+'　'+state.result.reason:mode==='online'&&mySide()!==state.turn?'你是'+sideName(mySide())+'，請等待對手。':(mode==='online'?'你是'+sideName(mySide())+'。':'同機雙方輪流操作。')+(state.turn===SHEEP&&state.hand?'點空點放羊。':'先選棋子，再選目的點。');
  $('restart').disabled=!!net?.closed;
  const svg=$('board'), ns='http://www.w3.org/2000/svg';svg.replaceChildren();
  const el=(tag,attrs,parent=svg)=>{let n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n};
  const xy=i=>[28+(i%5)*76,28+Math.floor(i/5)*76];
  for(let i=0;i<25;i++)for(let j=i+1;j<25;j++){
    let r=Math.floor(i/5),c=i%5,rr=Math.floor(j/5),cc=j%5,dr=rr-r,dc=cc-c;
    if(!(Math.abs(dr)+Math.abs(dc)===1||(Math.abs(dr)===1&&Math.abs(dc)===1&&(r+c)%2===0)))continue;
    let [x,y]=xy(i),[xx,yy]=xy(j);el('line',{x1:x,y1:y,x2:xx,y2:yy,stroke:'#63844d','stroke-width':2});
  }
  const targets=selected===null?[]:destinations(state,selected,state.turn).map(m=>m.to);
  for(let i=0;i<25;i++){
    const [x,y]=xy(i),v=state.board[i],g=el('g',{class:'point',tabindex:0,role:'button','aria-label':'第 '+(Math.floor(i/5)+1)+' 行 '+(i%5+1)+' 列 '+(v===TIGER?'老虎':v===SHEEP?'羊':'空點')});
    el('circle',{cx:x,cy:y,r:18,class:'hit',fill:i===selected?'#ffdc73':targets.includes(i)?'#a2cf7a':'transparent',stroke:i===selected?'#9c641b':'none','stroke-width':3},g);
    el('circle',{cx:x,cy:y,r:v?14:4,fill:v===TIGER?'#e9a044':v===SHEEP?'#fffdf0':'#537345',stroke:v?'#4e573c':'none','stroke-width':1.5},g);
    if(v){let t=el('text',{x,y:y+5,'text-anchor':'middle','font-size':13,'font-weight':700,fill:'#27362c','pointer-events':'none'},g);t.textContent=v===TIGER?'虎':'羊'}
    g.addEventListener('click',()=>point(i));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();point(i)}});
  }
}
function point(i){
  if(state.result){notice('本局已結束');return}
  if(mode==='online'&&mySide()!==state.turn){notice('還沒輪到你');return}
  if(pending){notice('等待裁判回覆');return}
  if(state.turn===SHEEP&&state.hand>0){
    if(state.board[i]===SHEEP){notice('20 隻羊放完前不能移動羊');return}
    submit({to:i});return;
  }
  if(state.board[i]===state.turn){selected=i;notice('');render();return}
  if(selected===null){notice('請先選擇自己的棋子');return}
  submit({from:selected,to:i});
}
function referee(side,action){
  const r=apply(state,side,action);
  if(!r.ok)return r;
  state=r.state;selected=null;notice('');render();
  if(mode==='online'&&host)net.send('state',{state,hostSide,round});
  return r;
}
function submit(action){
  if(mode==='online'&&!host){pending=true;net.send('move',{action});return}
  const r=referee(mode==='practice'?state.turn:mySide(),action);
  if(!r.ok)notice(r.reason);
}
function resetRound(){
  round++;hostSide=hostSide===SHEEP?TIGER:SHEEP;state=initial();selected=null;ready={host:false,guest:false};pending=false;notice('新的一局');render();
  if(mode==='online'&&host)net.send('state',{state,hostSide,round});
}
function maybeRestart(){if(host&&ready.host&&ready.guest)resetRound()}
function message(m){
  if(host){
    if(m.type==='hello'){net.send('state',{state,hostSide,round});return}
    if(m.type==='move'){const r=referee(mySide()===SHEEP?TIGER:SHEEP,m.action);if(!r.ok)net.send('reject',{reason:r.reason});return}
    if(m.type==='restart'){ready.guest=true;notice('對手已要求再來一局');maybeRestart()}
  }else{
    if(m.type==='state'&&m.state&&Array.isArray(m.state.board)&&m.state.board.length===25){
      state=m.state;hostSide=m.hostSide;round=m.round;selected=null;pending=false;ready={host:false,guest:false};notice('');showGame();
    }else if(m.type==='reject'){pending=false;notice(m.reason||'裁判拒絕此步')}
  }
}
async function connect(code){
  notice('連線中…');$('host').disabled=true;
  net=new Network({notice, message, connected:()=>{notice('已連線');if(host){state=initial();showGame()}},offline:()=>{pending=false;notice('對手已離線');$('restart').disabled=true;$('home').hidden=true;$('game').hidden=false}});
  try{
    const room=await net.start(code);
    if(host){$('roomCode').textContent=room;$('invite').hidden=false;notice('等待對手加入…');$('copy').onclick=async()=>{
      const url=new URL(location.href);url.search='';url.searchParams.set('room',room);
      try{await navigator.clipboard.writeText(url.href);notice('邀請連結已複製')}catch{notice('邀請連結：'+url.href)}
    }}
  }catch(e){net.stop();net=null;mode='home';notice('連線失敗：'+(e.type||e.message||'請重試'))}
  finally{$('host').disabled=false}
}
$('host').onclick=()=>{mode='online';host=true;hostSide=TIGER;round=0;state=initial();connect(null)};
$('joinForm').onsubmit=e=>{e.preventDefault();const code=$('code').value.trim().toUpperCase();if(!validCode(code)){notice('請輸入有效的四碼代碼');return}mode='online';host=false;connect(code)};
$('practice').onclick=()=>{net?.stop();net=null;mode='practice';state=initial();selected=null;notice('');showGame()};
$('cancel').onclick=()=>{net?.stop();net=null;mode='home';$('invite').hidden=true;notice('已取消開房')};
$('restart').onclick=()=>{
  if(mode==='practice'){resetRound();return}
  if(mode!=='online'||net?.closed)return;
  if(host){ready.host=true;notice('已要求再來一局，等待對手');maybeRestart()}
  else{net.send('restart');notice('已要求再來一局，等待對手')}
};
$('exit').onclick=()=>{net?.stop();net=null;mode='home';state=initial();selected=null;ready={host:false,guest:false};$('game').hidden=true;$('home').hidden=false;$('invite').hidden=true;notice('')};
const room=new URL(location.href).searchParams.get('room');if(room&&validCode(room.toUpperCase())){$('code').value=room.toUpperCase();notice('已填入邀請代碼，請按加入。')}
window.addEventListener('pagehide',()=>net?.stop());

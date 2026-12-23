const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const prefix='jit1151-14-';
export const validCode=c=>/^[A-HJ-NP-Z2-9]{4}$/.test(c);
function randomCode(){const bytes=crypto.getRandomValues(new Uint8Array(4));return [...bytes].map(x=>alphabet[x%alphabet.length]).join('')}
export class Network {
  constructor(events){this.events=events;this.peer=null;this.conn=null;this.host=false;this.last=0;this.timer=null;this.closed=false}
  send(type,data={}){if(this.conn?.open)this.conn.send(JSON.stringify({type,...data}))}
  async start(code=null){
    if(!window.Peer)throw Error('PeerJS 載入失敗，請檢查網路');
    this.host=code===null;this.closed=false;
    if(code&&!validCode(code))throw Error('房間代碼格式錯誤');
    const open=()=>new Promise((resolve,reject)=>{
      const id=this.host?prefix+randomCode():undefined;
      const p=this.peer=id?new Peer(id):new Peer();
      p.on('open',()=>resolve(id?.slice(prefix.length)||code));
      p.on('connection',c=>{if(!this.host||this.conn){c.close();return}this.bind(c)});
      p.on('error',e=>{if(!p.open){p.destroy();reject(e)}else if(e.type==='peer-unavailable'){this.events.notice('找不到房間，請確認代碼');this.offline()}else this.events.notice('連線服務：'+e.type)});
      p.on('disconnected',()=>{if(!this.closed&&!p.destroyed){try{p.reconnect()}catch{}}});
    });
    let room;
    for(let i=0;i<8;i++){try{room=await open();break}catch(e){if(!this.host||e.type!=='unavailable-id'||i===7)throw e}}
    if(!this.host)this.bind(this.peer.connect(prefix+code,{reliable:true}));
    return room;
  }
  bind(c){
    this.conn=c;
    c.on('open',()=>{
      this.last=Date.now();this.send('hello');
      this.events.connected();
      this.timer=setInterval(()=>{
        if(Date.now()-this.last>6000){this.offline();return}
        this.send('ping',{t:Date.now()});
      },2000);
    });
    c.on('data',raw=>{
      let m;try{m=typeof raw==='string'?JSON.parse(raw):raw}catch{return}
      if(!m||typeof m.type!=='string')return;
      this.last=Date.now();
      if(m.type==='ping'){this.send('pong',{t:m.t});return}
      if(m.type==='pong')return;
      if(m.type==='bye'){this.offline();return}
      this.events.message(m);
    });
    c.on('close',()=>this.offline());
    c.on('error',()=>this.offline());
  }
  offline(){if(this.closed)return;this.closed=true;clearInterval(this.timer);this.events.offline();this.peer?.destroy()}
  stop(){if(this.closed)return;this.send('bye');this.closed=true;clearInterval(this.timer);this.conn?.close();this.peer?.destroy()}
}

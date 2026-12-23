// Pure referee rules. Points are numbered row * 5 + column.
export const SHEEP = 'sheep', TIGER = 'tiger';
const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
export function adjacent(a,b) {
  if (!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>24||b>24||a===b) return false;
  const r=Math.floor(a/5), c=a%5, dr=Math.abs(Math.floor(b/5)-r), dc=Math.abs(b%5-c);
  return dr+dc===1 || (dr===1&&dc===1&&(r+c)%2===0);
}
export function initial() {
  const board=Array(25).fill(null); for (const i of [0,4,20,24]) board[i]=TIGER;
  return {board, hand:20, captured:0, turn:SHEEP, ply:0, result:null};
}
export function phase(s) { return s.hand>0?'place':'move'; }
export function destinations(s,from,side) {
  if (s.board[from]!==side) return [];
  const out=[];
  for (let to=0;to<25;to++) {
    if (s.board[to]!==null) continue;
    if (adjacent(from,to)) out.push({to, over:null});
    else if (side===TIGER) {
      const r=Math.floor(from/5),c=from%5, rr=Math.floor(to/5),cc=to%5;
      const dr=rr-r, dc=cc-c;
      if (Math.abs(dr)>2||Math.abs(dc)>2||dr%2||dc%2) continue;
      const mid=(r+dr/2)*5+c+dc/2;
      if (adjacent(from,mid)&&adjacent(mid,to)&&s.board[mid]===SHEEP) out.push({to,over:mid});
    }
  }
  return out;
}
export function tigerCanMove(s) {
  return s.board.some((v,i)=>v===TIGER&&destinations(s,i,TIGER).length>0);
}
export function apply(s,side,action) {
  const fail=reason=>({ok:false,reason});
  if (s.result) return fail('本局已結束');
  if (side!==s.turn) return fail('還沒輪到你');
  if (!action||!Number.isInteger(action.to)||action.to<0||action.to>24) return fail('請選擇有效的點');
  const {to,from}=action;
  if (s.board[to]!==null) return fail('這個點已有棋子');
  const n={...s,board:[...s.board],ply:s.ply+1};
  if (side===SHEEP&&s.hand>0) {
    if (from!=null) return fail('20 隻羊放完前不能移動羊');
    n.board[to]=SHEEP; n.hand--;
  } else {
    if (!Number.isInteger(from)||from<0||from>24||s.board[from]!==side) return fail('請先選擇自己的棋子');
    const move=destinations(s,from,side).find(m=>m.to===to);
    if (!move) return fail('不符合棋盤連線或跳吃規則');
    n.board[from]=null; n.board[to]=side;
    if (move.over!==null) { n.board[move.over]=null; n.captured++; }
  }
  n.turn=side===SHEEP?TIGER:SHEEP;
  if (n.captured>=5) n.result={winner:TIGER,reason:'老虎已吃掉 5 隻羊'};
  else if (!tigerCanMove(n)) n.result={winner:SHEEP,reason:'4 隻老虎都無路可走'};
  else if (n.ply>=100) n.result={winner:'draw',reason:'雙方合計 100 步，和局'};
  return {ok:true,state:n};
}

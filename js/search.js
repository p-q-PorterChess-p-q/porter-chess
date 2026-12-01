
// ---------- engine: alpha-beta search with quiescence ----------
const VAL={P:100,N:320,B:330,R:500,Q:900,K:0,T:280};
const RES_VAL=230;
const PST={
P:[0,0,0,0,0,0,0,0, 5,10,10,-20,-20,10,10,5, 5,-5,-10,0,0,-10,-5,5, 0,0,0,20,20,0,0,0, 5,5,10,25,25,10,5,5, 10,10,20,30,30,20,10,10, 50,50,50,50,50,50,50,50, 0,0,0,0,0,0,0,0],
N:[-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,5,5,0,-20,-40, -30,5,10,15,15,10,5,-30, -30,0,15,20,20,15,0,-30, -30,5,15,20,20,15,5,-30, -30,0,10,15,15,10,0,-30, -40,-20,0,0,0,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
B:[-20,-10,-10,-10,-10,-10,-10,-20, -10,5,0,0,0,0,5,-10, -10,10,10,10,10,10,10,-10, -10,0,10,10,10,10,0,-10, -10,5,5,10,10,5,5,-10, -10,0,5,10,10,5,0,-10, -10,0,0,0,0,0,0,-10, -20,-10,-10,-10,-10,-10,-10,-20],
R:[0,0,0,5,5,0,0,0, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 5,10,10,10,10,10,10,5, 0,0,0,0,0,0,0,0],
Q:[-20,-10,-10,-5,-5,-10,-10,-20, -10,0,5,0,0,0,0,-10, -10,5,5,5,5,5,0,-10, 0,0,5,5,5,5,0,-5, -5,0,5,5,5,5,0,-5, -10,0,5,5,5,5,0,-10, -10,0,0,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
K:[20,30,10,0,0,10,30,20, 20,20,0,0,0,0,20,20, -10,-20,-20,-20,-20,-20,-20,-10, -20,-30,-30,-40,-40,-30,-30,-20, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30],
KE:[-50,-30,-30,-30,-30,-30,-30,-50, -30,-30,0,0,0,0,-30,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-20,-10,0,0,-10,-20,-30, -50,-40,-30,-20,-20,-30,-40,-50],
T:[-10,-5,-5,-5,-5,-5,-5,-10, -5,0,0,0,0,0,0,-5, -5,0,5,5,5,5,0,-5, -5,0,5,10,10,5,0,-5, -5,0,5,10,10,5,0,-5, -5,0,5,5,5,5,0,-5, -5,0,0,0,0,0,0,-5, -10,-5,-5,-5,-5,-5,-5,-10]};
function evaluate(s){
  let sc=0,np=0;
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const p=s.b[r][f];if(p&&(p.t==='Q'||p.t==='R'||p.t==='B'||p.t==='N'))np+=VAL[p.t];}
  const endg=np<=2600;
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){
    const p=s.b[r][f];if(!p)continue;
    const rr=p.c==='w'?r:7-r;
    const tab=p.t==='K'?(endg?PST.KE:PST.K):PST[p.t];
    let v=VAL[p.t]+tab[rr*8+f];
    if(p.t==='T'&&attacked(s,r,f,opp(p.c)))v-=attacked(s,r,f,p.c)?25:70;
    sc+=p.c==='w'?v:-v;
  }
  sc+=(s.res.w.L+s.res.w.R-s.res.b.L-s.res.b.R)*RES_VAL;
  return s.turn==='w'?sc:-sc;
}
const MATE=100000;
const mkey=m=>m.k+m.fr+','+m.ff+','+m.tr+','+m.tf+(m.promo||'')+(m.side||'');
function orderScore(s,m,ttm,killers,ply){
  if(ttm&&mkey(m)===ttm)return 1e6;
  let sc=0;
  if(m.k==='m'){
    const t=s.b[m.tr][m.tf];
    if(t)sc+=10000+VAL[t.t]*10-VAL[s.b[m.fr][m.ff].t]/10;
    else if(m.ep)sc+=10900;
    if(m.promo)sc+=9000+VAL[m.promo];
  }
  if(killers[ply]&&killers[ply].includes(mkey(m)))sc+=5000;
  return sc;
}
function search(s0,opts){
  const tEnd=Date.now()+(opts.ms||1000),maxD=opts.depth||64,noise=opts.noise||0;
  let nodes=0,stop=false;const TT=new Map(),killers=[];const seen=new Set(opts.hist||[]),path=[];
  function quiesce(s,a,b,ply){
    if((++nodes&1023)===0&&Date.now()>tEnd)stop=true;
    const stand=evaluate(s);
    if(stand>=b)return stand;if(stand>a)a=stand;
    if(ply>12)return stand;
    const ms=pseudo(s).filter(m=>m.k==='m'&&(m.cap||m.promo));
    ms.sort((x,y)=>orderScore(s,y,null,[],0)-orderScore(s,x,null,[],0));
    for(const m of ms){
      const n=apply(s,m);if(inCheck(n,s.turn))continue;
      const v=-quiesce(n,-b,-a,ply+1);
      if(stop)return 0;
      if(v>=b)return v;if(v>a)a=v;
    }
    return a;
  }
  function neg(s,d,a,b,ply){
    if((++nodes&1023)===0&&Date.now()>tEnd)stop=true;
    if(stop)return 0;
    const chk=inCheck(s,s.turn);
    if(chk)d++;
    if(d<=0)return quiesce(s,a,b,ply);
    if(s.hm>=100)return 0;
    const k=key(s);
    if(ply>0&&(seen.has(k)||path.includes(k)))return 0;
    const e=TT.get(k);let ttm=null;
    if(e){ttm=e.m;if(e.d>=d&&ply>0){if(e.f===0)return e.v;if(e.f===1&&e.v>=b)return e.v;if(e.f===2&&e.v<=a)return e.v;}}
    const ms=pseudo(s);
    const os=ms.map(m=>orderScore(s,m,ttm,killers,ply));
    const idx=ms.map((_,i)=>i).sort((x,y)=>os[y]-os[x]);
    let best=-Infinity,bm=null,legal=0;const a0=a;
    for(const i of idx){
      const m=ms[i],n=apply(s,m);if(inCheck(n,s.turn))continue;
      legal++;
      path.push(k);const v=-neg(n,d-1,-b,-a,ply+1);path.pop();
      if(stop)return 0;
      if(v>best){best=v;bm=m;}
      if(v>a)a=v;
      if(a>=b){if(m.k!=='m'||!m.cap){(killers[ply]=killers[ply]||[]).unshift(mkey(m));killers[ply].length=2;}break;}
    }
    if(!legal)return chk?-MATE+ply:0;
    TT.set(k,{d,v:best,f:best<=a0?2:best>=b?1:0,m:bm?mkey(bm):null});
    return best;
  }
  const root=legalMoves(s0);
  if(!root.length)return null;
  let bestM=root[0],bestV=0,depth=0;
  for(let d=1;d<=maxD;d++){
    let a=-Infinity,cur=null,curV=-Infinity;
    const e=TT.get(key(s0)),ttm=e?e.m:null;
    const order=root.slice().sort((x,y)=>orderScore(s0,y,ttm,killers,0)-orderScore(s0,x,ttm,killers,0));
    for(const m of order){
      path.push(key(s0));let v=-neg(apply(s0,m),d-1,-Infinity,-a,1);path.pop();
      if(stop)break;
      if(noise)v+=Math.round((Math.random()*2-1)*noise);
      if(v>curV){curV=v;cur=m;}
      if(v>a)a=v;
    }
    if(stop&&!cur)break;
    if(cur){bestM=cur;bestV=curV;depth=d;TT.set(key(s0),{d,v:curV,f:0,m:mkey(cur)});}
    if(stop||Math.abs(curV)>MATE-200)break;
    if(Date.now()>tEnd)break;
  }
  return{m:bestM,v:bestV,depth,nodes};
}

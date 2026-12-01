const FILES='abcdefgh';
const KN=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const RO=[[1,0],[-1,0],[0,1],[0,-1]],BI=[[1,1],[1,-1],[-1,1],[-1,-1]],QU=RO.concat(BI);
const on=(r,f)=>r>=0&&r<8&&f>=0&&f<8;
const opp=c=>c==='w'?'b':'w';
const sq=(r,f)=>FILES[f]+(r+1);

function init(){
  const b=Array.from({length:8},()=>Array(8).fill(null));const back='RNBQKBNR';
  for(let f=0;f<8;f++){b[0][f]={c:'w',t:back[f]};b[1][f]={c:'w',t:'P'};b[6][f]={c:'b',t:'P'};b[7][f]={c:'b',t:back[f]};}
  return{b,turn:'w',cr:{wK:1,wQ:1,bK:1,bQ:1},ep:null,hm:0,res:{w:{L:1,R:1},b:{L:1,R:1}}};
}
const clone=s=>({b:s.b.map(r=>r.map(p=>p?{...p}:null)),turn:s.turn,cr:{...s.cr},ep:s.ep?{...s.ep}:null,hm:s.hm,res:{w:{...s.res.w},b:{...s.res.b}}});

function attacked(s,r,f,by){
  const b=s.b,pr=by==='w'?r-1:r+1;
  for(const df of[-1,1]){if(on(pr,f+df)){const p=b[pr][f+df];if(p&&p.c===by&&p.t==='P')return true;}}
  for(const[dr,df]of KN){const R=r+dr,F=f+df;if(on(R,F)){const p=b[R][F];if(p&&p.c===by&&p.t==='N')return true;}}
  for(const[dr,df]of QU){const R=r+dr,F=f+df;if(on(R,F)){const p=b[R][F];if(p&&p.c===by&&p.t==='K')return true;}}
  const ray=(dirs,ts)=>{for(const[dr,df]of dirs){let R=r+dr,F=f+df;while(on(R,F)){const p=b[R][F];if(p){if(p.c===by&&ts.includes(p.t))return true;break;}R+=dr;F+=df;}}return false;};
  return ray(RO,'RQ')||ray(BI,'BQ');
}
function kpos(s,c){for(let r=0;r<8;r++)for(let f=0;f<8;f++){const p=s.b[r][f];if(p&&p.c===c&&p.t==='K')return[r,f];}return null;}
function inCheck(s,c){const k=kpos(s,c);return k?attacked(s,k[0],k[1],opp(c)):false;}

function pseudo(s){
  const c=s.turn,o=opp(c),b=s.b,out=[];
  const dir=c==='w'?1:-1,start=c==='w'?1:6,last=c==='w'?7:0,home=c==='w'?0:7;
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){
    const p=b[r][f];if(!p||p.c!==c)continue;
    const add=(tr,tf,x={})=>out.push({k:'m',fr:r,ff:f,tr,tf,...x});
    const slide=(dirs,capOK)=>{for(const[dr,df]of dirs){let R=r+dr,F=f+df;while(on(R,F)){const t=b[R][F];if(t){if(capOK&&t.c!==c)add(R,F,{cap:1});break;}add(R,F);R+=dr;F+=df;}}};
    const jump=(dirs,capOK)=>{for(const[dr,df]of dirs){const R=r+dr,F=f+df;if(!on(R,F))continue;const t=b[R][F];if(!t)add(R,F);else if(capOK&&t.c!==c)add(R,F,{cap:1});}};
    if(p.t==='P'){
      const r1=r+dir;
      const addP=(tf,x={})=>{if(r1===last)for(const q of'QRBN')add(r1,tf,{...x,promo:q});else add(r1,tf,x);};
      if(on(r1,f)&&!b[r1][f]){addP(f);if(r===start&&!b[r+2*dir][f])add(r+2*dir,f,{dbl:1});}
      for(const df of[-1,1]){const tf=f+df;if(!on(r1,tf))continue;const t=b[r1][tf];
        if(t&&t.c!==c)addP(tf,{cap:1});else if(!t&&s.ep&&s.ep.r===r1&&s.ep.f===tf)add(r1,tf,{ep:1,cap:1});}
    }else if(p.t==='N')jump(KN,true);
    else if(p.t==='B')slide(BI,true);
    else if(p.t==='R')slide(RO,true);
    else if(p.t==='Q')slide(QU,true);
    else if(p.t==='K'){
      jump(QU,true);
      if(r===home&&f===4&&!attacked(s,home,4,o)){
        const rk=b[home][7],rq=b[home][0];
        if(s.cr[c+'K']&&rk&&rk.t==='R'&&rk.c===c&&!b[home][5]&&!b[home][6]&&!attacked(s,home,5,o)&&!attacked(s,home,6,o))add(home,6,{castle:'K'});
        if(s.cr[c+'Q']&&rq&&rq.t==='R'&&rq.c===c&&!b[home][1]&&!b[home][2]&&!b[home][3]&&!attacked(s,home,3,o)&&!attacked(s,home,2,o))add(home,2,{castle:'Q'});
      }
    }else if(p.t==='T'){
      slide(QU,false);jump(KN,false);
      for(let R=0;R<8;R++)for(let F=0;F<8;F++){const t=b[R][F];if(t&&t.c===c&&'KQRBN'.includes(t.t))out.push({k:'s',fr:r,ff:f,tr:R,tf:F});}
    }
  }
  for(const side of['L','R']){
    if(!s.res[c][side])continue;
    const vr=home,vf=side==='L'?-1:8;
    for(const[dr,df]of QU){let R=vr+dr,F=vf+df;while(on(R,F)&&!b[R][F]){out.push({k:'e',side,tr:R,tf:F});R+=dr;F+=df;}}
    for(const[dr,df]of KN){const R=vr+dr,F=vf+df;if(on(R,F)&&!b[R][F])out.push({k:'e',side,tr:R,tf:F});}
  }
  return out;
}

function apply(s,m){
  const n=clone(s),b=n.b,c=s.turn;let cap=false,pawn=false;const touch=[];
  if(m.k==='e'){n.res[c][m.side]=0;b[m.tr][m.tf]={c,t:'T'};touch.push([m.tr,m.tf]);}
  else if(m.k==='s'){const a=b[m.fr][m.ff];b[m.fr][m.ff]=b[m.tr][m.tf];b[m.tr][m.tf]=a;touch.push([m.fr,m.ff],[m.tr,m.tf]);}
  else{
    const p=b[m.fr][m.ff];if(b[m.tr][m.tf])cap=true;pawn=p.t==='P';
    b[m.tr][m.tf]=m.promo?{c,t:m.promo}:p;b[m.fr][m.ff]=null;
    if(m.ep){b[m.fr][m.tf]=null;cap=true;}
    if(m.castle){const h=m.fr;if(m.castle==='K'){b[h][5]=b[h][7];b[h][7]=null;}else{b[h][3]=b[h][0];b[h][0]=null;}}
    touch.push([m.fr,m.ff],[m.tr,m.tf]);
  }
  for(const[r,f]of touch){
    if(r===0&&(f===4||f===7))n.cr.wK=0;if(r===0&&(f===4||f===0))n.cr.wQ=0;
    if(r===7&&(f===4||f===7))n.cr.bK=0;if(r===7&&(f===4||f===0))n.cr.bQ=0;
  }
  n.ep=(m.k==='m'&&m.dbl)?{r:(m.fr+m.tr)/2,f:m.ff}:null;
  n.hm=(cap||pawn)?0:s.hm+1;n.turn=opp(c);
  return n;
}
const legalMoves=s=>pseudo(s).filter(m=>!inCheck(apply(s,m),s.turn));

function san(s,m,n){
  let t;
  if(m.k==='e')t='T@'+sq(m.tr,m.tf);
  else if(m.k==='s')t='T'+sq(m.fr,m.ff)+'⇄'+s.b[m.tr][m.tf].t+sq(m.tr,m.tf);
  else if(m.castle)t=m.castle==='K'?'O-O':'O-O-O';
  else{const p=s.b[m.fr][m.ff];t=(p.t==='P'?'':p.t)+sq(m.fr,m.ff)+(m.cap?'x':'-')+sq(m.tr,m.tf)+(m.promo?'='+m.promo:'');}
  if(inCheck(n,n.turn))t+=legalMoves(n).length?'+':'#';
  return t;
}
function key(s){
  return s.b.map(r=>r.map(p=>p?(p.c==='w'?p.t:p.t.toLowerCase()):'.').join('')).join('/')+s.turn+s.cr.wK+s.cr.wQ+s.cr.bK+s.cr.bQ+(s.ep?s.ep.r+'-'+s.ep.f:'x')+s.res.w.L+s.res.w.R+s.res.b.L+s.res.b.R;
}
function insufficient(s){
  let minors=0;
  for(const row of s.b)for(const p of row){if(!p||p.t==='K'||p.t==='T')continue;if('PQR'.includes(p.t))return false;minors++;}
  return minors<=1;
}

// compact position encoding for puzzles
function enc(s){
  const b=s.b.map(r=>r.map(p=>p?(p.c==='w'?p.t:p.t.toLowerCase()):'.').join('')).join('');
  return [b,s.turn,''+s.cr.wK+s.cr.wQ+s.cr.bK+s.cr.bQ,s.ep?s.ep.r+','+s.ep.f:'-',''+s.res.w.L+s.res.w.R+s.res.b.L+s.res.b.R,s.hm].join('|');
}
function dec(str){
  const[b,turn,cr,ep,res,hm]=str.split('|');const B=[];
  for(let r=0;r<8;r++){B.push([]);for(let f=0;f<8;f++){const ch=b[r*8+f];B[r].push(ch==='.'?null:{c:ch===ch.toUpperCase()?'w':'b',t:ch.toUpperCase()});}}
  const e=ep==='-'?null:{r:+ep.split(',')[0],f:+ep.split(',')[1]};
  return{b:B,turn,cr:{wK:+cr[0],wQ:+cr[1],bK:+cr[2],bQ:+cr[3]},ep:e,hm:+hm,res:{w:{L:+res[0],R:+res[1]},b:{L:+res[2],R:+res[3]}}};
}

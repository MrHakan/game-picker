// The chart: every game is one sounding. Games you have played rise out of the sea (more hours, higher
// ground), games you have only tried are the green foreshore, and games you never launched are water,
// shallower the better their odds. A ship sails to the pick.
import {REGIONS} from './core.js';

const TAU=Math.PI*2,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t;
const SEAS=['horror','sweat','chill','brainoff','rest'];
const S=40; // average distance between two games, in world units

/* Rough geography, as fractions of the chart; the solver below settles the exact borders. */
const WIDE={story:[.15,.24],explore:[.33,.12],strategy:[.47,.44],horror:[.13,.74],souls:[.32,.88],sandbox:[.73,.14],chill:[.92,.2],sweat:[.9,.56],multi:[.72,.6],brainoff:[.86,.88],rest:[.58,.88]};
const TALL={story:[.2,.12],explore:[.56,.06],strategy:[.45,.45],horror:[.14,.7],souls:[.2,.92],sandbox:[.88,.12],chill:[.88,.34],sweat:[.88,.62],multi:[.6,.7],brainoff:[.84,.9],rest:[.52,.92]};

function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function noise(x,y){ // smooth value noise, two octaves
  const h=(i,j)=>{let n=Math.imul(i,374761393)+Math.imul(j,668265263);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
  const v=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),w=g*g*(3-2*g);return lerp(lerp(h(i,j),h(i+1,j),u),lerp(h(i,j+1),h(i+1,j+1),u),w)};
  return (v(x,y)+.5*v(x*2.1+9,y*2.1+4))/1.5;
}

/* ---------- Geography ---------- */
export function layout(games,regionOf,aspect){
  const N=games.length,area=N*S*S,W=Math.sqrt(area*aspect),H=area/W,rand=rng(980);
  // A jittered triangular lattice with exactly one place per game.
  const dy=S*.94,rows=Math.max(1,Math.round(H/dy)),pts=[];
  for(let r=0;r<rows;r++){const n=Math.floor(N*(r+1)/rows)-Math.floor(N*r/rows);for(let c=0;c<n;c++)pts.push([W*(c+.5+(r%2?.22:-.22))/n+(rand()-.5)*S*.42,H*(r+.5)/rows+(rand()-.5)*S*.4])}
  for(const p of pts){p[0]=clamp(p[0],S*.42,W-S*.42);p[1]=clamp(p[1],S*.42,H-S*.42)}
  const groups=new Map(REGIONS.map(r=>[r.id,[]]));for(const g of games)groups.get(regionOf(g)).push(g);
  const seat=aspect>1?WIDE:TALL,ids=REGIONS.map(r=>r.id).filter(id=>groups.get(id).length);
  const centre=ids.map(id=>[seat[id][0]*W,seat[id][1]*H]),need=ids.map(id=>groups.get(id).length);
  // Hand every region its share of places, nearest first, then trade places until nobody gains.
  const owner=new Int16Array(N).fill(-1),d2=(p,k)=>(p[0]-centre[k][0])**2+(p[1]-centre[k][1])**2;
  const queues=ids.map((_,k)=>pts.map((p,i)=>[d2(p,k),i]).sort((a,b)=>a[0]-b[0]).map(x=>x[1])),got=ids.map(()=>0),at=ids.map(()=>0);
  for(let n=0;n<N;n++){let k=-1;for(let j=0;j<ids.length;j++)if(got[j]<need[j]&&(k<0||got[j]/need[j]<got[k]/need[k]))k=j;while(owner[queues[k][at[k]]]>=0)at[k]++;owner[queues[k][at[k]]]=k;got[k]++}
  for(let pass=0;pass<14;pass++){
    let moved=0;
    for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){const a=owner[i],b=owner[j];if(a===b)continue;if(d2(pts[i],a)+d2(pts[j],b)>d2(pts[i],b)+d2(pts[j],a)+1){owner[i]=b;owner[j]=a;moved++}}
    if(pass<4)ids.forEach((_,k)=>{let x=0,y=0,n=0;for(let i=0;i<N;i++)if(owner[i]===k){x+=pts[i][0];y+=pts[i][1];n++}centre[k]=[lerp(centre[k][0],x/n,.6),lerp(centre[k][1],y/n,.6)]});
    if(!moved)break;
  }
  // Inside a region the most played games take the middle and the long shots end up furthest out.
  const places=new Map(),regions=[];
  ids.forEach((id,k)=>{
    const mine=pts.filter((_,i)=>owner[i]===k),R=Math.sqrt(mine.length/Math.PI)*S,[cx,cy]=centre[k];
    const far=mine.map(p=>[Math.hypot(p[0]-cx,p[1]-cy)/R+(noise(p[0]/(S*3.1)+k*7,p[1]/(S*3.1))-.5)*1.25,p]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
    const list=[...groups.get(id)].sort((a,b)=>b.hours-a.hours||b.score-a.score||a.appid-b.appid),sea=list.filter(g=>!g.hours).length;
    list.forEach((g,i)=>places.set(g.appid,{g,x:far[i][0],y:far[i][1],region:id,depth:g.hours?0:.55+2.45*((i-(list.length-sea)+.5)/sea)}));
    const xs=mine.map(p=>p[0]),ys=mine.map(p=>p[1]);
    regions.push({id,name:REGIONS.find(r=>r.id===id).name,x:cx,y:cy,R,n:mine.length,box:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],top:list.filter(g=>g.hours>=5).slice(0,3)});
  });
  return {W,H,places,regions};
}

/* ---------- Relief ---------- */
const LEVELS=[['shoal2',-2.05],['shoal1',-1.15],['dry',-.18],['land',1],['land2',1.95],['land3',2.75]];
const heightOf=(place,hours)=>hours>=2?1.35+Math.log2(hours/2)/3.4:hours>0?.18+.4*hours/2:-place.depth;
function relief(map,hoursOf){
  const step=S/4.5,nx=Math.ceil(map.W/step)+1,ny=Math.ceil(map.H/step)+1,sum=new Float32Array(nx*ny),wt=new Float32Array(nx*ny),reach=Math.ceil(2.1*S/step);
  for(const p of map.places.values()){
    const e=heightOf(p,hoursOf(p.g)),ci=Math.round(p.x/step),cj=Math.round(p.y/step),sharp=1/(2*(S*.46)**2);
    for(let j=Math.max(0,cj-reach);j<=Math.min(ny-1,cj+reach);j++)for(let i=Math.max(0,ci-reach);i<=Math.min(nx-1,ci+reach);i++){
      const d=(i*step-p.x)**2+(j*step-p.y)**2,w=Math.exp(-d*sharp)+1e-7/(1+d);sum[j*nx+i]+=w*e;wt[j*nx+i]+=w}
  }
  const f=new Float32Array(nx*ny);for(let i=0;i<f.length;i++)f[i]=(wt[i]?sum[i]/wt[i]:-3)+(noise((i%nx)*step/(S*.62)+50,((i/nx)|0)*step/(S*.62)+50)-.5)*.42; // the noise only frays the coastline
  return {f,nx,ny,step,shapes:LEVELS.map(([name,level])=>({name,path:contour(f,nx,ny,step,level)}))};
}
/* Marching squares with a sunken border, joined into closed loops and rounded off. */
function contour(f,nx,ny,step,level){
  const at=(i,j)=>i<0||j<0||i>=nx||j>=ny?-9:f[j*nx+i],next=new Map();
  const key=(i,j,h)=>(j+2)*2*(nx+4)*2+(i+2)*2+h; // h: 1 = crossing on a horizontal edge, 0 = vertical
  const pos=new Map();
  const cross=(i,j,h)=>{const k=key(i,j,h);if(!pos.has(k)){const a=at(i,j),b=h?at(i+1,j):at(i,j+1),t=clamp((level-a)/(b-a),.02,.98);pos.set(k,h?[clamp((i+t)*step,-step,nx*step),j*step]:[i*step,clamp((j+t)*step,-step,ny*step)])}return k};
  for(let j=-1;j<ny;j++)for(let i=-1;i<nx;i++){
    const a=at(i,j)>=level,b=at(i+1,j)>=level,c=at(i+1,j+1)>=level,d=at(i,j+1)>=level,n=a*8+b*4+c*2+d*1;if(!n||n===15)continue;
    const T=()=>cross(i,j,1),B=()=>cross(i,j+1,1),L=()=>cross(i,j,0),R=()=>cross(i+1,j,0),seg=(p,q)=>next.set(p,q);
    // Direction keeps the high ground on the right, so loops always close.
    if(n===1)seg(L(),B());else if(n===2)seg(B(),R());else if(n===3)seg(L(),R());else if(n===4)seg(R(),T());else if(n===5){seg(L(),T());seg(R(),B())}else if(n===6)seg(B(),T());else if(n===7)seg(L(),T());
    else if(n===8)seg(T(),L());else if(n===9)seg(T(),B());else if(n===10){seg(T(),R());seg(B(),L())}else if(n===11)seg(T(),R());else if(n===12)seg(R(),L());else if(n===13)seg(R(),B());else if(n===14)seg(B(),L());
  }
  const path=new Path2D();
  while(next.size){
    const start=next.keys().next().value,loop=[];let k=start;while(next.has(k)){loop.push(pos.get(k));const n=next.get(k);next.delete(k);k=n}
    if(loop.length<4)continue;
    const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],m0=mid(loop[loop.length-1],loop[0]);path.moveTo(...m0);
    for(let i=0;i<loop.length;i++){const q=mid(loop[i],loop[(i+1)%loop.length]);path.quadraticCurveTo(loop[i][0],loop[i][1],q[0],q[1])}path.closePath();
  }
  return path;
}

/* ---------- A course that keeps to the water where it can ---------- */
function course(rel,from,to){
  const {f,nx,ny,step}=rel,cell=(x,y)=>clamp(Math.round(y/step),0,ny-1)*nx+clamp(Math.round(x/step),0,nx-1),a=cell(...from),b=cell(...to);
  const cost=i=>f[i]<-.6?1:f[i]<-.18?1.6:f[i]<1?7:30,g=new Float32Array(nx*ny).fill(Infinity),prev=new Int32Array(nx*ny).fill(-1),heap=[];
  const push=(p,i)=>{heap.push([p,i]);let c=heap.length-1;while(c){const q=(c-1)>>1;if(heap[q][0]<=heap[c][0])break;[heap[q],heap[c]]=[heap[c],heap[q]];c=q}};
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let c=0;for(;;){let l=2*c+1;if(l>=heap.length)break;if(l+1<heap.length&&heap[l+1][0]<heap[l][0])l++;if(heap[c][0]<=heap[l][0])break;[heap[l],heap[c]]=[heap[c],heap[l]];c=l}}return top[1]};
  const bx=b%nx,by=(b/nx)|0,h=i=>Math.hypot(i%nx-bx,((i/nx)|0)-by);g[a]=0;push(h(a),a);
  while(heap.length){const i=pop();if(i===b)break;const x=i%nx,y=(i/nx)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const u=x+dx,v=y+dy;if(u<0||v<0||u>=nx||v>=ny)continue;const j=v*nx+u,c=g[i]+cost(j)*(dx&&dy?1.414:1);if(c<g[j]-1e-4){g[j]=c;prev[j]=i;push(c+h(j),j)}}}
  const out=[];for(let i=b;i>=0;i=prev[i]){out.push([(i%nx)*step,((i/nx)|0)*step]);if(i===a)break}
  out.reverse();const spend=(p,q)=>{const n=Math.max(1,Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/step));let c=0;for(let t=0;t<=n;t++)c+=cost(cell(lerp(p[0],q[0],t/n),lerp(p[1],q[1],t/n)));return c*n/(n+1)};
  const run=[0];for(let i=1;i<out.length;i++)run.push(run[i-1]+spend(out[i-1],out[i]));
  let pts=[from];for(let i=0;i<out.length-1;){let j=Math.min(out.length-1,i+40);while(j>i+1&&spend(out[i],out[j])>(run[j]-run[i])*1.01)j=Math.max(i+1,j-3);pts.push(out[j]);i=j}pts[pts.length-1]=to;
  for(let r=0;r<3;r++){const q=[pts[0]];for(let i=0;i<pts.length-1;i++){const [p,n]=[pts[i],pts[i+1]];q.push([lerp(p[0],n[0],.25),lerp(p[1],n[1],.25)],[lerp(p[0],n[0],.75),lerp(p[1],n[1],.75)])}q.push(pts[pts.length-1]);pts=q}
  return pts;
}

export class Chart{
  constructor(canvas,{games,regionOf,hoursOf,marks,onTap,onHover,reduced}){
    Object.assign(this,{canvas,ctx:canvas.getContext('2d'),games,regionOf,hoursOf,marks,onTap,onHover,reduced});
    this.inRange=new Set();this.fade=new Map();this.shortlist=[];this.track=[];this.target=null;this.focus=null;this.cam={x:0,y:0,k:1};this.busy=false;this.colors={};
    new ResizeObserver(()=>this.resize()).observe(canvas);this.gestures();
  }
  resize(){
    const r=this.canvas.getBoundingClientRect();if(r.width<40||r.height<40)return;
    const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(r.width),h=Math.round(r.height);if(w===this.w&&h===this.h&&dpr===this.dpr&&this.map)return;
    this.w=w;this.h=h;this.dpr=dpr;this.canvas.width=w*dpr;this.canvas.height=h*dpr;this.frame=w<560?10:16;
    const aspect=clamp((w-2*this.frame)/(h-2*this.frame),.55,2.4);
    if(!this.map||Math.abs(Math.log(aspect/this.aspect))>.16){this.aspect=aspect;this.map=layout(this.games,this.regionOf,aspect);this.rebuild()}
    if(!this.busy){if(this.focus)this.look(this.focus,this.cam.k);else this.cam=this.home()}
    this.draw();this.onReady?.();this.onReady=null;
  }
  rebuild(){
    if(!this.map)return;this.rel=relief(this.map,this.hoursOf);this._plate=null;
    // Seas and bays are lettered on water, so look for the wettest stretch of each one.
    const {f,nx,ny,step}=this.rel;for(const r of this.map.regions){r.sea=SEAS.includes(r.id);r.lx=r.x;r.ly=r.y;if(!r.sea)continue;let best=Infinity;const half=S*2.6;
      for(const p of this.map.places.values()){if(p.region!==r.id||p.x<half||p.x>this.map.W-half)continue;let land=0;for(let d=-half;d<=half;d+=step)land+=f[clamp(Math.round(p.y/step),0,ny-1)*nx+clamp(Math.round((p.x+d)/step),0,nx-1)]>-.2?1:0;const v=land*2.2+Math.hypot(p.x-r.x,p.y-r.y)/S;if(v<best){best=v;r.lx=p.x;r.ly=p.y}}}
    this.ship=null;this.syncShip();this.draw()}
  place(g){return this.map?.places.get(g.appid)}
  syncShip(){const last=this.track.map(g=>this.place(g)).filter(Boolean)[0],r=this.map&&this.map.regions.find(r=>r.id==='rest')||this.map?.regions[0];if(this.map&&!this.ship)this.ship=last?{x:last.x,y:last.y,a:-.5}:{x:r.x,y:clamp(r.y+r.R*.8,S,this.map.H-S),a:-.7}}

  /* ---------- What to show ---------- */
  setTheme(colors){this.colors=colors;this._plate=null;this.draw()}
  setTrack(games){this.track=games;if(!this.busy){this.ship=null;this.syncShip()}this.draw()}
  setRange(games){const next=new Set(games.map(g=>g.appid));this.inRange=next;if(this.reduced()||!this.map){this.fade.clear();this.draw();return}this.animateFade()}
  setShortlist(list){this.shortlist=list;this.draw()}
  animateFade(){
    if(this.fading)return;this.fading=true;
    const stepOnce=()=>{let moving=false;for(const g of this.games){const want=this.inRange.has(g.appid)?1:0,now=this.fade.get(g.appid)??1,v=Math.abs(want-now)<.04?want:lerp(now,want,.24);if(v!==want)moving=true;this.fade.set(g.appid,v)}if(!this.busy)this.draw(undefined,moving);if(moving)requestAnimationFrame(stepOnce);else this.fading=false};
    requestAnimationFrame(stepOnce);
  }
  alphaOf(id){return this.fade.has(id)?this.fade.get(id):this.inRange.has(id)?1:0}

  /* ---------- Camera ---------- */
  home(){const f=this.frame+2,k=Math.min((this.w-2*f)/this.map.W,(this.h-2*f)/this.map.H);return {k,x:this.map.W/2,y:this.map.H/2}}
  isHome(){return !this.map||this.cam.k<this.home().k*1.03}
  bound(c){const h=this.home();c.k=clamp(c.k,h.k,Math.max(h.k*1.5,3.4));const mx=this.w/2/c.k,my=this.h/2/c.k,pad=this.frame/c.k+4;c.x=mx*2>this.map.W+2*pad?this.map.W/2:clamp(c.x,mx-pad,this.map.W-mx+pad);c.y=my*2>this.map.H+2*pad?this.map.H/2:clamp(c.y,my-pad,this.map.H-my+pad);return c}
  look(g,k){const p=this.place(g);if(p)this.cam=this.bound({x:p.x,y:p.y,k})}
  closeK(){return Math.max(this.home().k*1.25,(this.w<560?56:84)/S)}
  fly(to,ms=650){
    to=this.bound({...to});cancelAnimationFrame(this.flight);if(this.reduced()){this.cam=to;this.draw();this.onMove?.();return}
    const from={...this.cam},t0=performance.now(),step=now=>{const t=clamp((now-t0)/ms,0,1),e=t<.5?4*t*t*t:1-(-2*t+2)**3/2;this.cam={k:from.k*(to.k/from.k)**e,x:lerp(from.x,to.x,e),y:lerp(from.y,to.y,e)};this.draw(undefined,t<1);if(t<1)this.flight=requestAnimationFrame(step);else this.onMove?.()};
    this.flight=requestAnimationFrame(step);
  }
  goHome(){this.focus=null;this.fly(this.home())}
  showGame(g){this.focus=g;const p=this.place(g);if(p)this.fly({x:p.x,y:p.y,k:this.closeK()})}
  zoomBy(f){this.fly({...this.cam,k:this.cam.k*f},220)}
  toScreen(p){return [(p.x-this.cam.x)*this.cam.k+this.w/2,(p.y-this.cam.y)*this.cam.k+this.h/2]}
  toWorld(x,y){return {x:(x-this.w/2)/this.cam.k+this.cam.x,y:(y-this.h/2)/this.cam.k+this.cam.y}}

  /* ---------- Voyage ---------- */
  async voyage(stops,winner,{onPass,signal}={}){
    if(!this.map)return;cancelAnimationFrame(this.flight);this.busy=true;this.focus=winner;this.target=null;this.syncShip();
    const end=this.place(winner);
    if(this.reduced()){this.ship={x:end.x,y:end.y,a:-.5};this.look(winner,this.closeK());this.target=winner;this.busy=false;this.draw();return}
    // Visit the runners-up in a sensible order: always the nearest next, the winner last.
    const left=stops.map(g=>this.place(g)),legs=[];let at=this.ship;
    while(left.length){left.sort((a,b)=>Math.hypot(a.x-at.x,a.y-at.y)-Math.hypot(b.x-at.x,b.y-at.y));at=left.shift();legs.push(at)}legs.push(end);
    let line=[],from=[this.ship.x,this.ship.y];const marks=[];
    for(const p of legs){const c=course(this.rel,from,[p.x,p.y]);line=line.concat(line.length?c.slice(1):c);from=[p.x,p.y];marks.push({p,i:line.length-1})}
    const along=[0];for(let i=1;i<line.length;i++)along.push(along[i-1]+Math.hypot(line[i][0]-line[i-1][0],line[i][1]-line[i-1][1]));
    const total=along[along.length-1]||1;marks.forEach(m=>m.d=along[m.i]);
    // Slow down near every candidate. That hesitation is the whole drama of it.
    const near=d=>{let v=1;for(const m of marks.slice(0,-1))v=Math.min(v,1-.8*Math.exp(-(((d-m.d)/(S*1.5))**2)));return Math.min(v,Math.max(.05,Math.min(1,(total-d)/(S*5)+.03)),.25+d/(S*3))};
    const M=400,clock=[0];for(let i=1;i<=M;i++)clock.push(clock[i-1]+1/near(total*(i-.5)/M));
    const ms=clamp(3200+legs.length*420,3400,5400),k0=this.cam.k,k1=Math.max(this.home().k*1.1,(this.w<560?40:58)/S),k2=this.closeK();
    this.course={line,along,d:0};let passed=0,i=0,seg=1;const t0=performance.now();
    await new Promise(done=>{
      const step=now=>{
        const t=signal?.aborted?1:clamp((now-t0)/ms,0,1),c=t*clock[M];while(i<M&&clock[i+1]<c)i++;
        const d=t>=1?total:total*(i+clamp((c-clock[i])/((clock[i+1]-clock[i])||1),0,1))/M;while(seg<line.length-1&&along[seg]<d)seg++;
        const u=clamp((d-along[seg-1])/((along[seg]-along[seg-1])||1),0,1),x=lerp(line[seg-1][0],line[seg][0],u),y=lerp(line[seg-1][1],line[seg][1],u),ahead=line[Math.min(line.length-1,seg+5)],back=line[Math.max(0,seg-3)];
        let da=Math.atan2(ahead[1]-back[1],ahead[0]-back[0])-this.ship.a;da=Math.atan2(Math.sin(da),Math.cos(da));
        this.ship={x,y,a:this.ship.a+da*.14};this.course.d=d;
        while(passed<marks.length-1&&d>marks[passed].d-S*1.1){onPass?.(marks[passed].p.g,passed);passed++}
        this.passing=null;for(const m of marks.slice(0,-1))if(Math.abs(d-m.d)<S*2.2)this.passing=m.p.g;
        const zoomIn=clamp(t/.22,0,1),close=clamp((t-.7)/.3,0,1),k=lerp(k0*(k1/k0)**(zoomIn*zoomIn*(3-2*zoomIn)),k2,close*close*(3-2*close)),pull=clamp(t/.18,0,1);
        this.cam=this.bound({k,x:lerp(this.cam.x,x,.06+.22*pull),y:lerp(this.cam.y,y,.06+.22*pull)});this.draw(now);
        if(t<1)requestAnimationFrame(step);else done();
      };requestAnimationFrame(step);
    });
    this.passing=null;this.target=winner;this.busy=false;this.landed=performance.now();
    const p=this.bound({x:end.x,y:end.y,k:k2}),from2={...this.cam};
    const settle=now=>{const t=clamp((now-this.landed)/700,0,1),e=1-(1-t)**3;if(this.focus!==winner||this.busy)return;this.cam={k:lerp(from2.k,p.k,e),x:lerp(from2.x,p.x,e),y:lerp(from2.y,p.y,e)};this.draw(now,t<1);if(t<1)this.flight=requestAnimationFrame(settle);else this.onMove?.()};
    this.flight=requestAnimationFrame(settle);
  }

  /* ---------- Pointer: drag to pan, pinch or wheel to zoom, tap a game to open it ---------- */
  gestures(){
    const c=this.canvas,pts=new Map();let start=null,pinch=null;
    const local=e=>{const r=c.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
    c.addEventListener('pointerdown',e=>{if(this.busy||!this.map)return;cancelAnimationFrame(this.flight);pts.set(e.pointerId,local(e));try{c.setPointerCapture(e.pointerId)}catch{}
      if(pts.size===1)start={x:local(e)[0],y:local(e)[1],cam:{...this.cam},moved:false};
      if(pts.size===2){const [a,b]=[...pts.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),k:this.cam.k,w:this.toWorld((a[0]+b[0])/2,(a[1]+b[1])/2)};if(start)start.moved=true}});
    c.addEventListener('pointermove',e=>{
      if(!this.map)return;const p=local(e);if(!pts.has(e.pointerId)){if(e.pointerType==='mouse'&&!this.busy)this.hover(p);return}pts.set(e.pointerId,p);
      if(pts.size>=2&&pinch){const [a,b]=[...pts.values()],k=pinch.k*Math.hypot(a[0]-b[0],a[1]-b[1])/pinch.d,mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,cam=this.bound({k,x:0,y:0});this.cam=this.bound({k:cam.k,x:pinch.w.x-(mx-this.w/2)/cam.k,y:pinch.w.y-(my-this.h/2)/cam.k});this.draw(undefined,true);return}
      if(start){const dx=p[0]-start.x,dy=p[1]-start.y;if(!start.moved&&Math.hypot(dx,dy)<7)return;start.moved=true;this.cam=this.bound({k:start.cam.k,x:start.cam.x-dx/start.cam.k,y:start.cam.y-dy/start.cam.k});this.draw(undefined,true)}
    });
    const up=e=>{if(!pts.has(e.pointerId))return;const p=pts.get(e.pointerId);pts.delete(e.pointerId);if(pts.size<2)pinch=null;
      if(!pts.size&&start){if(!start.moved&&e.type==='pointerup'){const g=this.hit(p[0],p[1],e.pointerType==='touch'?26:16);if(g)this.onTap(g)}else{this.draw();this.onMove?.()}start=null}else if(pts.size===1&&start){const q=[...pts.values()][0];start={x:q[0],y:q[1],cam:{...this.cam},moved:true}}};
    c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up);c.addEventListener('pointerleave',()=>{if(this.hovered){this.hovered=null;this.draw();this.onHover?.(null)}});
    c.addEventListener('wheel',e=>{if(this.busy||!this.map||(this.isHome()&&!e.ctrlKey))return;/* the whole chart is showing: the wheel scrolls the page, and a pinch or Ctrl zooms */const [x,y]=local(e),w=this.toWorld(x,y),k=this.bound({...this.cam,k:this.cam.k*Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016))}).k;e.preventDefault();cancelAnimationFrame(this.flight);this.cam=this.bound({k,x:w.x-(x-this.w/2)/k,y:w.y-(y-this.h/2)/k});this.draw(undefined,true);clearTimeout(this.rest);this.rest=setTimeout(()=>this.draw(),140);this.onMove?.()},{passive:false});
    c.addEventListener('dblclick',e=>{if(this.busy)return;const [x,y]=local(e),w=this.toWorld(x,y);this.fly({x:w.x,y:w.y,k:this.cam.k*1.9},320)});
  }
  hit(x,y,r){let best=null,d=r;for(const p of this.map.places.values()){const [sx,sy]=this.toScreen(p),q=Math.hypot(sx-x,sy-y)-(this.inRange.has(p.g.appid)?3:0);if(q<d){d=q;best=p.g}}return best}
  hover([x,y]){const g=this.hit(x,y,18);if(g===this.hovered)return;this.hovered=g;this.canvas.style.cursor=g?'pointer':'grab';this.draw();this.onHover?.(g,g&&this.toScreen(this.place(g)))}

  /* ---------- Drawing ---------- */
  drawRelief(ctx,k){
    const C=this.colors;ctx.lineJoin='round';for(const {name,path} of this.rel.shapes){ctx.fillStyle=C[name];ctx.fill(path,'evenodd')}
    for(const {name,path} of this.rel.shapes){const coast=name==='land',edge=name==='dry';ctx.strokeStyle=coast?C.ink:edge?C.ink2:name[0]==='s'?C.contour:C.ridge;ctx.lineWidth=(coast?1.15:edge?.8:.6)/k;ctx.setLineDash(edge?[2.2/k,2.2/k]:[]);ctx.stroke(path)}ctx.setLineDash([]);
  }
  /* The relief is by far the slowest part, so anything that moves is drawn from a prepared picture of it. */
  plate(){
    if(this._plate)return this._plate;const {W,H}=this.map,q=Math.min(Math.sqrt(6e6/(W*H)),this.closeK()*this.dpr),c=document.createElement('canvas');c.width=Math.ceil(W*q);c.height=Math.ceil(H*q);
    const x=c.getContext('2d');x.fillStyle=this.colors.deep;x.fillRect(0,0,c.width,c.height);x.scale(q,q);this.drawRelief(x,q/this.dpr);return this._plate=c;
  }
  draw(now=performance.now(),moving=this.busy){
    // A finger scrolls the page past the whole chart, and pans once zoomed in.
    const touch=this.isHome()?'pan-y':'none';if(this.touch!==touch){this.touch=touch;this.canvas.style.touchAction=touch}
    if(!this.map||!this.rel||!this.colors.ink)return;
    const {ctx,cam,w,h,dpr,colors:C,map}=this,k=cam.k,ox=w/2-cam.x*k,oy=h/2-cam.y*k,px=S*k;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=C.margin;ctx.fillRect(0,0,w,h);
    // Relief
    ctx.save();ctx.beginPath();ctx.rect(ox,oy,map.W*k,map.H*k);ctx.clip();ctx.fillStyle=C.deep;ctx.fillRect(0,0,w,h);
    if(moving){const b=this.plate();ctx.drawImage(b,ox,oy,map.W*k,map.H*k)}
    else{ctx.setTransform(dpr*k,0,0,dpr*k,ox*dpr,oy*dpr);this.drawRelief(ctx,k);ctx.setTransform(dpr,0,0,dpr,0,0)}
    const taken=[],clash=b=>taken.some(t=>b[0]<t[2]&&b[2]>t[0]&&b[1]<t[3]&&b[3]>t[1]),on=(x,y,m=30)=>x>-m&&y>-m&&x<w+m&&y<h+m;
    ctx.textBaseline='middle';ctx.textAlign='center';
    const label=(text,x,y,{font,color=C.ink,halo=C.halo,align='center',lead=0,always=false,spacing='0px',alpha=1})=>{
      ctx.font=font;ctx.letterSpacing=spacing;const tw=ctx.measureText(text).width,size=+font.match(/([\d.]+)px/)[1],x0=align==='center'?x-tw/2:align==='right'?x-tw:x,box=[x0-3,y-size*.62,x0+tw+3,y+size*.62+lead];
      if(!always&&(clash(box)||box[0]<ox+4||box[2]>ox+map.W*k-4)){ctx.letterSpacing='0px';return false}
      taken.push(box);ctx.globalAlpha=alpha;ctx.textAlign='left';ctx.strokeStyle=halo;ctx.lineWidth=Math.max(2.5,size*.24);ctx.lineJoin='round';ctx.strokeText(text,x0,y);ctx.fillStyle=color;ctx.fillText(text,x0,y);ctx.globalAlpha=1;ctx.letterSpacing='0px';return true;
    };
    // The important names go down first; soundings then give way to them.
    const big=w>=760,flair='"Commissioner Flair",sans-serif',body='Commissioner,sans-serif';
    for(const g of [this.target,this.passing,this.hovered])if(g)this.reserve(g,taken);
    const ring=clamp(px*.3,5,17);for(const g of this.shortlist){const [x,y]=this.toScreen(this.place(g));if(on(x,y))taken.push([x-ring,y-ring,x+ring,y+ring])}
    const marks=new Map();for(const p of map.places.values()){const m=this.marks(p.g);if(!m)continue;marks.set(p.g.appid,m);const [x,y]=this.toScreen(p);if(on(x,y))taken.push([x-7,y-8,x+7,y+8])}
    if(this.ship&&(this.busy||!this.target)){const [x,y]=this.toScreen(this.ship);taken.push([x-15,y-12,x+15,y+12])}
    const size=clamp(px*(big?.5:.72),big?11:9.5,big?22:17);
    for(const r of map.regions){
      const [x,y]=this.toScreen({x:r.lx,y:r.ly}),water=r.sea;if(!on(x,y,200))continue;
      const words=r.name.toUpperCase(),gap=clamp(size*.22,1.5,5)+'px',font=`${water?'oblique 12deg ':''}700 ${size.toFixed(1)}px ${flair}`,o={font,spacing:gap,color:water?C.sea:C.ink};
      ctx.font=font;ctx.letterSpacing=gap;const half=ctx.measureText(words).width/2+9;ctx.letterSpacing='0px';const lx=clamp(x,ox+half,ox+map.W*k-half);
      if(![0,-1.2,1.2,-2.4,2.4,-3.6,3.6].some(dy=>label(words,lx,y+dy*size,o)))label(words,lx,y,{...o,always:true});
    }
    if(!this.busy){ // summits: the most played games of each region
      const fs=big?12:10.5;for(let n=0;n<(px>30?3:big?2:1);n++)for(const r of map.regions){const g=r.top[n];if(!g)continue;const p=this.place(g),[x,y]=this.toScreen(p);if(!on(x,y))continue;
        const name=short(g.name,big?26:18),marked=marks.has(g.appid),gap=marked?14:7;if(label(name,x+gap,y,{font:`600 ${fs}px ${body}`,align:'left'})||label(name,x-gap,y,{font:`600 ${fs}px ${body}`,align:'right'})){if(marked)continue;ctx.fillStyle=C.ink;ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x+4,y+3);ctx.lineTo(x-4,y+3);ctx.fill();taken.push([x-6,y-7,x+6,y+6]);p.named=now}}
    }
    // Soundings. Water: rating, slanted. Foreshore: underlined, as charts do for ground that dries. Land: hours, upright.
    const fs=clamp(px*.3,6.5,15),digits=px>=15,names=px>=64&&!this.busy,short_=new Set(this.shortlist.map(g=>g.appid));
    for(const p of map.places.values()){
      const [x,y]=this.toScreen(p);if(!on(x,y,20))continue;const id=p.g.appid,a=this.alphaOf(id),hrs=this.hoursOf(p.g),listed=short_.has(id),mark=marks.get(id);
      if(listed){ctx.strokeStyle=C.magenta;ctx.lineWidth=big?1.6:1.4;ctx.beginPath();ctx.arc(x,y,ring,0,TAU);ctx.stroke()}
      if(mark&&this.symbol(mark,x,y,clamp(px*.24,5,11))&&!names)continue;
      if(p.named===now)continue;
      const box=[x-fs*.62,y-fs*.5,x+fs*.62,y+fs*.5];
      if(!digits){if(!listed&&clash([x-2,y-2,x+2,y+2]))continue;ctx.globalAlpha=.2+.8*a;ctx.fillStyle=listed?C.magenta:C.ink;const q=lerp(.7,1.35,a);ctx.beginPath();ctx.arc(x,y,q,0,TAU);ctx.fill();ctx.globalAlpha=1;continue}
      if(!listed&&clash(box))continue;
      const water=hrs===0,shore=hrs>0&&hrs<2,t=water||shore?(p.g.rating==null?'–':String(Math.round(p.g.rating))):String(Math.round(hrs));
      ctx.font=`${water||shore?'oblique 12deg ':''}${a>.5?600:400} ${fs.toFixed(1)}px ${body}`;ctx.textAlign='center';ctx.globalAlpha=lerp(.3,1,a);ctx.fillStyle=listed?C.magenta:C.ink;ctx.fillText(t,x,y);
      if(shore&&px>22){ctx.fillRect(x-fs*.5,y+fs*.52,fs,.8)}ctx.globalAlpha=1;
      if(names&&!mark){const ly=y+fs*1.15,nm=short(p.g.name,20);label(nm,x,ly,{font:`${water?'oblique 12deg ':''}500 ${clamp(px*.135,9.5,12.5)}px ${body}`,alpha:lerp(.45,1,a),color:listed?C.magenta:C.ink})}
      else if(names)label(short(p.g.name,20),x,y+fs*1.5,{font:`600 ${clamp(px*.135,9.5,12.5)}px ${body}`});
    }
    this.drawTrack(C,k);ctx.restore();
    this.neatline(ox,oy,map.W*k,map.H*k,C);
    if(this.course)this.drawCourse(C);
    if(this.passing)this.flag(this.passing,C,false);
    if(this.target&&!this.busy)this.landfall(now,C);
    if(this.hovered&&this.hovered!==this.target)this.flag(this.hovered,C,true);
    if(this.ship&&(this.busy||!this.target))this.drawShip(C);
  }
  reserve(g,taken){const p=this.place(g);if(!p)return;const [x,y]=this.toScreen(p);taken.push([x-90,y-42,x+90,y+16])}
  neatline(x,y,W,H,C){ // the graduated border of a chart
    const {ctx,frame:f}=this,b=Math.max(4,f*.45);ctx.strokeStyle=C.ink;ctx.fillStyle=C.ink;ctx.lineWidth=1;
    ctx.strokeRect(x-.5,y-.5,W+1,H+1);ctx.strokeRect(x-b-.5,y-b-.5,W+2*b+1,H+2*b+1);
    const nx=2*Math.round(W/(S*this.cam.k*2.4))+1,ny=2*Math.round(H/(S*this.cam.k*2.4))+1;
    for(let i=0;i<nx;i+=2){ctx.fillRect(x+W*i/nx,y-b,W/nx,b);ctx.fillRect(x+W*i/nx,y+H,W/nx,b)}
    for(let i=0;i<ny;i+=2){ctx.fillRect(x-b,y+H*i/ny,b,H/ny);ctx.fillRect(x+W,y+H*i/ny,b,H/ny)}
  }
  drawTrack(C,k){ // the last few picks, joined by the straight legs of a plotted course
    const p=this.track.slice(0,6).map(g=>this.place(g)).filter(Boolean).map(q=>this.toScreen(q)),{ctx}=this;if(this.busy||p.length<2)return;
    ctx.save();ctx.strokeStyle=C.magenta;ctx.lineWidth=1.1;ctx.setLineDash([7,4]);
    for(let i=0;i<p.length-1;i++){ctx.globalAlpha=.7-.11*i;ctx.beginPath();ctx.moveTo(...p[i]);ctx.lineTo(...p[i+1]);ctx.stroke()}
    ctx.setLineDash([]);for(let i=1;i<p.length;i++){ctx.globalAlpha=.8-.11*i;ctx.beginPath();ctx.arc(p[i][0],p[i][1],4,0,TAU);ctx.stroke();ctx.fillStyle=C.magenta;ctx.beginPath();ctx.arc(p[i][0],p[i][1],1.2,0,TAU);ctx.fill()}
    ctx.restore();
  }
  drawCourse(C){
    const {ctx,course:{line,along,d}}=this;ctx.save();ctx.beginPath();let on=false;
    for(let i=0;i<line.length;i++){if(along[i]>d&&this.busy)break;const [x,y]=this.toScreen({x:line[i][0],y:line[i][1]});on?ctx.lineTo(x,y):ctx.moveTo(x,y);on=true}
    if(this.busy)ctx.lineTo(...this.toScreen(this.ship));ctx.strokeStyle=C.halo;ctx.lineWidth=4.5;ctx.globalAlpha=.55;ctx.stroke();ctx.globalAlpha=1;ctx.strokeStyle=C.magenta;ctx.lineWidth=2;ctx.stroke();ctx.restore();
  }
  drawShip(C){
    const {ctx,ship}=this,[x,y]=this.toScreen(ship),s=this.busy?13:this.w<560?8.5:10;ctx.save();ctx.translate(x,y);ctx.rotate(ship.a);
    const hull=()=>{ctx.beginPath();ctx.moveTo(s*1.35,0);ctx.quadraticCurveTo(s*.75,-s*.46,s*.2,-s*.48);ctx.lineTo(-s*1.05,-s*.4);ctx.lineTo(-s*1.05,s*.4);ctx.lineTo(s*.2,s*.48);ctx.quadraticCurveTo(s*.75,s*.46,s*1.35,0);ctx.closePath()};
    hull();ctx.strokeStyle=C.halo;ctx.lineWidth=5;ctx.lineJoin='round';ctx.stroke();ctx.fillStyle=C.magenta;ctx.fill();ctx.fillStyle=C.halo;ctx.fillRect(-s*.78,-s*.22,s*.42,s*.44);ctx.fillRect(-s*.16,-s*.17,s*.24,s*.34);ctx.restore();
  }
  flag(g,C,quiet){ // a name on a small plate above a game
    const {ctx}=this,p=this.place(g),[x,y]=this.toScreen(p),fs=quiet?13:this.w<560?15:17;ctx.font=`700 ${fs}px "Commissioner Flair",sans-serif`;ctx.textAlign='left';ctx.textBaseline='middle';
    const t=short(g.name,34),tw=ctx.measureText(t).width,bw=tw+16,bh=fs+11,bx=clamp(x-bw/2,6,this.w-bw-6),by=y-bh-14<4?y+16:y-bh-14;
    ctx.fillStyle=quiet?C.sheet:C.magenta;ctx.strokeStyle=quiet?C.ink:C.magenta;ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(bx,by,bw,bh,4);ctx.fill();ctx.stroke();ctx.fillStyle=quiet?C.ink:C.onMagenta;ctx.fillText(t,bx+8,by+bh/2+.5);
  }
  landfall(now,C){
    const {ctx}=this,p=this.place(this.target),[x,y]=this.toScreen(p),t=clamp((now-(this.landed||0))/700,0,1),e=1-(1-t)**3;ctx.save();ctx.strokeStyle=C.magenta;
    if(t<1){ctx.globalAlpha=1-t;ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,16+60*e,0,TAU);ctx.stroke();ctx.globalAlpha=1}
    ctx.strokeStyle=C.halo;ctx.lineWidth=6;ctx.beginPath();ctx.arc(x,y,17,0,TAU);ctx.stroke();ctx.strokeStyle=C.magenta;ctx.lineWidth=2.4;ctx.beginPath();ctx.arc(x,y,17,0,TAU);ctx.stroke();
    ctx.fillStyle=C.magenta;ctx.beginPath();ctx.arc(x,y,12.5,0,TAU);ctx.fill();anchor(ctx,x,y,7.2,C.onMagenta);ctx.restore();
    const fs=this.w<560?19:24;ctx.font=`800 ${fs}px "Commissioner Flair",sans-serif`;ctx.textAlign='left';ctx.textBaseline='middle';ctx.lineJoin='round';
    const lines=wrap(ctx,this.target.name,this.w*.62).slice(0,2),lh=fs*1.05,y0=y-28-lh*(lines.length-1);ctx.globalAlpha=e;
    lines.forEach((l,i)=>{const tw=ctx.measureText(l).width,lx=clamp(x-tw/2,14,this.w-tw-14),ly=(y0-8<14?y+34:y0-lh*.3)+i*lh;ctx.strokeStyle=C.halo;ctx.lineWidth=6;ctx.strokeText(l,lx,ly);ctx.fillStyle=C.magentaText;ctx.fillText(l,lx,ly)});ctx.globalAlpha=1;
  }
  symbol(kind,x,y,s){return symbol(this.ctx,kind,x,y,s,this.colors)}
}
function short(t,n){return t.length<=n?t:t.slice(0,n-1).replace(/[\s:,–-]+$/,'')+'…'}
function wrap(ctx,text,max){const out=[''];for(const w of text.split(' ')){const t=(out[out.length-1]+' '+w).trim();if(ctx.measureText(t).width>max&&out[out.length-1])out.push(w);else out[out.length-1]=t}return out}
function anchor(ctx,x,y,s,color){ctx.save();ctx.translate(x,y);ctx.strokeStyle=color;ctx.lineWidth=s*.27;ctx.lineCap='round';ctx.beginPath();ctx.arc(0,-s*.72,s*.24,0,TAU);ctx.moveTo(0,-s*.46);ctx.lineTo(0,s*.9);ctx.moveTo(-s*.42,-s*.12);ctx.lineTo(s*.42,-s*.12);ctx.moveTo(-s*.82,s*.22);ctx.quadraticCurveTo(-s*.66,s*.92,0,s*.92);ctx.quadraticCurveTo(s*.66,s*.92,s*.82,s*.22);ctx.stroke();ctx.restore()}
/* Chart symbols. fav: a light with its magenta flare. pin: a buoy. done: a beacon. wreck and jail as on real charts. */
export function symbol(ctx,kind,x,y,s,C){
  ctx.save();ctx.translate(x,y);ctx.lineWidth=1.3;ctx.strokeStyle=C.ink;ctx.fillStyle=C.ink;ctx.lineJoin='round';ctx.lineCap='round';
  if(kind==='fav'){ctx.fillStyle=C.magenta;ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(s*.7,s*.2,s*1.7,s*.7,s*1.6,s*1.4);ctx.bezierCurveTo(s*1.2,s*1.9,s*.3,s*1,0,0);ctx.fill();ctx.fillStyle=C.ink;ctx.beginPath();for(let i=0;i<10;i++){const r=i%2?s*.36:s*.86,a=i*TAU/10-Math.PI/2;ctx[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}ctx.closePath();ctx.strokeStyle=C.halo;ctx.lineWidth=2;ctx.stroke();ctx.fill()}
  else if(kind==='pin'){ctx.fillStyle=C.magenta;ctx.beginPath();ctx.moveTo(-s*.7,s*.45);ctx.lineTo(-s*.28,-s*.9);ctx.lineTo(s*.5,-s*.72);ctx.lineTo(s*.7,s*.45);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(-s*1.1,s*.45);ctx.lineTo(s*1.1,s*.45);ctx.stroke()}
  else if(kind==='done'){ctx.beginPath();ctx.moveTo(0,s);ctx.lineTo(0,-s*.9);ctx.stroke();ctx.fillStyle=C.magenta;ctx.beginPath();ctx.moveTo(0,-s*.95);ctx.lineTo(s*1.1,-s*.5);ctx.lineTo(0,-s*.05);ctx.closePath();ctx.fill();ctx.stroke()}
  else if(kind==='wreck'){ctx.beginPath();ctx.moveTo(-s,0);ctx.lineTo(s,0);for(const d of [-.55,0,.55]){const l=d?.42:.7;ctx.moveTo(d*s,-l*s);ctx.lineTo(d*s,l*s)}ctx.stroke()}
  else if(kind==='jail'){ctx.setLineDash([1.6,2.4]);ctx.beginPath();ctx.arc(0,0,s,0,TAU);ctx.stroke();ctx.setLineDash([]);ctx.beginPath();for(const d of [-.4,0,.4]){ctx.moveTo(d*s,-s*.55);ctx.lineTo(d*s,s*.55)}ctx.stroke()}
  else{ctx.restore();return false}
  ctx.restore();return true;
}

// Claw machine: real(ish) physics, real chance of dropping it.
import * as core from '../core.js';
import {$,coverPicture,drawCover,fitCanvas,clamp,lerp,calm} from '../ui.js';
import {motor,thud,pop,bad,good} from '../sfx.js';
const TAU=Math.PI*2,W=380,H=470,FLOOR=446,CHUTE=86,R=30,TOP=66;
export default {id:'claw',name:'Claw machine',line:'Line it up, drop it, hope it holds.',need:6,mount(el,ctx){
  el.innerHTML=`<div class="claw"><canvas aria-label="A claw machine full of games"></canvas></div><div class="claw-pad"><button class="btn round" type="button" data-m="-1" aria-label="Move left">←</button><button class="sail" type="button" id="drop">Drop the claw</button><button class="btn round" type="button" data-m="1" aria-label="Move right">→</button></div><p class="toy-note" aria-live="polite">Hold the arrows to move, or drag on the glass.</p>`;
  const x=fitCanvas($('canvas',el),W,H),games=core.draw(ctx.games,17),note=$('.toy-note',el);let dead=false,tries=0,move=0,state='idle',claw={x:210,y:TOP,open:1},grab=null,slip=null,last=performance.now(),hum=0;
  const balls=games.map((g,i)=>({g,x:CHUTE+44+(i%5)*56+Math.random()*8,y:FLOOR-R-Math.floor(i/5)*62-(i%2)*8,px:0,py:0,a:Math.random()*.6-.3,im:null}));balls.forEach(async b=>{b.px=b.x;b.py=b.y;b.im=await coverPicture(b.g)});
  const say=t=>{note.textContent=t};
  function physics(){
    for(const b of balls){if(b===grab)continue;const vx=(b.x-b.px)*.985,vy=(b.y-b.py)*.995;b.px=b.x;b.py=b.y;b.x+=vx;b.y+=vy+.16;b.a+=vx/R}
    for(let k=0;k<5;k++){
      for(let i=0;i<balls.length;i++)for(let j=i+1;j<balls.length;j++){const a=balls[i],b=balls[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.01,o=2*R-d;if(o<=0)continue;const nx=dx/d*o*.5,ny=dy/d*o*.5;if(a===grab){b.x+=nx*1.6;b.y+=ny*1.6}else if(b===grab){a.x-=nx*1.6;a.y-=ny*1.6}else{a.x-=nx;a.y-=ny;b.x+=nx;b.y+=ny}}
      for(const b of balls){if(b===grab)continue;const inChute=b.x<CHUTE;if(b.won)b.x=clamp(b.x,R+4,CHUTE-R+18);else if(!inChute||b.y>300)b.x=Math.max(b.x,CHUTE+R+3);b.x=clamp(b.x,R+6,W-R-6);if(b.y>FLOOR-R){if(b.won&&!b.done){b.done=true;thud()}b.y=FLOOR-R;b.px=lerp(b.px,b.x,.3)}}
    }
  }
  const under=()=>balls.filter(b=>Math.abs(b.x-claw.x)<R*1.05).sort((a,b)=>a.y-b.y)[0];
  function step(){
    if(state==='idle'){if(move){claw.x=clamp(claw.x+move*2.6,CHUTE+R+6,W-R-10);if(++hum%6===0)motor()}claw.open=lerp(claw.open,1,.2)}
    else if(state==='down'){claw.y+=4.2;if(++hum%5===0)motor();const b=under(),stop=b?b.y-R*.55:FLOOR-34;if(claw.y>=stop){claw.y=stop;state='close';hum=0;grab=b&&Math.abs(b.x-claw.x)<R*1.05?b:null}}
    else if(state==='close'){claw.open=lerp(claw.open,.18,.16);if(++hum>22){if(grab){const off=Math.abs(grab.x-claw.x)/R;slip=Math.random()<clamp(off*.75-.12,.05,.8)&&tries<4?110+Math.random()*120:null;grab.dx=grab.x-claw.x;grab.dy=grab.y-claw.y;pop()}state='up';hum=0}}
    else if(state==='up'){claw.y-=2.8;if(++hum%6===0)motor();if(grab){grab.dx*=.94;hold();if(slip&&claw.y<FLOOR-slip){release();bad();say(['So close. It slipped.','It let go. They always do.','Off centre. Try the middle of the cover.'][tries%3]);slip=null}}if(claw.y<=TOP){claw.y=TOP;if(grab)state='carry';else{if(!balls.some(b=>b.won)){if(state!=='idle'&&note.textContent.startsWith('Hold'))say('Nothing. Try again.')}ready()}}}
    else if(state==='carry'){claw.x-=2.6;if(++hum%6===0)motor();hold();if(claw.x<=CHUTE/2+4){claw.x=CHUTE/2+4;grab.won=true;const g=grab;release();state='won';good();setTimeout(()=>!dead&&ctx.win(g.g),calm()?100:900)}}
    if(state==='won')claw.open=lerp(claw.open,1,.2);
  }
  const hold=()=>{grab.px=grab.x;grab.py=grab.y;grab.x=claw.x+grab.dx;grab.y=claw.y+grab.dy;grab.a*=.97},release=()=>{grab.px=grab.x;grab.py=grab.y;grab=null},ready=()=>{state='idle';$('#drop',el).disabled=false};
  function draw(){
    x.clearRect(0,0,W,H);const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#123a5c');g.addColorStop(1,'#0c2338');x.fillStyle=g;x.fillRect(0,0,W,H);
    x.fillStyle='rgba(255,255,255,.05)';for(let i=0;i<9;i++)x.fillRect(i*46-10,0,18,H);
    x.fillStyle='#081826';x.fillRect(4,300,CHUTE-6,H);x.fillStyle='#f0b429';x.font='800 15px "Commissioner Flair",sans-serif';x.textAlign='center';x.fillText('PRIZE',CHUTE/2,330);x.fillText('↓',CHUTE/2,350);
    x.fillStyle='#f28cb8';x.fillRect(CHUTE-4,300,7,H);x.fillRect(0,FLOOR,W,H);
    for(const b of balls){x.save();x.translate(b.x,b.y);x.rotate(b.a);x.beginPath();x.arc(0,0,R,0,TAU);x.fillStyle='#2b59c3';x.fill();x.save();x.clip();if(b.im)drawCover(x,b.im,-R,-R*1.35,R*2,R*2.9);x.restore();x.lineWidth=2.5;x.strokeStyle='#ffffffd0';x.stroke();x.rotate(-b.a);x.beginPath();x.arc(-R*.3,-R*.35,R*.48,Math.PI*1.05,Math.PI*1.65);x.lineWidth=4;x.lineCap='round';x.strokeStyle='#ffffff90';x.stroke();x.restore()}
    x.strokeStyle='#c9d8e0';x.lineWidth=7;x.beginPath();x.moveTo(0,22);x.lineTo(W,22);x.stroke();x.lineWidth=3;x.beginPath();x.moveTo(claw.x,22);x.lineTo(claw.x,claw.y-20);x.stroke();
    x.fillStyle='#d9472b';x.beginPath();x.roundRect(claw.x-22,12,44,20,5);x.fill();x.fillStyle='#e8eff3';x.beginPath();x.roundRect(claw.x-13,claw.y-26,26,18,5);x.fill();
    x.strokeStyle='#e8eff3';x.lineWidth=6;x.lineJoin='round';for(const s of [-1,1]){const o=.35+claw.open*.65;x.beginPath();x.moveTo(claw.x+s*7,claw.y-12);x.lineTo(claw.x+s*(14+22*o),claw.y+6);x.lineTo(claw.x+s*(6+24*o),claw.y+32);x.stroke()}x.beginPath();x.moveTo(claw.x,claw.y-10);x.lineTo(claw.x,claw.y+18);x.stroke();
    x.fillStyle='rgba(255,255,255,.07)';x.beginPath();x.moveTo(W*.62,0);x.lineTo(W*.8,0);x.lineTo(W*.5,H);x.lineTo(W*.32,H);x.fill();
  }
  let acc=0;(function loop(now){if(dead)return;acc=Math.min(acc+now-last,60);last=now;while(acc>=8.33){physics();step();acc-=8.33}draw();requestAnimationFrame(loop)})(last);
  const drop=()=>{if(state!=='idle')return;tries++;move=0;hum=0;state='down';say(tries===1?'Down it goes.':`Try ${tries}.`);$('#drop',el).disabled=true};$('#drop',el).onclick=drop;
  for(const b of el.querySelectorAll('[data-m]')){b.onpointerdown=e=>{move=+b.dataset.m;b.setPointerCapture(e.pointerId)};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{move=0};b.onclick=e=>{if(e.detail===0&&state==='idle')claw.x=clamp(claw.x+b.dataset.m*16,CHUTE+R+6,W-R-10)}}
  const cv=$('canvas',el);let drag=false;const to=e=>{const r=cv.getBoundingClientRect();if(state==='idle')claw.x=clamp((e.clientX-r.left)/r.width*W,CHUTE+R+6,W-R-10)};cv.onpointerdown=e=>{drag=true;cv.setPointerCapture(e.pointerId);to(e)};cv.onpointermove=e=>drag&&to(e);cv.onpointerup=cv.onpointercancel=()=>{drag=false};
  const up=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')move=0};addEventListener('keyup',up);ctx.key=k=>{if(k==='ArrowLeft')move=-1;else if(k==='ArrowRight')move=1;else if(k===' ')drop();else return;return true};
  return()=>{dead=true;removeEventListener('keyup',up)};
}};

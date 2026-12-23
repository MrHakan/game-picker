// The drop: balls through pegs. The first cover to catch two of them wins.
import * as core from '../core.js';
import {$,esc,coverPicture,drawCover,fitCanvas,clamp,calm} from '../ui.js';
import {tick,thud,good,pop} from '../sfx.js';
const TAU=Math.PI*2,W=420,H=560,N=7,BIN=W/N,TOPB=448,BR=8.5,PR=4.6;
export default {id:'drop',name:'The drop',line:'Tap above the pegs. First cover to catch two balls wins.',need:7,mount(el,ctx){
  el.innerHTML=`<div class="drop"><canvas aria-label="A peg board with seven games at the bottom"></canvas></div><div class="toy-actions"><button class="sail" type="button" id="drop">Drop a ball</button></div><p class="toy-note" aria-live="polite">Tap where you want it to fall.</p>`;
  const cv=$('canvas',el),x=fitCanvas(cv,W,H),games=core.draw(ctx.games,N),count=Array(N).fill(0),pegs=[],balls=[],pics=[],flash=new Map(),note=$('.toy-note',el);let dead=false,over=false,aim=W/2,last=performance.now(),acc=0;
  for(let r=0;r<9;r++)for(let c=0;c<=N+(r%2?0:-1);c++){const px=c*BIN+(r%2?0:BIN/2);pegs.push([px,92+r*38])}
  games.forEach(async(g,i)=>{pics[i]=await coverPicture(g)});
  const drop=at=>{if(over||balls.filter(b=>!b.done).length>2)return;aim=clamp(at??aim,20,W-20);balls.push({x:aim+(Math.random()-.5)*5,y:34,vx:(Math.random()-.5)*20,vy:0,t:0});pop(.8)};
  function step(dt){
    for(const b of balls){if(b.done)continue;b.t+=dt;b.vy+=900*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;
      if(b.x<BR){b.x=BR;b.vx=Math.abs(b.vx)*.6}if(b.x>W-BR){b.x=W-BR;b.vx=-Math.abs(b.vx)*.6}
      for(let i=0;i<pegs.length;i++){const p=pegs[i],dx=b.x-p[0],dy=b.y-p[1],d=Math.hypot(dx,dy);if(d<BR+PR&&d>0){const nx=dx/d,ny=dy/d,v=b.vx*nx+b.vy*ny;b.x=p[0]+nx*(BR+PR);b.y=p[1]+ny*(BR+PR);if(v<0){b.vx-=1.5*v*nx;b.vy-=1.5*v*ny;b.vx+=(Math.random()-.5)*50;if(v<-40)tick(.8+(1-p[1]/H)*.8);flash.set(i,1)}}}
      if(b.y>TOPB-18)for(let i=1;i<N;i++){const wx=i*BIN;if(Math.abs(b.x-wx)<BR+2){b.x=wx+Math.sign(b.x-wx||1)*(BR+2);b.vx*=-.4}}
      if(b.y>TOPB+18||b.t>14){b.done=true;const i=clamp(Math.floor(b.x/BIN),0,N-1);count[i]++;thud();if(count[i]===2&&!over){over=true;good();note.textContent=`${games[i].name} caught two.`;setTimeout(()=>!dead&&ctx.win(games[i],{from:N,chance:0}),calm()?80:1000)}else if(!over)note.textContent=`${games[i].name} has one. ${count.filter(Boolean).length>3?'It is getting crowded.':'Another?'}`}
    }
  }
  function draw(){
    x.clearRect(0,0,W,H);x.fillStyle='#17357c';x.fillRect(0,0,W,H);x.fillStyle='#ffffff14';for(let i=0;i<N;i+=2)x.fillRect(i*BIN,0,BIN,H);
    x.setLineDash([4,6]);x.strokeStyle='#ffffff60';x.lineWidth=2;x.beginPath();x.moveTo(aim,18);x.lineTo(aim,70);x.stroke();x.setLineDash([]);
    pegs.forEach((p,i)=>{const f=flash.get(i)||0;x.beginPath();x.arc(p[0],p[1],PR+f*3,0,TAU);x.fillStyle=f?'#f0b429':'#dfe8ff';x.fill();if(f)flash.set(i,Math.max(0,f-.07))});
    for(const b of balls)if(!b.done){x.beginPath();x.arc(b.x,b.y,BR,0,TAU);x.fillStyle='#f0b429';x.fill();x.lineWidth=2;x.strokeStyle='#7a5200';x.stroke()}
    for(let i=0;i<N;i++){const y=TOPB+10-(count[i]===2?10:0);if(pics[i]){drawCover(x,pics[i],i*BIN+3,y,BIN-6,H-TOPB-14)}else{x.fillStyle='#2b59c3';x.fillRect(i*BIN+3,y,BIN-6,H-TOPB-14)}if(count[i]===2){x.strokeStyle='#f0b429';x.lineWidth=5;x.strokeRect(i*BIN+4,y,BIN-8,H-TOPB-14)}else if(over){x.fillStyle='#17357cb0';x.fillRect(i*BIN+2,y,BIN-4,H-TOPB-14)}for(let k=0;k<count[i];k++){x.beginPath();x.arc(i*BIN+BIN/2+(count[i]>1?(k*20-10):0),y+14,BR,0,TAU);x.fillStyle='#f0b429';x.fill();x.strokeStyle='#7a5200';x.lineWidth=2;x.stroke()}x.fillStyle='#dfe8ff';if(i)x.fillRect(i*BIN-1.5,TOPB-16,3,H)}
  }
  (function loop(now){if(dead)return;acc=Math.min(acc+(now-last)/1000,.05);last=now;while(acc>1/240){step(1/240);acc-=1/240}draw();requestAnimationFrame(loop)})(last);
  const pos=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)/r.width*W,(e.clientY-r.top)/r.height*H]};cv.onpointermove=e=>{aim=clamp(pos(e)[0],20,W-20)};cv.onclick=e=>{const [px,py]=pos(e);if(py>TOPB){if(!over&&balls.every(b=>b.done))ctx.open(games[clamp(Math.floor(px/BIN),0,N-1)])}else drop(px)};
  $('#drop',el).onclick=()=>drop(60+Math.random()*(W-120));ctx.key=k=>{if(k===' ')drop();else if(k==='ArrowLeft')aim=clamp(aim-16,20,W-20);else if(k==='ArrowRight')aim=clamp(aim+16,20,W-20);else return;return true};
  return()=>{dead=true};
}};

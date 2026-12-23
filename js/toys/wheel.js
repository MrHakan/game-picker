// The wheel: spin it with the button, or flick it.
import * as core from '../core.js';
import {tonight} from '../core.js';
import {$,coverPicture,drawCover,fitCanvas,calm} from '../ui.js';
import {tick,cast} from '../sfx.js';
const TAU=Math.PI*2,HUES=['#d9472b','#2b59c3','#f0b429','#2f8f5b','#5b3fd1','#0f7c8a'];
export default {id:'wheel',name:'The wheel',line:'Spin it, or give it a flick.',need:2,keeps:true,mount(el,ctx){
  el.innerHTML=`<div class="wheel" id="wheel"><div class="wheel-rim">${Array.from({length:28},(_,i)=>`<i style="--i:${i}"></i>`).join('')}</div><canvas aria-label="A wheel of games"></canvas><div class="wheel-pin"></div><button class="wheel-hub" type="button">Spin</button></div><div class="toy-actions"><button class="sail" type="button" id="spin">Spin the wheel</button><button class="btn" type="button" id="shuffle">Other games</button></div>`;
  const box=$('#wheel',el),canvas=$('canvas',box),W=760,x=fitCanvas(canvas,W,W);let games=[],angle=0,busy=false,dead=false,last=0;const pics=new Map();
  const paint=()=>{
    const n=games.length,R=W/2-2,c=W/2,step=TAU/n;x.clearRect(0,0,W,W);
    games.forEach((g,i)=>{const a=-Math.PI/2+i*step;x.save();x.beginPath();x.moveTo(c,c);x.arc(c,c,R,a,a+step);x.closePath();x.fillStyle=HUES[i%HUES.length===0&&i===n-1?1:i%HUES.length];x.fill();
      const im=pics.get(g.appid);if(im&&n<=30){x.clip();x.translate(c,c);x.rotate(a+step/2+Math.PI/2);const w=Math.max(2*R*Math.tan(Math.min(step/2,1.2))*1.06,R*.4),h=Math.max(R*.98,w*1.2);drawCover(x,im,-w/2,-R,w,h);x.setTransform(canvas.width/W,0,0,canvas.width/W,0,0);const s=x.createRadialGradient(c,c,R*.15,c,c,R);s.addColorStop(0,'rgba(6,12,18,.9)');s.addColorStop(.5,'rgba(6,12,18,.35)');s.addColorStop(1,'rgba(6,12,18,.2)');x.fillStyle=s;x.fillRect(0,0,W,W)}
      x.restore();x.beginPath();x.moveTo(c,c);x.lineTo(c+Math.cos(a)*R,c+Math.sin(a)*R);x.strokeStyle='#fff';x.lineWidth=n>60?.6:3;x.stroke()});
    if(n<=60){const size=n<=12?34:n<=20?28:n<=30?21:14;x.font=`800 ${size}px "Commissioner Flair",sans-serif`;x.textBaseline='middle';x.lineJoin='round';games.forEach((g,i)=>{const a=-Math.PI/2+(i+.5)*step,flip=Math.cos(a+angle)<-.02;let t=g.name;while(t.length>4&&x.measureText(t).width>R*.6)t=t.slice(0,-2);if(t!==g.name)t=t.trimEnd()+'…';x.save();x.translate(c,c);x.rotate(flip?a+Math.PI:a);x.textAlign=flip?'left':'right';x.strokeStyle='rgba(6,12,18,.85)';x.lineWidth=size*.24;const px=(flip?-1:1)*(R-26);x.strokeText(t,px,0);x.fillStyle='#fff';x.fillText(t,px,0);x.restore()})}
  };
  const turn=()=>{canvas.style.transform=`rotate(${angle}rad)`};
  const deal=()=>{games=core.draw(ctx.games,tonight.size==='all'?ctx.games.length:+tonight.size);pics.clear();paint();if(games.length<=30)games.forEach(async g=>{const im=await coverPicture(g);if(!dead&&im){pics.set(g.appid,im);paint()}})};
  function spin(dir=1){
    if(busy||dead)return;busy=true;$('#spin',el).disabled=$('#shuffle',el).disabled=true;cast();box.classList.add('going');
    const {game,chance}=core.choose(games),i=games.indexOf(game),step=TAU/games.length,want=-(i+.18+Math.random()*.64)*step,from=angle,turns=(calm()?1:5+Math.floor(Math.random()*3))*TAU;
    const gap=dir>0?(((want-from)%TAU)+TAU)%TAU:-((((from-want)%TAU)+TAU)%TAU),to=from+dir*turns+gap,ms=calm()?500:4600,t0=performance.now();
    (function f(now){if(dead)return;const t=Math.min(1,(now-t0)/ms);angle=from+(to-from)*(1-(1-t)**4);turn();const s=Math.floor(angle/step);if(s!==last&&now-(f.at||0)>34){f.at=now;tick();$('.wheel-pin',box).animate?.([{rotate:'-20deg'},{rotate:'0deg'}],{duration:130})}last=s;if(t<1)return requestAnimationFrame(f);box.classList.remove('going');box.classList.add('won');paint();setTimeout(()=>{if(dead)return;box.classList.remove('won');busy=false;$('#spin',el).disabled=$('#shuffle',el).disabled=false;ctx.win(game,{chance,from:games.length})},650)})(t0);
  }
  $('#spin',el).onclick=$('.wheel-hub',box).onclick=()=>spin();$('#shuffle',el).onclick=()=>!busy&&deal();
  // Flick: the wheel follows the finger, and letting go at speed spins it that way.
  let d=null;const at=e=>{const r=box.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)};
  box.onpointerdown=e=>{if(busy||e.target.closest('button'))return;d={a:at(e),base:angle,sum:0,s:[[e.timeStamp,0]]};box.setPointerCapture(e.pointerId)};
  box.onpointermove=e=>{if(!d||busy)return;let k=at(e)-d.a;k=Math.atan2(Math.sin(k),Math.cos(k));d.a=at(e);d.sum+=k;angle=d.base+d.sum;turn();d.s.push([e.timeStamp,d.sum]);while(d.s.length>2&&e.timeStamp-d.s[0][0]>90)d.s.shift()};
  box.onpointerup=e=>{if(!d)return;const [a,b]=[d.s[0],d.s.at(-1)],v=e.timeStamp-b[0]>80?0:(b[1]-a[1])/Math.max(1,b[0]-a[0]);d=null;if(Math.abs(v)>.004)spin(Math.sign(v));else paint()};
  box.onpointercancel=()=>{d=null;paint()}; // the browser took the finger for scrolling the page
  deal();document.fonts?.ready.then(()=>!dead&&paint());ctx.key=k=>{if(k===' '){spin();return true}};
  return()=>{dead=true};
}};

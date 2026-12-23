// Hourglass: say how many hours a game may take. Twelve that fit run through the neck, and the last one left wins.
import * as core from '../core.js';
import {$,esc,plural,coverPicture,drawCover,fitCanvas,lerp,calm} from '../ui.js';
import {tick,cast,good} from '../sfx.js';
const TAU=Math.PI*2,W=340,H=500,CX=W/2,CY=H/2,CW=44,CH=62;
const STEPS=[1,2,3,4,5,6,8,10,12,15,20,25,30,40,60,100],SAY=h=>h<=2?'one sitting':h<=4?'one evening':h<=10?'a weekend':h<=25?'a few weeks':h<=40?'a month or two':'a season of your life';
const rows=(counts,y0,dy,gap)=>counts.flatMap((n,r)=>Array.from({length:n},(_,i)=>[CX+(i-(n-1)/2)*gap,y0+r*dy]));
const UPPER=rows([1,2,3,3,3],CY-52,-39,47),LOWER=rows([4,4,3,1],H-58,-41,49); // both filled from the bottom up
/* The i-th of n covers at the bottom, with a short row kept in the middle. */
function seat(i,n){
  let from=0;for(const size of [4,4,3,1]){if(i<from+size){const full=Math.min(size,n-from);return [CX+(i-from-(full-1)/2)*49,LOWER[from][1]]}from+=size}
  return LOWER[i];
}
export default {id:'hourglass',name:'Hourglass',line:'Say how long the game may be. The last one in the glass wins.',need:3,mount(el,ctx){
  const known=ctx.games.map(g=>[g,core.lengthOf(g)]).filter(([g])=>!core.noEnd(g)).map(([g,l])=>[g,l?.sure||(l?.hours>=8?l.hours:0)]).filter(([,h])=>h);let dead=false,at=STEPS.indexOf(core.load('sbpHourglass',10)),grains=[],turn=0,run=null,spinning=false,last=performance.now();if(at<0)at=7;
  if(known.length<3){el.innerHTML=`<div class="toy-end"><h3>No idea how long these take.</h3><p>Only ${plural(known.length,'game')} in this deck ${known.length===1?'has':'have'} a known length. Try another deck.</p></div>`;return()=>{}}
  el.innerHTML=`<label class="hours"><b id="hText"></b><input type="range" min="0" max="${STEPS.length-1}" value="${at}" id="hRange" aria-label="Hours the game may take"></label><p class="toy-note" id="hNote" aria-live="polite"></p><div class="glass"><canvas aria-label="An hourglass full of game covers"></canvas></div><div class="toy-actions"><button class="sail" type="button" id="flip">Turn it over</button></div>`;
  const x=fitCanvas($('canvas',el),W,H),note=$('#hNote',el),button=$('#flip',el),range=$('#hRange',el);
  const fits=h=>{const near=known.map(([g,l])=>[g,Math.abs(Math.log(l/h))]).sort((a,b)=>a[1]-b[1]),close=near.filter(n=>n[1]<=.36);return {close:close.length,longer:near.length&&known.find(k=>k[0]===near[0][0])[1]>h,list:(close.length>=3?close:near.slice(0,12)).map(n=>n[0])}};
  function fill(){
    const h=STEPS[at],f=fits(h),picked=core.draw(f.list,12);grains=picked.map((g,i)=>{const s=seat(i,picked.length);const o={g,x:s[0],y:s[1],a:(Math.random()-.5)*.3,s:1,im:null,to:s};coverPicture(g).then(im=>{o.im=im});return o});
    $('#hText',el).textContent=`${plural(h,'hour')}, ${SAY(h)}`;range.setAttribute('aria-valuetext',plural(h,'hour'));
    note.classList.toggle('far',f.close<3);note.textContent=f.close>=3?`${plural(f.close,'game')} in this deck ${f.close===1?'keeps':'keep'} people busy for about that long.`:`${f.longer?'Hardly anything here is that short':'Hardly anything here takes that long'}, so these are the ${picked.length} closest.`;
  }
  function flip(){
    if(run||dead)return;const {game,chance}=core.choose(grains.map(o=>o.g)),win=grains.find(o=>o.g===game),order=[...core.shuffled(grains.filter(o=>o!==win)),win];cast();for(const b of [button,range])b.setAttribute('aria-disabled','true');note.textContent='Time starts now.';
    run={order,win,chance,gone:0,t0:performance.now(),next:0};if(calm()){run=null;ctx.win(game,{chance,from:grains.length});return}spinning=true;
  }
  function step(now){
    if(!run)return;
    if(spinning){const t=Math.min(1,(now-run.t0)/800);turn=Math.PI*(t<.5?2*t*t:1-(-2*t+2)**2/2);if(t<1)return;
      spinning=false;turn=0;for(const o of grains){o.x=W-o.x;o.y=H-o.y;o.a=-o.a}place();run.next=now+420;return} // the glass is symmetric: swap the ends instead of drawing upside down
    if(now>=run.next&&run.gone<run.order.length-1){const o=run.order[run.gone],k=run.gone/(run.order.length-1);o.falling=now;o.slot=seat(run.gone,run.order.length);run.gone++;tick(.8+k*.7);place();run.next=now+230+k*k*620;const left=run.order.length-run.gone;note.textContent=left>1?`${left} left in the glass.`:'And that leaves one.';if(left===1){run.next=Infinity;run.done=now+900;good()}}
    if(run.done&&now>=run.done){const r=run;run.done=Infinity;ctx.win(r.win.g,{chance:r.chance,from:r.order.length})}
  }
  const place=()=>run.order.slice(run.gone).forEach((o,i)=>{o.to=UPPER[i]});
  function move(o,dt,now){
    if(o.falling){const t=(now-o.falling)/1000;if(t<.16){o.x=lerp(o.x,CX,.3);o.y=lerp(o.y,CY,.3);o.s=lerp(o.s,.34,.35);return}
      o.vy=(o.vy??60)+1500*dt;o.y+=o.vy*dt;o.x=lerp(o.x,o.slot[0],.09);o.s=lerp(o.s,1,.14);if(o.y>=o.slot[1]){o.y=o.slot[1];if(o.vy>120){o.vy*=-.22}else{o.falling=0;o.to=o.slot;o.vy=undefined}}return}
    if(!spinning){o.x=lerp(o.x,o.to[0],.16);o.y=lerp(o.y,o.to[1],.16)}
  }
  const outline=()=>{x.beginPath();x.moveTo(44,34);x.bezierCurveTo(36,150,CX-14,CY-46,CX-14,CY);x.bezierCurveTo(CX-14,CY+46,36,H-150,44,H-34);x.lineTo(W-44,H-34);x.bezierCurveTo(W-36,H-150,CX+14,CY+46,CX+14,CY);x.bezierCurveTo(CX+14,CY-46,W-36,150,W-44,34);x.closePath()};
  function draw(now){
    x.clearRect(0,0,W,H);x.save();const c=Math.abs(Math.cos(turn)),n=Math.abs(Math.sin(turn)),fit=1/Math.max(c+n*H/W,c+n*W/H);x.translate(CX,CY);x.scale(fit,fit);x.rotate(turn);x.translate(-CX,-CY);
    outline();x.fillStyle='#ffffffb0';x.fill();
    if(run&&!spinning&&run.gone&&run.gone<run.order.length-0){x.fillStyle='#d99a1c';for(let i=0;i<26;i++){const p=((now/420+i/26)%1);x.fillRect(CX-1.5+Math.sin(i*7.3+now/90)*1.8,CY-8+p*(H-34-CY-20),2.6,2.6)}}
    const inOrder=[...grains].sort((a,b)=>(a===run?.win&&run.done?1:0)-(b===run?.win&&run.done?1:0));
    for(const o of inOrder){x.save();x.translate(o.x,o.y);x.rotate(o.a);const big=run?.done&&o===run.win?1.25:1;x.scale(o.s*big,o.s*big);x.shadowColor='rgba(20,30,0,.35)';x.shadowBlur=6;x.shadowOffsetY=2;x.fillStyle='#4a5a10';x.beginPath();x.roundRect(-CW/2,-CH/2,CW,CH,5);x.fill();x.shadowColor='transparent';x.save();x.clip();if(o.im)drawCover(x,o.im,-CW/2,-CH/2,CW,CH);x.restore();x.lineWidth=run?.done&&o===run.win?3.5:1.5;x.strokeStyle=run?.done&&o===run.win?'#b01f73':'#fff';x.stroke();x.restore()}
    outline();x.lineWidth=5;x.strokeStyle='#39440f';x.stroke();x.lineWidth=2;x.strokeStyle='#ffffffc0';x.beginPath();x.moveTo(62,56);x.bezierCurveTo(60,110,86,160,112,190);x.stroke();
    x.fillStyle='#39440f';for(const y of [14,H-34]){x.beginPath();x.roundRect(22,y,W-44,20,7);x.fill()}x.fillRect(30,24,8,H-48);x.fillRect(W-38,24,8,H-48);x.restore();
  }
  (function loop(now){if(dead)return;const dt=Math.min(.03,(now-last)/1000);last=now;step(now);for(const o of grains)move(o,dt,now);draw(now);requestAnimationFrame(loop)})(last);
  const set=i=>{if(run){range.value=at;return}at=Math.max(0,Math.min(STEPS.length-1,i));range.value=at;core.save('sbpHourglass',STEPS[at]);fill()};
  range.oninput=()=>set(+range.value);button.onclick=flip;fill();ctx.key=k=>{if(k===' ')flip();else if(k==='ArrowLeft')set(at-1);else if(k==='ArrowRight')set(at+1);else return;return true};
  return()=>{dead=true};
}};

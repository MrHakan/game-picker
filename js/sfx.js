// Sound and vibration. Everything is synthesised, so there is nothing to download.
import {load,save} from './core.js';
let ctx;export const sound={on:load('sbpSound',true)};export const haptics={can:'vibrate' in navigator&&matchMedia('(pointer: coarse)').matches,on:load('sbpHaptics',true)};
export const setSound=on=>{sound.on=on;save('sbpSound',on)};export const setHaptics=on=>{haptics.on=on;save('sbpHaptics',on)};
function tone(freq,length,volume,{type='sine',delay=0,to}={}){
  if(!sound.on)return;
  try{ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();
    const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+length);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+length);o.connect(g).connect(ctx.destination);o.start(t);o.stop(t+length+.02)}catch{}
}
const buzz=p=>{if(haptics.can&&haptics.on)try{navigator.vibrate(p)}catch{}};
const strike=delay=>[[830,1.5,.05],[1660*1.19,.9,.022],[830*2.76,.5,.014],[830*5.4,.18,.008]].forEach(([f,l,v])=>tone(f,l,v,{delay}));
export const cast=()=>{tone(110,.5,.05,{type:'triangle',to:82});buzz(18)};      // leaving
export const ping=()=>{tone(1180,.38,.022,{to:1090});buzz(8)};                    // passing a candidate
export const bell=()=>{strike(0);strike(.34);buzz([30,60,60])};                   // two strikes of the ship's bell
/* ---------- Toys ---------- */
function hiss(length,volume,{from=1800,to=600,delay=0}={}){
  if(!sound.on)return;try{ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();const t=ctx.currentTime+delay,n=Math.ceil(ctx.sampleRate*length),b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;
    const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=b;f.type='bandpass';f.Q.value=.8;f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+length);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+length);s.connect(f).connect(g).connect(ctx.destination);s.start(t)}catch{}
}
export const tick=(pitch=1)=>{tone(1250*pitch,.03,.014,{type:'square'});buzz(6)};
export const thud=()=>{tone(150,.16,.09,{type:'triangle',to:60});buzz(14)};
export const pop=(pitch=1)=>{tone(420*pitch,.09,.05,{type:'triangle',to:760*pitch});buzz(8)};
export const swish=()=>hiss(.22,.05,{from:900,to:3200});
export const rip=()=>{hiss(.45,.12,{from:3800,to:1200});buzz([10,20,30])};
export const good=()=>{[523,659,784].forEach((f,i)=>tone(f,.16,.05,{type:'triangle',delay:i*.07}));buzz([20,40,20])};
export const bad=()=>{tone(220,.28,.05,{type:'sawtooth',to:120});buzz(40)};
export const motor=()=>tone(74,.12,.025,{type:'sawtooth'});
export const fanfare=()=>{[[392,0],[523,.11],[659,.22],[784,.33],[1047,.46]].forEach(([f,d])=>tone(f,d>.4?.6:.18,.06,{type:'triangle',delay:d}));buzz([35,50,80])};

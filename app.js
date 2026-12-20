'use strict';
const $=id=>document.getElementById(id);
const view=$('view'),pool=$('pool'),query=$('query');
const ROW=40,CAP=60,KEEP=100000,INITIAL=50000;
const fmt=n=>n.toLocaleString('en-US');
const start=Date.now();
let total=INITIAL;
const logs=Array.from({length:INITIAL},(_,i)=>generateLog(i+1,start-(INITIAL-i)*40));
let level='All', filtered=logs.slice(), live=true,pinned=true,regex=false;
let selected=-1, matches=[], highlights=new Map(), worker=null;
let pending=0,watchdog,debounce,frame=0,previousTop=0;
const levels=[...$('levels').children];
const rows=[];

function schedule(){
 if(!frame)frame=requestAnimationFrame(render);
}
function setTop(value){
 view.scrollTop=Math.max(0,Math.min(value,view.scrollHeight-view.clientHeight));
 previousTop=view.scrollTop;
}
function follow(value){
 pinned=value;
 $('latest').hidden=value;
 $('follow').textContent=value?(live?'● Following live':'Stream paused'):'Reading history';
}
view.addEventListener('wheel',e=>{
 if(e.deltaY<0 && view.scrollTop>0)follow(false);
},{passive:true});
view.addEventListener('scroll',()=>{
 const top=view.scrollTop;
 if(top<previousTop)follow(false);
 else if(top>previousTop && view.scrollHeight-top-view.clientHeight<=1)follow(true);
 previousTop=top;
 schedule();
});

function resizePool(count){
 while(rows.length>count)rows.pop().remove();
 while(rows.length<count){
  const el=document.createElement('div');
  el.className='columns log-row';
  for(let i=0;i<5;i++)el.append(document.createElement('span'));
  pool.append(el);
  rows.push(el);
 }
}
function paint(el,index){
 const log=filtered[index],ranges=highlights.get(index);
 el.classList.toggle('current',index===matches[selected]);
 if(el.record===log && el.ranges===ranges)return;
 el.record=log;
 el.ranges=ranges;
 el.className='columns log-row '+log[2]+(index===matches[selected]?' current':'');
 el.title=log.join(' · ');
 log.forEach((text,col)=>{
  const cell=el.children[col];
  if(!ranges){cell.textContent=text;return;}
  const part=document.createDocumentFragment();
  let offset=0;
  for(let k=0;k<ranges.length;k+=3){
   const field=ranges[k],a=ranges[k+1],b=ranges[k+2];
   if(field!==col)continue;
   const mark=document.createElement('mark');
   mark.textContent=text.slice(a,b)||'▏';
   part.append(text.slice(offset,a),mark);
   offset=b;
  }
  part.append(text.slice(offset));
  cell.replaceChildren(part);
 });
}
function render(){
 frame=0;
 const n=filtered.length, height=view.clientHeight;
 $('spacer').style.height=n*ROW+'px';
 if(pinned)setTop(n*ROW);
 const first=Math.floor(view.scrollTop/ROW);
 const count=Math.min(n,CAP,Math.ceil(height/ROW)+8);
 const from=Math.max(0,Math.min(first-4,n-count));
 resizePool(count);
 pool.style.transform='translateY('+from*ROW+'px)';
 rows.forEach((el,i)=>paint(el,from+i));
 $('total').textContent=fmt(total);
 $('filtered').textContent=fmt(n);
 $('ratio').textContent=(100*n/logs.length).toFixed(1)+'% of buffer';
 $('nodes').textContent=count+' / 60';
 document.querySelector('.meter i').style.width=count/CAP*100+'%';
 $('range').textContent=n?'Rows '+fmt(first+1)+'–'+fmt(Math.min(n,Math.ceil((view.scrollTop+height)/ROW)))+' of '+fmt(n):'No logs';
}
function filterLogs(name){
 level=name;
 filtered=logs.filter(accept);
 levels.forEach(btn=>btn.setAttribute('aria-pressed',btn.textContent===level));
 follow(true);
 search();
 schedule();
}
function accept(log){return level==='All'||log[2]===level;}
levels.forEach(btn=>btn.onclick=()=>filterLogs(btn.textContent));
$('latest').onclick=()=>{follow(true);schedule();};

function matchStatus(){
 $('matches').textContent=query.value?(selected>=0?fmt(selected+1)+' / ':'')+fmt(matches.length)+(selected<0?' matches':''):'';
 $('next').disabled=$('prev').disabled=!matches.length;
}
let literal=null, timer;
function scanLiteral(){
 const job=literal;
 const end=performance.now()+5;
 while(job.index<filtered.length && performance.now()<end){
  const index=job.index++, ranges=[];
  filtered[index].forEach((value,col)=>{
   const text=value.toLowerCase();
   let at=0;
   while((at=text.indexOf(job.term,at))!==-1){
    ranges.push(col,at,at+job.term.length);
    at+=job.term.length;
   }
  });
  if(ranges.length){
   matches.push(index);
   highlights.set(index,ranges);
  }
 }
 matchStatus();
 schedule();
 timer=job.index<filtered.length?setTimeout(scanLiteral,0):null;
}
function resetSearch(error=''){
 clearTimeout(timer);
 timer=null;
 literal=null;
 worker?.terminate();
 worker=null;
 clearTimeout(watchdog);
 clearTimeout(debounce);
 pending=0;
 selected=-1;
 highlights.clear();
 matches=[];
 $('notice').hidden=!error;
 $('notice').textContent=error;
 matchStatus();
 schedule();
}
function scan(from,source){
 if(literal && timer===null)scanLiteral();
 if(!worker||from>=filtered.length)return;
 const batch=filtered.slice(from).map((log,i)=>[from+i,log]);
 worker.postMessage({batch,source});
 if(!pending++)watchdog=setTimeout(()=>resetSearch('Search timed out. Try a simpler expression.'),2500);
}
function search(){
 resetSearch();
 if(!query.value)return;
 if(!regex){
  literal={term:query.value.toLowerCase(),index:0};
  scanLiteral();
  return;
 }
 const source=query.value;
 try{new RegExp(source,'gi');}catch{return resetSearch('Invalid regular expression. Check your pattern.');}
 const active=new Worker('search.js');
 active.onerror=e=>{
  e.preventDefault();
  if(worker===active)resetSearch('Regex worker unavailable. Switch off .* for plain search.');
 };
 worker=active;
 active.onmessage=({data})=>{
  if(worker!==active)return;
  if(!--pending)clearTimeout(watchdog);
  for(const [index,ranges] of data){
   matches.push(index);
   highlights.set(index,ranges);
  }
  matchStatus();
  schedule();
 };
 scan(0,source);
}
query.oninput=()=>{resetSearch();debounce=setTimeout(search,120);};
$('regex').onclick=()=>{
 regex=!regex;
 $('regex').setAttribute('aria-pressed',regex);
 search();
};
function navigate(dir){
 if(!matches.length)return;
 selected=selected<0?(dir>0?0:matches.length-1):(selected+dir+matches.length)%matches.length;
 follow(false);
 setTop(matches[selected]*ROW-Math.floor((view.clientHeight-ROW)/2));
 schedule();
 matchStatus();
}
$('next').onclick=()=>navigate(1);
$('prev').onclick=()=>navigate(-1);
query.onkeydown=e=>{if(e.key==='Enter')navigate(e.shiftKey?-1:1);};

const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
function chart(){
 const data=[];
 for(let i=logs.length-1500;i<logs.length;i+=25){
  let errors=0;
  for(let j=i;j<i+25;j++)if(logs[j][2]==='ERROR')errors++;
  data.push(errors*4);
 }
 $('percent').textContent=(data.reduce((a,b)=>a+b)/60).toFixed(1)+'%';
 ctx.clearRect(0,0,360,110);
 ctx.beginPath();
 data.forEach((v,i)=>ctx.lineTo(i*360/59,100-v*90/Math.max(28,...data)));
 ctx.strokeStyle='#64ffe3';ctx.lineWidth=3;ctx.stroke();
 ctx.lineTo(360,110);ctx.lineTo(0,110);
 const fill=ctx.createLinearGradient(0,0,0,110);
 fill.addColorStop(0,'#42edce99');fill.addColorStop(1,'#42edce00');
 ctx.fillStyle=fill;ctx.fill();
}
let due=performance.now()+40;
function tick(){
 if(!live)return;
 const now=performance.now();
 if(now<due)return;
 if(now-due>10000)due=now;
 const before=filtered.length;
 let plot=false;
 while(now>=due){
  const log=generateLog(++total,Date.now()-(now-due));
  logs.push(log);
  if(accept(log))filtered.push(log);
  if(total%25===0)plot=true;
  due+=40;
 }
 if(logs.length>KEEP){
  const removed=logs.splice(0,logs.length-KEEP+4999).filter(accept).length;
  filtered.splice(0,removed);
  if(!pinned)setTop(view.scrollTop-removed*ROW);
  search();
 }else scan(before);
 if(plot)chart();
 schedule();
}
$('pause').onclick=()=>{
 live=!live;
 document.getElementById('pause').classList.toggle('paused',!live);
 due=performance.now()+40;
 $('pause').textContent=live?'Pause stream':'Resume stream';
 $('state').textContent=live?'Live':'Paused';
 $('state').style.color=live?'':'#ffc45d';
 $('rate').textContent=live?'25 logs / sec':'0 logs / sec';
 follow(pinned);
};
new ResizeObserver(schedule).observe(view);
filterLogs('All');
chart();
setInterval(tick,20);

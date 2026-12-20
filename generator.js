'use strict';
const samples = {
 INFO:[
  ['api-gateway','GET /v1/orders → 200 OK'],
  ['auth','Session renewed for user'],
  ['worker','Processed notification batch'],
  ['payments','Invoice reconciliation complete'],
  ['database','Committed transaction'],
  ['edge-cache','Cache hit for /assets/main.css'],
  ['scheduler','Dispatched cleanup job']
 ],
 WARN:[
  ['database','Connection pool above 85% capacity'],
  ['api-gateway','Slow upstream response'],
  ['worker','Retry scheduled after timeout'],
  ['edge-cache','Cache miss for /v1/catalog']
 ],
 ERROR:[
  ['payments','Payment provider timeout'],
  ['database','Failed to acquire connection'],
  ['api-gateway','POST /v1/checkout → 502 Bad Gateway'],
  ['auth','Token validation failed']
 ],
 DEBUG:[
  ['scheduler','Checking pending jobs'],
  ['auth','Parsed request headers'],
  ['edge-cache','Refreshing cache key'],
  ['worker','Queue depth sampled']
 ]
};
function generateLog(id,time){
 const r=Math.random();
 const level=r<.08?'ERROR':r<.22?'WARN':r<.42?'DEBUG':'INFO';
 const options=samples[level];
 const [service,text]=options[Math.floor(Math.random()*options.length)];
 return [String(id),new Date(time).toISOString().slice(11,23),level,service,
  text+'  ·  '+Math.ceil(Math.random()*380)+' ms  ·  req-'+id.toString(36).padStart(5,'0')];
}

'use strict';
// A disposable worker keeps expensive patterns away from the rendering thread.
let pattern;
self.onmessage=({data})=>{
 if(data.source!==undefined)pattern=new RegExp(data.source,'gi');
 const results=[];
 for(const [index,row] of data.batch){
  const ranges=[];
  row.forEach((text,col)=>{
   pattern.lastIndex=0;
   let match;
   while((match=pattern.exec(text))){
    ranges.push(col,match.index,pattern.lastIndex);
    if(!match[0].length)pattern.lastIndex++;
   }
  });
  if(ranges.length)results.push([index,ranges]);
 }
 self.postMessage(results);
};

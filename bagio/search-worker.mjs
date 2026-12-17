// BAGIO search worker — v20261216-0003
import {positiveTerms} from './search-query.mjs?v=20261216-0003';
import {evaluateQuery} from './search-engine.mjs?v=20261216-0003';
let messages = [], version = '', active = null;
const cache = new Map();
function bodyChunk(name, signal) {
  if (cache.has(name)) return Promise.resolve(cache.get(name));
  return fetch(new URL('data/bodies/'+name+'?v='+encodeURIComponent(version),import.meta.url),{signal})
    .then(r=>{if(!r.ok) throw Error('HTTP '+r.status);return r.json();})
    .then(data=>{cache.set(name,data);return data;});
}
function excerpt(body, terms) {
  const text=String(body??'').replace(/\s+/g,' ').trim(), lower=text.toLocaleLowerCase('en-US');
  const matches=terms.map(term=>({term,index:lower.indexOf(term)})).filter(x=>x.index>=0).sort((a,b)=>a.index-b.index);
  if(!matches.length)return null;
  const start=Math.max(0,matches[0].index-70),end=Math.min(text.length,matches[0].index+matches[0].term.length+130);
  return {text:(start?'…':'')+text.slice(start,end)+(end<text.length?'…':''),terms};
}
function cancel(){active?.abort();active=null;}
async function search({id,ast,includeBody}){
  cancel();const controller=new AbortController();active=controller;
  const signal=controller.signal, terms=positiveTerms(ast),chunks=new Map();
  const send=(type,extra={})=>{if(!signal.aborted)postMessage({id,type,...extra});};
  let matches=[],snippets=[],incomplete=0;
  for(let i=0;i<messages.length;i++){
    if(signal.aborted)return;
    const m=messages[i], verdict=evaluateQuery(ast,m,undefined,includeBody);
    if(verdict===true)matches.push(Number(m.number));
    if(verdict===null){
      if(!m.bodyChunk)incomplete++;
      else {if(!chunks.has(m.bodyChunk))chunks.set(m.bodyChunk,[]);chunks.get(m.bodyChunk).push(m);}
    }
    if(i%1000===999)await new Promise(r=>setTimeout(r,0));
  }
  const names=[...chunks.keys()];
  send('batch',{matches,snippets,processed:0,total:names.length,incomplete});
  for(let i=0;i<names.length;i+=6){
    if(signal.aborted)return;
    matches=[];snippets=[];
    const batch=names.slice(i,i+6),results=await Promise.allSettled(batch.map(n=>bodyChunk(n,signal)));
    if(signal.aborted)return;
    for(let j=0;j<batch.length;j++){
      const result=results[j];
      for(const m of chunks.get(batch[j])){
        if(result.status!=='fulfilled'||!Object.hasOwn(result.value??{},m.number)){incomplete++;continue;}
        const body=result.value[m.number]??'';
        if(evaluateQuery(ast,m,body,includeBody)===true){
          matches.push(Number(m.number));const snippet=excerpt(body,terms);
          if(snippet)snippets.push([Number(m.number),snippet]);
        }
      }
    }
    send('batch',{matches,snippets,processed:Math.min(i+6,names.length),total:names.length,incomplete});
    await new Promise(r=>setTimeout(r,0));
  }
  send('done',{processed:names.length,total:names.length,incomplete});
}
self.onmessage=({data})=>{
  if(data.type==='init'){cancel();messages=data.messages;version=data.version;cache.clear();}
  else if(data.type==='cancel')cancel();
  else if(data.type==='search')search(data).catch(error=>{if(active&&!active.signal.aborted)postMessage({id:data.id,type:'error',message:error.message});});
};

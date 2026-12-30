(function(){
// The comparison operates on examples, not a complete OpenAPI specification.
const kind = value => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
const child = (path,key) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key) ? path+'.'+key : path+'['+JSON.stringify(key)+']';
function compare(before,after){
  const changes = new Map();
  let visited=0;
  function add(path,from,to,level){
    const change={path,from,to,level};
    changes.set(JSON.stringify(change),change);
  }
  function walk(a,b,path,depth){
    if(depth>24 || ++visited>16000) throw Error('The examples are too large or deeply nested.');
    const x=kind(a),y=kind(b);
    if(x!==y){add(path,x,y,'breaking');return;}
    if(x==='array'){
      // An empty example gives no evidence about element shape.
      if(a.length===0||b.length===0){
        if(a.length!==b.length)add(path+'[]',a.length?'observed':'unknown',b.length?'observed':'unknown','review');
        return;
      }
      // Use the first baseline item as a homogeneous template for all candidate items.
      for (const value of b) walk(a[0],value,path+'[]',depth+1);
      return;
    }
    if(x!=='object')return;
    for(const key of Object.keys(a)){
      const keyPath=child(path,key);
      if(!Object.hasOwn(b,key))add(keyPath,kind(a[key]),'missing','breaking');
      else walk(a[key],b[key],keyPath,depth+1);
    }
    for(const key of Object.keys(b)){
      if(!Object.hasOwn(a,key))add(child(path,key),'absent',kind(b[key]),'added');
    }
  }
  walk(before,after,'$',0);
  return Array.from(changes.values());
}
function stats(samples){
  if(!Array.isArray(samples)||!samples.length||samples.length>50000)throw Error('Provide 1 to 50,000 request observations.');
  const time=[],errors=new Map();
  let failed=0;
  for(const s of samples){
    if(!s||!Number.isInteger(s.status)||s.status<100||s.status>599||!Number.isFinite(s.ms)||s.ms<0||s.ms>3600000)
      throw Error('Each observation needs a valid HTTP status and nonnegative milliseconds.');
    time.push(s.ms);
    if(s.status>=500){
      failed++;
      errors.set(s.status,1+(errors.get(s.status)||0));
    }
  }
  time.sort((a,b)=>a-b);
  return {requests:samples.length,failed,errorRate:100*failed/samples.length,
    p95:time[Math.ceil(time.length*0.95)-1],errors:Object.fromEntries(errors)};
}
function evaluate({before,after,samples,maxError=2,maxLatency=400}){
  if(kind(before)!=='object'||kind(after)!=='object') throw Error('Both API examples must be JSON objects.');
  if(!Number.isFinite(maxError)||maxError<0||maxError>100||!Number.isFinite(maxLatency)||maxLatency<1||maxLatency>60000)
    throw Error('Choose a 0–100% error budget and a 1–60,000 ms latency budget.');
  const changes=compare(before,after);
  const metrics=stats(samples);
  const findings=[];
  for(const change of changes){
    if(change.level==='breaking')findings.push(change.path+' changed from '+change.from+' to '+change.to+'.');
  }
  if(metrics.p95>maxLatency)findings.push('p95 exceeds '+maxLatency+' ms.');
  if(metrics.errorRate>maxError)findings.push('HTTP 5xx rate exceeds '+maxError+'%.');
  const status=findings.length?'Blocked':changes.some(c=>c.level==='review')?'Review':'Passed';
  return {status,changes,metrics,findings,limits:{maxError,maxLatency}};
}
const baseline={replay:false,receipt:{sequence:1,student:'IT-027',slot:'A',outcome:'Confirmed',promoted:''}};
const cases={broken:'Renamed field',slow:'Slow responses',errors:'Server errors',clean:'Compatible update'};
function sampleResponse(mode){
  if(!Object.hasOwn(cases,mode))throw Error('Unknown scenario.');
  const body=structuredClone(baseline);
  if(mode==='broken'){
    body.receipt.status=body.receipt.outcome;
    delete body.receipt.outcome;
  }else if(mode==='clean')body.receipt.room='Lab 3';
  return body;
}
function sampleTraffic(mode){
  // Twenty-four synthetic one-minute batches, each with 100 request observations.
  const times=[148,167,156,172,155,191,177,213,196,178,195,181,225,203,277,251,291,218,199,220,172,189,172,177];
  const errors=[0,1,0,0,1,1,0,1,0,1,0,0,1,0,2,1,2,1,0,1,0,0,0,1];
  return times.flatMap((target,i)=>Array.from({length:100},(_,idx)=>{
    const hot=i>=12&&i<=19;
    const extra=hot&&mode==='slow'?(i%3+3)*110:0;
    const fail=errors[i]+(hot&&mode==='errors'?9+(i%6):0);
    const n=idx*37%100;
    const ms=Math.round((target+extra)*(0.42+0.58*n/94));
    return {ms,status:idx<fail?(idx%3===0?500:503):200};
  }));
}
function scenario(mode){
  return {before:structuredClone(baseline),after:sampleResponse(mode),samples:sampleTraffic(mode)};
}

const API={compare,stats,evaluate,baseline,cases,sampleResponse,sampleTraffic,scenario};if(typeof module!=='undefined'&&module.exports)module.exports=API;else globalThis.ReleaseEngine=API;
})();

/* Browser educational replay of the supplied SlotWise single-process one-seat ledger.
   The real prototype runs Java; this deterministic source is deliberately not concurrent. */
(function(){
class Ledger{
 constructor(log=[]){this.queue=[];this.receipts=new Map();this.log=[];for(const c of log)this.submit(c);}
 submit(c){let prior=this.receipts.get(c.key);if(prior){if(JSON.stringify(prior.command)!==JSON.stringify(c))throw Error('409: request key reused with different details');return {...prior,replay:true}}
 let next=[...this.queue],outcome,promoted='';
 if(c.action==='book'){if(next.includes(c.student))throw Error('409: already reserved');next.push(c.student);outcome=next.length===1?'Confirmed':'Waitlisted'}
 else if(c.action==='cancel'){let pos=next.indexOf(c.student);if(pos<0)throw Error('409: no active reservation');next.splice(pos,1);if(pos===0&&next.length)promoted=next[0];outcome='Cancelled'}
 else throw Error('Unknown action');
 const command={...c},r={command,outcome,promoted,sequence:this.log.length+1,replay:false};this.log.push(command);this.queue=next;this.receipts.set(c.key,r);return r;
 }
 state(){return {confirmed:this.queue[0]||null,waiting:this.queue.slice(1),total:this.queue.length,events:this.log.length}}
 reopen(){return new Ledger(this.log.map(c=>({...c})))}
}
function makeScenario(n){if(!Number.isInteger(n)||n<2||n>100)throw Error('2–100 requests');let l=new Ledger();for(let i=1;i<=n;i++)l.submit({key:'req-'+i,action:'book',student:'IT-'+String(i).padStart(3,'0')});return l}
function replaySteps(n=100){let l=makeScenario(n);let before=l.state();let retry=l.submit({...l.log[0]});let afterRetry=l.state();const cancel=l.submit({key:'cancel-1',action:'cancel',student:before.confirmed});let afterCancel=l.state();let reopened=l.reopen();return {before, retry,afterRetry,cancel,afterCancel,afterRestart:reopened.state()}}
const api={Ledger,makeScenario,replaySteps};if(typeof module!=='undefined'&&module.exports)module.exports=api;else globalThis.Replay=api;
})();

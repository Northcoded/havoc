export async function createWorkerWorld(config={},checkpoint=null) {
  const url=new URL('./worker.mjs',import.meta.url);
  const browser=typeof Worker!=='undefined';
  const thread=browser?new Worker(url,{type:'module'}):
    new (await import('node:worker_threads')).Worker(url,{execArgv:[]});
  let next=0,closed=false;
  const pending=new Map();
  function close(error=Error('Worker disposed')) {
    if(closed) return;
    closed=true;
    for(const task of pending.values()) task.reject(error);
    pending.clear();
    thread.terminate();
  }
  function receive({id,result,error}) {
    const task=pending.get(id);
    if(!task) return;
    pending.delete(id);
    if(error) task.reject(Error(error));
    else task.resolve(result);
  }
  if(browser) {
    thread.onmessage=e=>receive(e.data);
    thread.onerror=e=>close(Error(e.message));
    thread.onmessageerror=()=>close(Error('Worker message failed'));
  } else {
    thread.on('message',receive);
    thread.on('error',close);
    thread.on('exit',()=>close(Error('Worker exited')));
  }
  function call(type,data) {
    return new Promise((resolve,reject)=>{
      if(closed) throw Error('Worker disposed');
      const id=++next;
      pending.set(id,{resolve,reject});
      try { thread.postMessage({protocol:1,id,type,data}); }
      catch(e){ pending.delete(id);reject(e); }
    });
  }
  try {
    const {registry,...options}=config;
    await call('init',{options,spec:registry?.export(),checkpoint});
    return Object.freeze({
      advance:(ticks=1,commands=[],events=[])=>call('advance',{ticks,commands,events}),
      save:()=>call('save'),inspect:()=>call('inspect'),dispose:()=>close()
    });
  } catch(e){close();throw e;}
}

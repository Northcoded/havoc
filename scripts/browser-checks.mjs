// Serves the playground and runs every scripts/*-browser.cjs against it, one at a time.
import {spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';

const node=(file,env)=>spawn(process.execPath,[file],{stdio:'inherit',env:{...process.env,...env}});
const server=node('scripts/serve.mjs',{HOST:'127.0.0.1',PORT:'8797'});
let failed=false;
try{
  for(let tries=0;;tries++){
    if(server.exitCode!==null)throw Error('The playground server stopped. Is port 8797 in use?');
    try{await fetch('http://127.0.0.1:8797/');break;}
    catch{if(tries>50)throw Error('The playground server did not start');await new Promise(r=>setTimeout(r,100));}
  }
  for(const file of readdirSync('scripts').filter(f=>f.endsWith('-browser.cjs')).sort()){
    console.log('\n'+file);
    const code=await new Promise(r=>node('scripts/'+file).on('exit',r));
    if(code!==0){failed=true;console.error('FAILED '+file);}
  }
}finally{server.kill();}
process.exitCode=failed?1:0;

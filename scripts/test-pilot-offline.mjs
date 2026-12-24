import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
const profile=mkdtempSync(join(tmpdir(),'369-smoke-'));
const server=createServer((q,r)=>{
 if(!/^\/pilot\/[a-z0-9-]+\.(html|mjs|js|webmanifest|png)$/.test(q.url)||!existsSync('public'+q.url)){r.writeHead(404);return r.end()}
 r.setHeader('Content-Type',({html:'text/html; charset=utf-8',png:'image/png',webmanifest:'application/manifest+json'})[q.url.split('.').pop()]||'application/javascript');
 r.end(readFileSync('public'+q.url));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const chrome=spawn(process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
try{
 const file=join(profile,'DevToolsActivePort');
 for(let i=0;i<150&&!existsSync(file);i++)await wait(200);
 const url='http://127.0.0.1:'+readFileSync(file,'utf8').split(/\s/)[0];
 const page=(await (await fetch(url+'/json/list')).json()).find(p=>p.type==='page');
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise(resolve=>ws.onopen=resolve);
 let id=0;
 const call=(method,params={})=>new Promise((resolve,reject)=>{
  ws.onmessage=e=>{const a=JSON.parse(e.data);if(a.id===id)a.error?reject(Error(a.error.message)):resolve(a.result)};
  ws.send(JSON.stringify({id:++id,method,params}));
 });
 const run=async expression=>(await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})).result.value;
 const ready=async()=>{for(let i=0;i<100;i++){if(await run('document.querySelector("#offline")?.textContent.includes("available offline") && !!navigator.serviceWorker.controller'))return;await wait(150)}throw Error(await run('document.body.innerText.slice(0,500)'))};
 await call('Page.navigate',{url:base+'/pilot/quadratic-equations.html'});
 await ready();
 for(const width of [360,390,1280]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:840,deviceScaleFactor:1,mobile:width<500});
  assert.equal(await run('document.querySelector("#evidence").parentElement.open=true;document.documentElement.scrollWidth<=innerWidth'),true);
 }
 console.log(await run('document.querySelector("[name=first]").value=2;document.querySelector("[name=second]").value=3;document.querySelector("#check").click();document.querySelector("#evidence").innerText'));
 assert.match(await run('document.querySelector("#progress").innerText'),/0\/2/);
 assert.equal(await run('document.querySelector("#evidence dd").textContent'),'1');
 await run('document.querySelector("#next").click();document.querySelector("[name=first]").value=-4;document.querySelector("[name=second]").value=1;document.querySelector("#check").click()');
 assert.equal(await run('document.querySelector("#evidence dd").textContent'),'2');
 assert.match(await run('document.querySelector("#progress").innerText'),/1\/2/);
 const paths=await run('(async()=> (await (await caches.open((await caches.keys())[0])).keys()).map(r=>new URL(r.url).pathname))()');
 assert.equal(paths.length,6);assert(paths.every(s=>s.startsWith('/pilot/')));
 await call('Network.enable');
 await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await call('Page.reload');await wait(1300);await ready();
 assert.match(await run('document.querySelector("#progress").innerText'),/0\/2/);
 console.log('PASS offline reload, temporary reset, scoring, cache scope and widths');
 await call('Browser.close');ws.close();
}finally{chrome.kill();server.close()}

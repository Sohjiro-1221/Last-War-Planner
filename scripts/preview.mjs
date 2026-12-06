import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../dist');
function openPlanner(port){const url='http://127.0.0.1:'+port+'/';console.log('Last War Crystal Planner: '+url);if(process.platform==='win32'&&!process.env.PLANNER_NO_OPEN){const child=spawn('cmd.exe',['/c','start','',url],{windowsHide:true});child.on('error',()=>console.log('Open the address above in your browser.'));}}
function isPlanner(port){return new Promise(resolve=>{const request=http.get({hostname:'127.0.0.1',port,path:'/',timeout:2000},response=>{let body='';response.setEncoding('utf8');response.on('data',chunk=>{body+=chunk;if(body.length>300000)request.destroy();});response.on('end',()=>resolve(response.statusCode===200&&/<title>(?:Last War Crystal Planner|Crystal Shop Planner|Last War Shop Planner)<\/title>/.test(body)&&body.includes('id="planner"')));});request.on('timeout',()=>request.destroy());request.on('error',()=>resolve(false));});}
function start(port){const server=http.createServer(async(req,res)=>{try{const relative=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const full=path.resolve(root,'.'+(relative==='/'?'/index.html':relative));if(!full.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}const data=await fs.readFile(full);res.writeHead(200,{'Content-Type':full.endsWith('.html')?'text/html; charset=utf-8':full.endsWith('.css')?'text/css':full.endsWith('.png')?'image/png':full.endsWith('.svg')?'image/svg+xml':full.endsWith('.webmanifest')?'application/manifest+json':'text/javascript','Cache-Control':'no-cache','X-Planner-App':'last-war-crystal-planner'});res.end(data);}catch{res.writeHead(404);res.end('Not found');}});
server.on('error',async error=>{if(error.code==='EADDRINUSE'){if(await isPlanner(port)){console.log('The planner is already running. Opening it now.');openPlanner(port);return;}if(port<4183){console.log('Port '+port+' is used by another app; trying '+(port+1)+'.');start(port+1);return;}}console.error('Could not start the planner:',error.message);process.exitCode=1;});
server.listen(port,'127.0.0.1',()=>{openPlanner(port);console.log('Keep this window open while using the planner. Press Ctrl+C to stop.');});}
start(4173);

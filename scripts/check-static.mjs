import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
for(const name of ['app.js','engine.js','shop-data.js','worker.js']){const source=fs.readFileSync(path.join(root,name),'utf8');new vm.Script(source,{filename:name});for(const match of source.matchAll(/assets\/[A-Za-z0-9_-]+\.png/g))assert(fs.existsSync(path.join(root,match[0])),match[0]);assert(!/\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(/.test(source),'Unexpected network API in '+name);}
for(const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)){const url=match[1];if(/^https?:/.test(url)){assert(!match[0].startsWith('src=')||url==='https://github.com/Sohjiro-1221.png?size=160','Unexpected remote runtime asset');continue;}assert(!url.startsWith('/'),'Root-relative asset path');assert(fs.existsSync(path.join(root,url)),url);}
assert(html.includes('assets/crystal.png'));assert(fs.existsSync(path.join(root,'.nojekyll')));
console.log('Static Pages audit passed: local assets, relative URLs, browser-only scripts, and worker.');

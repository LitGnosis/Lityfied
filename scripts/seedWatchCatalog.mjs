#!/usr/bin/env node
/** Operator-only metadata candidate seeder. No production services or media access. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {SOURCE_QUERIES,MAX_ROWS,MAX_PAGES,MAX_INSPECTIONS,emptyQueue,validateCandidateQueue,archiveSearchURL,archiveMetadataURL,fetchArchiveJSON,archiveCandidates,mergeCandidates,attachItemMetadata} from '../lib/watch-catalog-ingest.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const FOLDER=path.join(ROOT,'.watch-catalog');
const args=process.argv.slice(2);
const help='Usage: node scripts/seedWatchCatalog.mjs [--source <source-id> … | --all] [--rows 1–10] [--pages 1–2] [--inspect <existing Archive id> …] [--inspect-first 0–12] [--queue-name <name.json>] [--dry-run]';
const opts={sources:[],rows:5,pages:1,inspect:[],inspectFirst:0,name:'candidates.json',dry:false};
function int(s,min,max){if(typeof s!=='string'||!/^\d+$/.test(s)||Number(s)<min||Number(s)>max)throw Error('Invalid numeric argument');return Number(s);}
function parse(){
 for(let i=0;i<args.length;i++){
  const a=args[i];if(a==='--help'){console.log(help+'\nSources: '+Object.keys(SOURCE_QUERIES).join(', ')+'\nWithout --source or --all, only the fixed manual-review references are initialized.');return false;}
  if(a==='--source'){const s=args[++i];if(!Object.hasOwn(SOURCE_QUERIES,s))throw Error('Unsupported source');opts.sources.push(s);}
  else if(a==='--all')opts.sources.push(...Object.keys(SOURCE_QUERIES));
  else if(a==='--rows')opts.rows=int(args[++i],1,MAX_ROWS);
  else if(a==='--pages')opts.pages=int(args[++i],1,MAX_PAGES);
  else if(a==='--inspect'){const s=args[++i];archiveMetadataURL(s);opts.inspect.push(s);}
  else if(a==='--inspect-first')opts.inspectFirst=int(args[++i],0,MAX_INSPECTIONS);
  else if(a==='--queue-name'){const s=args[++i];if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,40}\.json$/.test(s||''))throw Error('Invalid private queue name');opts.name=s;}
  else if(a==='--dry-run')opts.dry=true;
  else throw Error('Unsupported argument');
 }
 opts.sources=[...new Set(opts.sources)];opts.inspect=[...new Set(opts.inspect)];
 if(opts.inspect.length+opts.inspectFirst>MAX_INSPECTIONS)throw Error('Too many item inspections');
 return true;
}
async function checkFolder(){
 await fs.mkdir(FOLDER,{recursive:true,mode:0o700});
 const s=await fs.lstat(FOLDER);
 if(!s.isDirectory()||s.isSymbolicLink()||await fs.realpath(FOLDER)!==FOLDER)throw Error('Unsafe private queue directory');
}
async function load(file){
 let stats;try{stats=await fs.lstat(file);}catch(e){if(e.code==='ENOENT')return emptyQueue();throw e;}
 if(!stats.isFile()||stats.isSymbolicLink()||stats.size>10*1024*1024)throw Error('Unsafe private queue file');
 return validateCandidateQueue(JSON.parse(await fs.readFile(file,'utf8')));
}
async function save(file,queue){
 validateCandidateQueue(queue);
 const value=JSON.stringify(queue,null,2)+'\n';
 try{if(await fs.readFile(file,'utf8')===value)return false;}catch(e){if(e.code!=='ENOENT')throw e;}
 const tmp=path.join(FOLDER,'.candidate-'+process.pid+'-'+Date.now()+'.tmp');
 try{await fs.writeFile(tmp,value,{mode:0o600,flag:'wx'});await fs.rename(tmp,file);}finally{await fs.rm(tmp,{force:true});}
 return true;
}
async function main(){
 if(!parse())return;
 await checkFolder();
 const file=path.join(FOLDER,opts.name);
 let queue=await load(file);
 const deadline=Date.now()+60_000,failures=[];
 const within=()=>{if(Date.now()>=deadline)throw Error('Run deadline reached');};
 const discovered=[];
 for(const id of opts.sources){
  for(let page=1;page<=opts.pages;page++){
   try{
    within();const data=await fetchArchiveJSON(archiveSearchURL(id,{rows:opts.rows,page}));
    const rows=archiveCandidates(data,id,{rows:opts.rows});queue=mergeCandidates(queue,rows);
    discovered.push(...rows.map(x=>x.identifier));
    console.log(id+' page '+page+': '+rows.length+' metadata candidates; pending only.');
   }catch{failures.push(id+' page '+page);console.error(id+' page '+page+': failed metadata request/validation; no approval.');}
  }
 }
 const targets=[...new Set([...opts.inspect,...discovered.slice(0,opts.inspectFirst)])];
 for(const id of targets){
  try{
   within();
   if(!queue.candidates.some(x=>x.identifier===id))throw Error('Inspection requires an existing candidate');
   const data=await fetchArchiveJSON(archiveMetadataURL(id));queue=attachItemMetadata(queue,id,data);
   console.log('Inspected one exact item metadata record; rights still pending.');
  }catch{failures.push('item inspection');console.error('Exact item inspection failed; candidate remains pending.');}
 }
 let changed=false;if(!opts.dry)changed=await save(file,queue);
 console.log(JSON.stringify({schema:queue.schema,requestedSources:opts.sources,archivePending:queue.candidates.length,manualPending:queue.manualTargets.length,failures,queue:opts.dry?'dry-run':changed?'saved private queue':'unchanged private queue',published:0,mediaDownloaded:0}));
 if(failures.length)process.exitCode=1;
}
try{await main();}catch(e){console.error('Catalog seed aborted: '+e.message);process.exitCode=1;}

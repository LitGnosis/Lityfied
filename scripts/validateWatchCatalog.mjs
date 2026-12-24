#!/usr/bin/env node
/** Read-only structural and file-reference check of the curated public catalog.
 * It never approves a candidate, downloads a media asset, or republishes. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateReviewedCatalog} from '../lib/watch-reviewed-catalog.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../public');
const manifestPath=path.join(root,'universe/open-catalog/reviewed-catalog.json');
try{
 if(process.argv.length!==2)throw Error('Usage: node scripts/validateWatchCatalog.mjs');
 const s=await fs.lstat(manifestPath);if(!s.isFile()||s.isSymbolicLink()||s.size>1024*1024)throw Error('Invalid reviewed manifest file');
 const manifest=validateReviewedCatalog(JSON.parse(await fs.readFile(manifestPath,'utf8')));
 for(const entry of manifest.entries){
  const paths=[entry.poster,entry.playback?.captions,entry.playback?.type==='local-silent-video'?entry.playback.src:null].filter(Boolean);
  for(const url of paths){
   const file=path.join(root,url.replace(/^\//,''));const s=await fs.lstat(file);if(!s.isFile()||s.isSymbolicLink()||s.size===0||await fs.realpath(file)!==file)throw Error('Invalid or missing reviewed local asset');
  }
 }
 console.log(JSON.stringify({schema:manifest.schema,entries:manifest.entries.length,localPlayback:manifest.entries.filter(e=>e.playback?.type==='local-silent-video').length,remoteReviewedPlayback:manifest.entries.filter(e=>e.playback?.type==='reviewed-remote-silent-video').length,structureValid:true,rightsReverified:false,mediaDownloaded:0}));
}catch(e){console.error('Reviewed catalog validation failed: '+e.message);process.exitCode=1;}

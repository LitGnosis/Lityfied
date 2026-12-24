#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import {srtToVtt,MAX_SRT_BYTES} from '../lib/srt-to-vtt.mjs';
try{
 const [input,output,...rest]=process.argv.slice(2);
 if(rest.length||!input||!output||path.extname(input).toLowerCase()!=='.srt'||path.extname(output).toLowerCase()!=='.vtt'||/^[a-z]+:\/\//i.test(input)||/^[a-z]+:\/\//i.test(output))throw Error('Usage: node scripts/srt-to-vtt.mjs local-input.srt local-output.vtt');
 const s=await fs.lstat(input);if(!s.isFile()||s.isSymbolicLink()||s.size>MAX_SRT_BYTES)throw Error('Invalid local SRT file');
 const vtt=srtToVtt(await fs.readFile(input,'utf8'));
 try{await fs.writeFile(output,vtt,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;const t=await fs.lstat(output);if(!t.isFile()||t.isSymbolicLink()||t.size>MAX_SRT_BYTES*5||await fs.readFile(output,'utf8')!==vtt)throw Error('Refusing to overwrite existing different output');}
 console.log('Local VTT conversion complete; no media or network requests.');
}catch(e){console.error(e.message);process.exitCode=1;}

'use strict';
// Opt-in local hook installer. Never overwrites an existing hook or modifies
// repository config; declines custom hook paths.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path');
function git(args){const r=spawnSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','ignore']});return r.status===0?r.stdout.trim():null;}
try{
 const root=git(['rev-parse','--show-toplevel']);if(!root)throw Error('Run in a Git worktree.');
 if(git(['config','--get','core.hooksPath']))throw Error('Custom hook path exists. Add node scripts/redacted-secret-scan.cjs --staged to your established hook instead.');
 const hooks=git(['rev-parse','--git-path','hooks']);if(!hooks)throw Error('Git hooks directory unavailable.');
 const hook=path.resolve(hooks,'pre-commit');if(fs.existsSync(hook))throw Error('Existing pre-commit hook preserved. Add node scripts/redacted-secret-scan.cjs --staged manually.');
 const scan=path.join(root,'scripts','redacted-secret-scan.cjs');if(!fs.existsSync(scan))throw Error('Scanner file is missing.');
 fs.mkdirSync(path.dirname(hook),{recursive:true});
 fs.writeFileSync(hook,'#!/bin/sh\nset -eu\ncd "$(git rev-parse --show-toplevel)"\nnode scripts/redacted-secret-scan.cjs --staged\n',{flag:'wx',mode:0o755});
 console.log('Local pre-commit installed. It does not transmit matches or run hosted workflows.');
}catch(e){console.error(e.message);process.exitCode=1;}

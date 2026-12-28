const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
test('internal provider and production source routes fail closed for anonymous traffic under either flag',()=>{
 class NextResponse{constructor(_,init){this.status=init.status;this.headers=new Headers(init.headers)}static next(){return {status:200,headers:new Headers()}}}
 for(const flag of ['true','false']){
 const proxy=vm.runInNewContext(read('proxy.ts').replace(/^import .*\r?\n/,'').replaceAll('request: NextRequest','request').replaceAll('export ','')+'\nproxy',{NextResponse,process:{env:{RAILWAY_MIGRATION_READONLY:flag}}});
 for(const pathname of ['/creator-lab/wan-demo.html','/creator-lab/wan-demo.mjs','/creator-lab/wan-demo-core.mjs','/creator-lab/motion-bridge.html','/creator-lab/motion-bridge-core.mjs','/creator-lab/motion-bridge.css','/creator-lab/longform-tools/README.txt','/creator-lab/longform-tools/Lityfied_Local_Film_Production_Pack.zip']){
 const result=proxy({method:'GET',headers:new Headers({host:'lityfied.com'}),nextUrl:{pathname,search:''}});
 assert.equal(result.status,404,pathname);assert.equal(result.headers.get('cache-control'),'no-store');
 }
 }
});
test('public pages omit experimental vendor links while preserving branded planning and showcase',()=>{
 for(const p of ['public/commercial-studio.html','public/creator-lab/landing.html','public/creator-lab/story-director.html','public/creator-lab/screenplay.html','public/creator-lab/editor/index.html']){
 assert.doesNotMatch(read(p),/href="\/creator-lab\/(?:wan-demo|motion-bridge|longform-tools)|Wan2\.2|Lightx2v|Kyutai Pocket TTS|save-wan/i,p);
 }
 assert.doesNotMatch(read('public/creator-lab/story-director-core.mjs'),/motion-bridge-core/);
});

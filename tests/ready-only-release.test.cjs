const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('retired hosted film pilot cannot be opened or call a provider',()=>{
 assert.equal(fs.existsSync(path.join(__dirname,'../public/creator-lab/film-pilot.html')),false);
 assert.equal(fs.existsSync(path.join(__dirname,'../public/creator-lab/film-pilot.js')),false);
 const route=read('app/creator-lab/film-api/route.ts');
 assert.match(route,/status:410/);assert.doesNotMatch(route,/fetch\(|API_KEY|https:\/\//);
 assert.match(read('next.config.ts'),/source: '\/creator-lab\/film-pilot.html', destination: '\/creator-lab\/screenplay.html'/);
});
test('public creator workspace advertises working local tools, not placeholders',()=>{
 const home=read('public/creator-lab/landing.html');
 assert.doesNotMatch(home,/href="#studio-status"|film-pilot|End-to-end hosted AI production is in development|href="\/studio-editor"/);
 for(const url of ['/creator-lab/editor','/creator-lab/screenplay.html','/creator-lab/production.html','/ai-studio','/creator-lab/campaign-kit.html'])assert.ok(home.includes('href="'+url+'"'),url);
 assert.doesNotMatch(read('public/creator-lab/index.html'),/id="aiStoryboard"|Hosted AI · In development/);
 assert.doesNotMatch(read('public/universe/guild.html'),/id="founding-patrons"|\$29\/month/);
 assert.doesNotMatch(read('public/creator-lab/studio-status.js'),/fetch\(|Hosted AI/);
});
test('unreleased account and global leaderboard pages fail closed; family and arcade unchanged',()=>{
 const src=read('proxy.ts').replace(/^import .*\r?\n/,'').replaceAll('request: NextRequest','request').replaceAll('export ','');
 const env={RAILWAY_MIGRATION_READONLY:'true'};
 const fn=vm.runInNewContext(src+'\nproxy',{process:{env},NextResponse:{next:()=>({status:200,headers:new Headers()}),json:(_,{status,headers})=>({status,headers:new Headers(headers)})}});
 function call(p,method='GET'){return fn({method,headers:new Headers({host:'lityfied.com'}),nextUrl:{pathname:p,search:''}})}
 for(const p of ['/adult/account','/adult/account/index.html','/adult/leaderboard/index.html'])assert.equal(call(p).status,404,p);
 assert.equal(call('/adult/api/account/status').status,200);
 assert.equal(call('/adult/api/studio/status').status,200);
 for(const action of ['consent','save-draft','submit-review','moderate'])assert.equal(call('/adult/api/studio/'+action,'POST').status,403);
 env.ENABLE_LITYFIED_HOSTED_STUDIO='true';assert.equal(call('/adult/api/studio/save-draft','POST').status,403);
 env.ENABLE_LITYFIED_ADULT_ACCOUNTS='true';for(const action of ['consent','save-draft','submit-review','moderate'])assert.equal(call('/adult/api/studio/'+action,'POST').status,200);
 for(const action of ['upload','publish','save-draft/child','other'])assert.equal(call('/adult/api/studio/'+action,'POST').status,403);
 delete env.ENABLE_LITYFIED_ADULT_ACCOUNTS;delete env.ENABLE_LITYFIED_HOSTED_STUDIO;
 assert.equal(call('/api/aura-room','POST').status,200);
 assert.equal(call('/family/lantern-valley-light-weaver/index.html').status,200);
 env.ENABLE_LITYFIED_ADULT_ACCOUNTS='true';
 assert.equal(call('/adult/account/index.html').status,200);
 assert.equal(call('/adult/leaderboard/index.html').status,404);
 env.ENABLE_LITYFIED_LEADERBOARDS='true';assert.equal(call('/adult/leaderboard/index.html').status,200);
});

test('private cloud sync preview allows exact writes only after both verified flags',()=>{
 const src=read('proxy.ts').replace(/^import .*\r?\n/,'').replaceAll('request: NextRequest','request').replaceAll('export ','');
 const env={RAILWAY_MIGRATION_READONLY:'true'};
 const fn=vm.runInNewContext(src+'\nproxy',{process:{env},NextResponse:{next:()=>({status:200,headers:new Headers()}),json:(_,{status,headers})=>({status,headers:new Headers(headers)})}});
 const call=(p,method='GET')=>fn({method,headers:new Headers({host:'lityfied.com'}),nextUrl:{pathname:p,search:''}});
 assert.equal(call('/adult/api/cloud-sync/status').status,200);assert.equal(call('/adult/api/cloud-sync/mutate','POST').status,403);
 env.ENABLE_LITYFIED_CLOUD_SYNC='true';assert.equal(call('/adult/api/cloud-sync/mutate','POST').status,403);
 env.ENABLE_LITYFIED_ADULT_ACCOUNTS='true';assert.equal(call('/adult/api/cloud-sync/consent','POST').status,200);assert.equal(call('/adult/api/cloud-sync/mutate','POST').status,200);
 for(const p of ['/adult/api/cloud-sync/mutate/child','/adult/api/cloud-sync/publish','/family/cloud-sync'])assert.equal(call(p,'POST').status,403);
});
test('disabled legacy checkout and certification route to working shop/inquiries',()=>{
 const config=read('next.config.ts');for(const p of ['/products/:path*','/cart','/checkout'])assert.ok(config.includes("source: '"+p+"', destination: '/shop'"),p);
 assert.match(config,/source: '\/certify', destination: '\/licensing'/);
 const header=read('components/Header.tsx');assert.doesNotMatch(header,/href="\/(cart|products)"/);
 assert.match(header,/href="\/shop"/);
});

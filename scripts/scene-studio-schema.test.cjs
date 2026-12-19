'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const schema = require('../public/studio-editor/scene-schema.js');

const make = () => ({
  version: 1, title: 'The Programming',
  acts: [{title:'The opener', text:'Do not cross yet.', duration:6000,
    image:'/universe/studio-front/hero-studio.webp',
    character:'/media/scene/seeker.webp', foreground:'/media/scene/rain.png',
    camera:'pull',rim:'magenta',impact:true,stepped:true,grain:false,lighting:true,
    depth:{background:.14,character:0,foreground:1},cue:'fracture'}]
});

test('serializes a runtime-compatible scene with dates and units unambiguous',()=>{
  const a=make(), b=schema.parse(schema.stringify(a));
  assert.equal(b.acts[0].background,a.acts[0].image);
  assert(!Object.hasOwn(b.acts[0],'image'));
  assert.deepEqual(b.acts[0].depth,{background:.14,character:0,foreground:1});
  assert.equal(b.acts[0].duration,6000);
  assert.equal(b.acts[0].cue,'fracture');
  assert.equal(schema.stringify(b),schema.stringify(a));
});

test('rejects asset egress, ambiguous paths and embedded artwork',()=>{
  for(const href of ['//outside.test/a.png','https://outside.test/a.png','/media/../a.png','/media/%2e%2e/a.png',
    '/universe/a.jpg\n','/media//a.webp','/media/.hidden.webp','/media/q.png?raw=1','/images/a.webp',
    'data:image/png;base64,a','blob:http://localhost/a','/media/fake.svg','file:///a.png','/media/a.webp#x']){
    assert(!schema.isAssetPath(href),href);
    const a=make();a.acts[0].background=href;
    assert(!schema.validate(a).ok,href);
  }
});

test('validates duration, field names, exact settings, limits, and empty preview paths',()=>{
  const beat=make().acts[0];
  for(const invalid of [{duration:6000.5},{duration:-10},{duration:'6000'},{duration:300001},
    {depth:{foreground:1.001}},{depth:{background:'0.2'}},{cue:'bass.mp3'},
    {rim:'blue'},{impact:'true'},{camera:'zoom'},{title:''},{text:'\u0002bad'}]){
    const a={...make(),acts:[{...beat,...invalid}]};
    assert.equal(schema.validate(a).ok,false,JSON.stringify(invalid));
  }
  assert.throws(()=>schema.parse("{"));
  assert.throws(()=>schema.parse("x".repeat(2097153)));
  const result=schema.validate({version:1,title:'Blank preview',acts:[{title:'One',text:'',duration:6000,background:''}]});
  assert(result.ok); assert(!Object.hasOwn(result.value.acts[0],'background'));
  assert(!schema.validate({...make(),version:0}).ok);
  assert(!schema.validate({...make(),acts:[]}).ok);
  assert(!schema.validate({...make(),acts:Array(101).fill(beat)}).ok);
});

test('never copies private data or executable HTML context from export',()=>{
  const a=make();
  a.acts[0].text='</script><script>alert(1)</script> & 🖼';
  a.acts[0].previewURL='blob:private';
  a.secret='session';
  a.acts[0].depth.extra='hidden';
  const json=schema.stringify(a);
  assert(!json.includes('<')); assert(!json.includes('>')); assert(!json.includes('&'));
  assert(!json.includes('blob')); assert(!json.includes('session')); assert(!json.includes('extra'));
  assert.equal(schema.parse(json).acts[0].text,a.acts[0].text);
});

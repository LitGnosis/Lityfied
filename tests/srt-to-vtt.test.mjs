import {test} from 'node:test';
import assert from 'node:assert/strict';
import {srtToVtt,MAX_SRT_BYTES} from '../lib/srt-to-vtt.mjs';
test('strict local caption conversion preserves cue times and text, escapes markup',()=>{
 const s='\ufeff1\r\n00:00:00,500 --> 00:00:02,750\r\nHello <b>world</b> & أهلا\r\n\r\n2\r\n00:00:02,750 --> 00:00:03,900\r\nSecond line\r\nอีกบรรทัด\r\n';
 assert.equal(srtToVtt(s),'WEBVTT\n\n1\n00:00:00.500 --> 00:00:02.750\nHello &lt;b&gt;world&lt;/b&gt; &amp; أهلا\n\n2\n00:00:02.750 --> 00:00:03.900\nSecond line\nอีกบรรทัด\n');
});
test('invalid, oversized, unordered or injected cue timing rejected',()=>{
 const bad=['','WEBVTT\n\ntext','2\n00:00:00,000 --> 00:00:01,000\nx','1\n00:61:01,000 --> 00:61:02,000\nx','1\n00:00:03,000 --> 00:00:01,000\nx','1\n00:00:00,000 --> 00:00:01,000 align:start\nx','1\n00:00:00,000 --> 00:00:01,000\nx --> y','1\n00:00:00,000 --> 00:00:01,000\n\x00','x'.repeat(MAX_SRT_BYTES+1),'1\n00:00:03,000 --> 00:00:04,000\nx\n\n2\n00:00:02,000 --> 00:00:03,000\ny'];
 for(const s of bad)assert.throws(()=>srtToVtt(s));
});

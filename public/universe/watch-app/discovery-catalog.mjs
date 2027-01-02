// One complete, rights-reviewed on-demand discovery index. Links point only
// to already published Lityfied title detail pages; no remote media is loaded here.
import {VIDEO} from './longform-catalog.mjs';
import {INTERVIEWS} from '../mindset/catalog.mjs';
const entry=(id,title,category,href,keywords,duration,audio,captions)=>Object.freeze({id,title,category,href,keywords,duration,audio,captions});
export const DISCOVERY_FORMATS=Object.freeze({
 visualization:'Space Visuals',
 wisdom:'Wisdom Cinema',
 'open-science':'Open Science Cinema',
 interview:'Educational interviews'
});
export const WATCH_LANGUAGE_FILTERS=Object.freeze({
 all:'All audio and captions',
 en:'English audio',
 nl:'Dutch audio',
 'en-captions':'English captions or subtitles',
 none:'No spoken dialogue',
 original:'Original speech · language not specified'
});
const audioLabels=Object.freeze({en:'English audio',nl:'Dutch audio',none:'No spoken dialogue',original:'Original speech'});
export const WATCH_DISCOVERY=Object.freeze([
 ...VIDEO.map(v=>entry(v.id,v.title,'visualization',v.href,'NASA Space Visuals science cosmos '+v.description,v.duration,'none',false)),
 entry('james-allen','James Allen: As a Man Thinketh','wisdom','/watch/wisdom#james-allen','spiritual philosophy narrated study',637.041667,'original',true),
 entry('helena-blavatsky','Helena P. Blavatsky: The Key to Theosophy','wisdom','/watch/wisdom#helena-blavatsky','spiritual philosophy narrated study',627.875,'original',true),
 entry('venus','Venus: Forgotten Sister Planet or Our Next Frontier?','open-science','/watch/public-domain#venus','space planet science',2013.96,'original',true),
 entry('heliophysics','Heliophysics Overview','open-science','/watch/public-domain#heliophysics','sun solar science',351.296,'original',true),
 ...INTERVIEWS.map(v=>entry(v.id,v.id==='hans-clevers'?'Hans Clevers on organoids':v.title,'interview','/watch/mindset#'+v.id,
  'VPRO educational interview '+v.title+' '+v.subject+' '+v.group+(v.id==='hans-clevers'?' physiology body':'')+' '+v.audioLanguage+' '+v.captionLabel,
  v.duration,v.audioLanguage==='English'?'en':v.audioLanguage==='Dutch'?'nl':'original',Boolean(v.caption&&v.captionLabel.startsWith('English'))))
]);
const aliases=Object.freeze({
 visualization:'ciencia espaço espaço cosmos espace cosmologie espacio علوم فضاء विज्ञान अंतरिक्ष',
 wisdom:'sabiduría sabedoria sagesse philosophie filosofía filosofia spiritualité espiritualidad حكمة فلسفة दर्शन ज्ञान',
 'open-science':'ciencia ciência science ciencias ciência علوم विज्ञान',
 interview:'entrevista entrevistas entretien entretiens مقابلات مقابلة साक्षात्कार'
});
const normalize=s=>String(s??'').normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase();
export function searchWatchDiscovery(query,{format='all',language='all'}={}){
 const words=normalize(query).trim().split(/\s+/).filter(Boolean);
 return WATCH_DISCOVERY.filter(t=>{
  if(format!=='all'&&t.category!==format)return false;
  if(language!=='all'&&(language==='en-captions'?!t.captions:t.audio!==language))return false;
  const haystack=normalize(t.title+' '+DISCOVERY_FORMATS[t.category]+' '+t.keywords+' '+aliases[t.category]+' '+audioLabels[t.audio]+(t.captions?' English captions subtitles':''));
  return words.every(word=>haystack.includes(word));
 });
}
export function discoveryMeta(t){
 return DISCOVERY_FORMATS[t.category]+' · '+Math.floor(t.duration/60)+':'+String(Math.floor(t.duration%60)).padStart(2,'0')+' · '+audioLabels[t.audio]+(t.captions?' · English captions/subtitles':'');
}
// Editorial, explicitly chosen topics only. No viewing history, audience
// scoring, inferred personal attributes or automated/AI profiling.
export const WATCH_INTERESTS=Object.freeze({
 featured:Object.freeze(['cosmic-cycles-moon','james-allen','donald-hoffman','pascale-fung','heliophysics']),
 cosmos:Object.freeze(['cosmic-cycles-sun','cosmic-cycles-moon','cosmic-cycles-big-bang','venus','heliophysics','rick-tumlinson','martin-rees','juan-maldacena','trond-helge-torsvik']),
 mind:Object.freeze(['james-allen','helena-blavatsky','donald-hoffman','pascale-fung','john-list']),
 technology:Object.freeze(['pascale-fung','yoshua-bengio','miguel-nicolelis','jennifer-chayes','carolina-cruz','erik-demaine']),
 society:Object.freeze(['john-list','hani-hayajneh','susant-pattnaik','jennifer-chayes']),
 life:Object.freeze(['hans-clevers','segenet-kelemu','george-church','joanna-aizenberg','george-whitesides','yuri-oganessian']),
 quick:Object.freeze(WATCH_DISCOVERY.filter(t=>t.duration<=900).map(t=>t.id))
});
const byId=new Map(WATCH_DISCOVERY.map(t=>[t.id,t]));
export function recommendWatch(interest='featured'){
 const ids=Object.hasOwn(WATCH_INTERESTS,interest)?WATCH_INTERESTS[interest]:WATCH_INTERESTS.featured;
 return ids.map(id=>byId.get(id)).filter(Boolean);
}

// Local reviewed source art for searchable titles; never load external images.
export function discoveryCover(t){if(t.category==='visualization')return VIDEO.find(v=>v.id===t.id)?.poster;if(t.category==='wisdom')return '/universe/wisdom/assets/'+t.id+'-square.jpg';if(t.category==='open-science')return '/universe/public-domain/assets/'+t.id+'.jpg';if(t.category==='interview')return '/universe/mindset/assets/'+t.id+'.svg';return null;}

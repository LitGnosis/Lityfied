// The exact existing screening shelves on the Watch home: no new media URLs,
// fetches, or inferred publication rights. Native NASA entries keep v1 IDs.
import {VIDEO} from './longform-catalog.mjs';
const entry=(id,title,category,href,keywords='')=>Object.freeze({id,title,category,href,keywords});
export const DISCOVERY_FORMATS=Object.freeze({
 visualization:'Space Visuals',
 wisdom:'Wisdom Cinema',
 'open-science':'Open Science Cinema',
 interview:'Educational interviews'
});
export const WATCH_DISCOVERY=Object.freeze([
 ...VIDEO.map(v=>entry(v.id,v.title,'visualization',v.href,'NASA Space Visuals science cosmos '+v.description)),
 entry('james-allen','James Allen: As a Man Thinketh','wisdom','/watch/wisdom#james-allen','spiritual philosophy narrated study'),
 entry('helena-blavatsky','Helena P. Blavatsky: The Key to Theosophy','wisdom','/watch/wisdom#helena-blavatsky','spiritual philosophy narrated study'),
 entry('venus','Venus: Forgotten Sister Planet or Our Next Frontier?','open-science','/watch/public-domain#venus','space planet science'),
 entry('heliophysics','Heliophysics Overview','open-science','/watch/public-domain#heliophysics','sun solar science'),
 entry('donald-hoffman','Donald Hoffman on what reality is','interview','/watch/mindset#donald-hoffman','VPRO Mindset & Soul educational interview'),
 entry('john-list','John List on changing the rules of economy','interview','/watch/mindset#john-list','VPRO Mindset & Soul economics educational interview'),
 entry('pascale-fung','Pascale Fung on building robots with empathy','interview','/watch/mindset#pascale-fung','VPRO Mindset & Soul educational interview'),
 entry('hans-clevers','Hans Clevers on organoids','interview','/watch/mindset#hans-clevers','VPRO Physiology & Body Dutch audio English subtitles educational interview'),
 entry('miguel-nicolelis','Neuroscientist Miguel Nicolelis on connecting brains and machines','interview','/watch/mindset#miguel-nicolelis','VPRO Science & Intelligence neuroscience educational interview'),
 entry('yoshua-bengio','Yoshua Bengio on intelligent machines','interview','/watch/mindset#yoshua-bengio','VPRO Science & Intelligence educational interview')
]);
const normalize=s=>String(s??'').normalize('NFKD').replace(/\p{M}+/gu,'').toLowerCase();
export function searchWatchDiscovery(query){
 const words=normalize(query).trim().split(/\s+/).filter(Boolean);
 return WATCH_DISCOVERY.filter(t=>{const haystack=normalize(t.title+' '+DISCOVERY_FORMATS[t.category]+' '+t.keywords);return words.every(word=>haystack.includes(word));});
}

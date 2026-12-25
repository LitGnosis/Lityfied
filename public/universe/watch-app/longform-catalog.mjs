// Reviewed native video-only catalog. Each exact rendition passed prior zero-audio,
// resolution, duration, and range/CORS review. No approval inferred from CDN URLs.
export const MIN_SECONDS=600,MIN_HEIGHT=720,MIN_WIDTH=1280;
const base='https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a014300/';
const source='https://science.nasa.gov/svs/';
export const VIDEO=Object.freeze([
 ['cosmic-cycles-sun','Cosmic Cycles 1: The Sun',639.572,'a014313/Cosmic_Cycles-The_Sun_Concert_50mbps.webm','cosmic-cycles-1-the-sun','The dynamic surface and magnetic activity of our nearest star.'],
 ['cosmic-cycles-moon','Cosmic Cycles 4: The Moon',618.133,'a014320/MoonCosmicCycles_NoAudioH264.webm','cosmic-cycles-4-the-moon','A visual journey across the lunar terrain.'],
 ['cosmic-cycles-big-bang','Cosmic Cycles 7: Echoes of the Big Bang',947.012,'a014323/Cosmic_Cycles-Echoes_of_the_Big_Bang_Concert_1080.webm','cosmic-cycles-7-echoes-of-the-big-bang','Explore the history and changing structure of the universe.']
].map(([id,title,duration,path,slug,description])=>Object.freeze({id,title,duration,width:1920,height:1080,src:base+path,mp4:base+path.replace(/\.webm$/,'.mp4'),source:source+slug+'/',poster:'/universe/open-catalog/assets/'+id+'.jpg',href:'/watch/open-catalog#catalog-'+id,description,credit:'NASA Goddard Space Flight Center / Scientific Visualization Studio',silent:true,rights:'https://science.nasa.gov/svs/svs-faq/'})));
export const eligible=(v)=>Number.isFinite(v?.duration)&&v.duration>=MIN_SECONDS&&Number.isInteger(v.width)&&v.width>=MIN_WIDTH&&Number.isInteger(v.height)&&v.height>=MIN_HEIGHT;
export const titleFor=id=>VIDEO.find(v=>v.id===id&&eligible(v));
export const durationLabel=seconds=>Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
export const metadataMatches=(item,video)=>eligible({duration:video.duration,width:video.videoWidth,height:video.videoHeight})&&video.videoWidth===item.width&&video.videoHeight===item.height&&Math.abs(video.duration-item.duration)<=1;

export function sourceOrder(item,medium,{userAgent='',platform='',maxTouchPoints=0}={}){
 const appleMobile=/iPad|iPhone|iPod/i.test(userAgent)||(platform==='MacIntel'&&maxTouchPoints>1);
 const safari=/Safari/i.test(userAgent)&&!/Chrome|Chromium|Edg|OPR|Android/i.test(userAgent);
 const webm=Boolean(medium?.canPlayType?.('video/webm; codecs="vp8"'));
 const mp4=Boolean(medium?.canPlayType?.('video/mp4; codecs="avc1.640028"'));
 return (appleMobile||safari||!webm?[mp4&&item.mp4,webm&&item.src]:[item.src,mp4&&item.mp4]).filter(Boolean);
}

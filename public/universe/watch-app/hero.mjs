// Editorially selected, already published first-party titles. Art is promotional,
// not a claim about a film's resolution. No movie loads until a viewer chooses it.
export const featured = Object.freeze([
  { slug: "programming-episode-one", title: "The Programming", sub: "Episode 01 · The Signal Beneath the Signal", kind: "Original motion comic", detail: "3:44 · English narration & captions", description: "On the last Citadel train, Mara hears a signal that speaks before anyone makes a choice. Can she return those decisions to their owners?", art: "stream-programming.webp", artLabel: "Illustrated promotional artwork" },
  { slug: "borrowed-door", title: "The Borrowed Door", sub: "A tale from Vesper Span", kind: "Animated micro-short", detail: "0:34 · No spoken dialogue", description: "A traveler approaches a door that opens for a memory. What changes when a memory is shared rather than surrendered?", art: "stream-borrowed.webp", artLabel: "Illustrated promotional artwork" },
  { slug: "vespera-seventh-window", title: "Vespera and the Seventh Window", sub: "Friday Lore 01", kind: "Lore short", detail: "1:00 · On-demand", description: "Step inside the illustrated lore of the Lit Gnosis Universe and discover Vespera’s seventh window.", art: "stream-vespera.webp", artLabel: "Illustrated promotional artwork" },
  { slug: "studio-ident", title: "Lityfied Studio Ident", sub: "Step inside the Unprogrammed Universe", kind: "Studio signature", detail: "0:19 · No spoken dialogue", description: "An animated starfield and rotating portal introduce the worlds of Lityfied.", art: "ident.webp", artLabel: "Studio artwork" },
].map(Object.freeze));

function el(tag, attrs = {}, text = "") {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}
export function mountHero(root) {
  if (!root || root.dataset.heroReady || !["/watch", "/universe/tv.html"].includes(location.pathname)) return;
  const track = el("div", {class:"wah-track", tabindex:"0", role:"group", "aria-label":"Featured titles; use left and right arrows to browse"});
  const title = el("h1", {class:"wah-title"}, "Featured on Lityfied");
  const label = el("p", {class:"wah-kicker"}, "THE SCREENING NETWORK");
  const heading = el("div",{class:"wah-heading"}); heading.append(label,title);
  const strip = el("div",{class:"wah-thumbs",role:"group","aria-label":"Select a featured title"});
  const slides = [], thumbs = [];
  for (const [index,item] of featured.entries()) {
    const slide = el("article",{class:"wah-slide","aria-label":item.title+" "+item.sub});
    const img = el("img",{class:"wah-art",src:"/universe/studio-front/"+item.art,alt:"",decoding:"async",loading:index===0?"eager":"lazy"});
    if(index===0) img.setAttribute("fetchpriority","high");
    const content = el("div",{class:"wah-copy"});
    const play = el("a",{class:"wah-play",href:"/universe/watch-"+item.slug+".html","data-watch-app-play":item.slug,"aria-label":"Watch "+item.title+" "+item.sub},"▸  Watch now");
    const details = el("a",{class:"wah-details",href:"/universe/watch-"+item.slug+".html"},"Title details");
    const actions = el("div",{class:"wah-actions"}); actions.append(play,details);
    content.append(el("p",{class:"wah-kind"},item.kind),el("h2",{},item.title),el("p",{class:"wah-sub"},item.sub),el("p",{class:"wah-meta"},item.detail),el("p",{class:"wah-description"},item.description),actions,el("p",{class:"wah-credit"},item.artLabel));
    slide.append(img,content); track.append(slide); slides.push(slide);
    const thumb = el("button",{type:"button",class:"wah-thumb","aria-label":"Feature "+item.title,"aria-pressed":"false"});
    thumb.append(el("img",{src:"/universe/studio-front/"+item.art,alt:"",width:"96",height:"54",loading:"lazy",decoding:"async"}),el("span",{},item.title));
    strip.append(thumb); thumbs.push(thumb);
  }
  const previous = el("button",{type:"button",class:"wah-nav","aria-label":"Previous featured title"},"‹");
  const next = el("button",{type:"button",class:"wah-nav","aria-label":"Next featured title"},"›");
  const rotation = el("button",{type:"button",class:"wah-rotation","aria-pressed":"false"},"Auto-advance off");
  const status = el("span",{class:"wah-position",role:"status","aria-live":"polite"});
  const controls = el("div",{class:"wah-controls"}); controls.append(previous,status,next,rotation);
  root.append(heading,track,controls,strip);
  root.dataset.heroReady = "true";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let active=0, timer=null, auto=false, scrollTimer=null;
  function select(index) {
    active=index;
    thumbs.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===index)));
    slides.forEach((slide,i)=>{slide.dataset.active=String(i===index); slide.inert=i!==index;});
    status.textContent = (index+1)+" of "+featured.length;
  }
  function show(index,smooth=true) {
    const n=(index+slides.length)%slides.length;
    select(n);
    track.scrollTo({left:slides[n].offsetLeft-slides[0].offsetLeft,behavior:smooth&&!reduced.matches?"smooth":"instant"});
    // Scroll only the thumbnail strip (not the page or focus).
    const thumb=thumbs[n],left=thumb.offsetLeft-thumbs[0].offsetLeft;
    if(left<strip.scrollLeft || left+thumb.offsetWidth>strip.scrollLeft+strip.clientWidth) strip.scrollTo({left,behavior:"instant"});
  }
  function stop() {
    if(timer!==null) clearInterval(timer);
    timer=null; auto=false; rotation.setAttribute("aria-pressed","false"); rotation.textContent="Auto-advance off";
  }
  function start() {
    if(reduced.matches || document.hidden) return;
    stop(); auto=true; rotation.setAttribute("aria-pressed","true"); rotation.textContent="Pause auto-advance";
    timer=setInterval(()=>show(active+1),6000);
  }
  function manual(index) { stop(); show(index); }
  previous.addEventListener("click",()=>manual(active-1));
  next.addEventListener("click",()=>manual(active+1));
  thumbs.forEach((b,i)=>b.addEventListener("click",()=>manual(i)));
  rotation.addEventListener("click",()=>auto?stop():start());
  function motionPreference() { if(reduced.matches) stop(); rotation.disabled=reduced.matches; rotation.textContent=reduced.matches?"Reduced motion · auto off":auto?"Pause auto-advance":"Auto-advance off";}
  reduced.addEventListener?.("change",motionPreference); motionPreference();
  track.addEventListener("pointerdown",stop,{passive:true});
  track.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse")stop();},{passive:true});
  track.addEventListener("wheel",stop,{passive:true});
  root.addEventListener("focusin",e=>{if(e.target!==rotation) stop();});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
  track.addEventListener("keydown",e=>{
    if(e.target!==track) return;
    const offset={ArrowLeft:-1,ArrowRight:1}[e.key];
    if(offset){e.preventDefault();manual(active+offset);}
    else if(e.key==="Home"||e.key==="End"){e.preventDefault();manual(e.key==="Home"?0:slides.length-1);}
  });
  track.addEventListener("scroll",()=>{
    clearTimeout(scrollTimer);
    scrollTimer=setTimeout(()=>{
      const nearest=slides.reduce((best,s,i)=>Math.abs(s.offsetLeft-slides[0].offsetLeft-track.scrollLeft)<Math.abs(slides[best].offsetLeft-slides[0].offsetLeft-track.scrollLeft)?i:best,0);
      if(nearest!==active) select(nearest);
    },150);
  },{passive:true});
  window.addEventListener("resize",()=>show(active,false),{passive:true});
  select(0);
  // Auto-advance only visual cards on mobile; no media is loaded or played.
  if(matchMedia("(max-width: 767px)").matches&&!reduced.matches&&!document.hidden)start();
}
if(typeof document!=="undefined") mountHero(document.getElementById("watch-app-hero"));

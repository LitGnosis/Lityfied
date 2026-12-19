"use client";
import React, {useEffect,useId,useState} from "react";
import {resolve} from "../../public/universe/studio-front/stylized-media.js";
import "../styles/anime-filter.css";

/** Optional React entry point. Existing static homepage uses the same guarded resolver. */
export default function AnimeMediaFrame({assetKey,original,poster,alt="",kind="image",effect="paint",children}) {
  const [approved,setApproved]=useState(null);
  const filterId=useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const id="anime-"+filterId;
  const grade=kind==="image"&&!approved&&(effect==="paint"||effect==="ink");
  const [fxEnabled,setFxEnabled]=useState(false);
  useEffect(()=>{
    const control=new AbortController();
    setApproved(null);
    if(navigator.connection?.saveData||matchMedia("(prefers-reduced-data: reduce)").matches)return ()=>control.abort();
    const noMotion=matchMedia("(prefers-reduced-motion: reduce)"), forced=matchMedia("(forced-colors: active)");
    const update=()=>setFxEnabled(!noMotion.matches&&!forced.matches);
    update();
    noMotion.addEventListener("change",update);forced.addEventListener("change",update);
    fetch("/media/stylized/manifest.json",{signal:control.signal,credentials:"omit",mode:"same-origin",redirect:"error"})
      .then(r=>r.ok?r.json():null).then(m=>{if(!control.signal.aborted)setApproved(resolve(m,assetKey));}).catch(()=>{});
    return ()=>{control.abort();noMotion.removeEventListener("change",update);forced.removeEventListener("change",update);};
  },[assetKey]);
  const src=approved||original;
  if(kind==="video")return <video className="anime-frame-video" controls playsInline preload="none" poster={poster} src={src} onError={()=>{if(approved)setApproved(null);}}>{children}</video>;
  return <>
    {grade&&fxEnabled&&<svg className="anime-filter-defs" aria-hidden="true" focusable="false"><defs>
      <filter id={id} colorInterpolationFilters="sRGB" x="-6%" y="-6%" width="112%" height="112%">
        <feColorMatrix values="1.04 0 0 0 -.013  0 1.02 0 0 -.009  0 0 1.08 0 .005  0 0 0 1 0" result="grade"/>
        <feConvolveMatrix in="grade" order="3" kernelMatrix={effect==="ink"?"0 -0.11 0 -0.11 1.44 -0.11 0 -0.11 0":"0 -0.04 0 -0.04 1.16 -0.04 0 -0.04 0"} preserveAlpha="true" result="edge"/>
        <feGaussianBlur in="edge" stdDeviation="2.0" result="soft"/>
        <feComposite in="edge" in2="soft" operator="arithmetic" k1="0" k2=".96" k3=".04" k4="0"/>
      </filter>
    </defs></svg>}
    <img className="anime-frame-image" src={src} alt={alt} decoding="async" loading="lazy" style={grade&&fxEnabled?{filter:"url(#"+id+")"}:undefined} onError={()=>{if(approved)setApproved(null);}}/>
  </>;
}

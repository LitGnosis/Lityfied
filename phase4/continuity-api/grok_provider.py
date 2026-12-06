"""Audio-first Grok Lite adapter for the staged continuity service."""
import os, re, httpx
from decimal import Decimal
from dataclasses import dataclass

MODEL="grok-imagine-video-1.5-lite"
BASE="https://api.x.ai/v1"
@dataclass
class ProviderSpec:
    mode: str
    model: str
    payload: dict
    price: Decimal

def price_for(mode, duration):
    if mode not in ("text","character","start_frame") or not 1<=duration<=15:
        raise ValueError("Unsupported generation mode or duration")
    return Decimal("0.03")*duration+(Decimal("0.01") if mode!="text" else Decimal("0"))

def build(prompt,duration,character_urls,start_frame_url,location_count=0,style_count=0):
    if len(character_urls)>1 or (character_urls and start_frame_url):
        raise ValueError("Grok Lite accepts one starting image; combine references into a single approved scene frame first.")
    if not 1<=duration<=15: raise ValueError("Grok Lite supports 1–15 seconds")
    mode="character" if character_urls else "start_frame" if start_frame_url else "text"
    image=character_urls[0] if character_urls else start_frame_url
    payload={"model":MODEL,"prompt":prompt+"\nGenerate synchronized audible dialogue for scripted lines, matching lip movement, natural ambience and appropriate sound effects. Preserve the reference subject and camera direction.","duration":duration,"resolution":"720p","aspect_ratio":"16:9"}
    if image: payload["image"]={"url":image}
    return ProviderSpec(mode,MODEL,payload,price_for(mode,duration))

def headers():
    key=os.getenv("XAI_API_KEY","")
    if not key: raise RuntimeError("XAI_API_KEY is not configured")
    return {"Authorization":"Bearer "+key,"Content-Type":"application/json"}

async def submit(spec):
    if os.getenv("PROVIDER_SUBMISSIONS_ENABLED","false")!="true":
        raise RuntimeError("Paid generation disabled")
    async with httpx.AsyncClient(timeout=30,follow_redirects=False) as client:
        response=await client.post(BASE+"/videos/generations",headers=headers(),json=spec.payload)
        response.raise_for_status()
        task=response.json().get("request_id")
        if not task: raise RuntimeError("Provider did not confirm request ID")
        return task

async def poll(task_id):
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,128}",task_id):
        raise ValueError("Invalid request ID")
    async with httpx.AsyncClient(timeout=20,follow_redirects=False) as client:
        response=await client.get(BASE+"/videos/"+task_id,headers=headers())
        response.raise_for_status()
        data=response.json()
    status=data.get("status","")
    return {"task_status":{"pending":"PENDING","running":"RUNNING","done":"SUCCEEDED","failed":"FAILED","expired":"FAILED"}.get(status,"UNKNOWN"),"video_url":(data.get("video") or {}).get("url")}

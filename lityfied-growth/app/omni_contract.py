"""Deterministic capability routing and budgeted production recipes."""
from typing import Literal
from uuid import UUID
from pydantic import BaseModel,Field,model_validator
from app.director_styles import VisualStyle
from app.unified_contract import units

class RunBrief(BaseModel):
    request_id:UUID
    project_id:UUID
    project_revision:int=Field(ge=1)
    recipe:Literal['promo','creator_kit','research_pack']
    title:str=Field(min_length=1,max_length=90)
    prompt:str=Field(min_length=3,max_length=8000)
    visual_style:VisualStyle='live_action'
    seconds:Literal[5,10,15,20,25,30]=5
    music_seconds:Literal[15,30,60,120,180]=15
    soundtrack:bool=False
    rights:Literal[True]
    max_credits:int=Field(ge=1,le=10)

ROUTES={'script':'OpenAI text','photo':'OpenAI image','video':'OpenAI + fal audiovisual video + ElevenLabs + FFmpeg','music':'fal music','research':'OpenAI web research'}

def recipe_plan(b):
    base={'title':b.title,'prompt':b.prompt,'visual_style':b.visual_style,'seconds':5,'music':False,'instrumental':True,'narration':False,'parent_id':None,'project_id':str(b.project_id),'project_revision':b.project_revision,'source_image_id':None,'source_job_id':None,'voice_profile_id':None,'rights':True}
    tasks=[]
    def add(kind,label,direction,**kw):
        p=dict(base,kind=kind,title=b.title+' — '+label,prompt=direction+'\n\nCreative brief:\n'+b.prompt)
        p.update(kw)
        tasks.append({'kind':kind,'label':label,'engine':ROUTES[kind],'payload':p,'credits':units(p),'depends_on':len(tasks)-1 if tasks else None})
    if b.recipe=='promo':
        add('script','Campaign copy','Create an original short promotional script, a hook, product description and call to action. Do not invent product claims.')
        add('photo','Key visual','Create a compelling original campaign image. Match the preceding campaign copy.')
        add('video','Finished promo','Produce the campaign video. Reuse the key visual and approved campaign context.',seconds=b.seconds,narration=True,music=b.soundtrack)
    elif b.recipe=='creator_kit':
        add('script','Creative direction','Create a creative brief, visual concept, lyrics or theme and release caption.')
        add('photo','Cover artwork','Create original cover artwork aligned to the creative brief.')
        add('music','Original track','Create an original instrumental track aligned to the creative brief.',seconds=b.music_seconds)
    else:
        add('research','Source research','Research this public question. Return citations and distinguish fact from inference.')
        add('script','Written brief','Turn the preceding public research into a useful source-grounded brief, retaining citations and uncertainty.')
    return tasks

def quote_plan(b):
    tasks=recipe_plan(b)
    return {'tasks':[{'kind':t['kind'],'label':t['label'],'engine':t['engine'],'credits':t['credits'],'depends_on':t['depends_on']} for t in tasks],'credits':sum(t['credits'] for t in tasks)}

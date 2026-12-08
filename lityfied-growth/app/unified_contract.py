"""Pure workflow contracts. No network, database or provider billing."""
from typing import Literal
from uuid import UUID
from pydantic import BaseModel,Field,model_validator
from app.director_styles import VisualStyle

Kind=Literal['chat','script','code','photo','photo_edit','voice','music','video','research','office']
class Brief(BaseModel):
    request_id:UUID
    kind:Kind
    title:str=Field(min_length=1,max_length=120)
    prompt:str=Field(min_length=3,max_length=12000)
    visual_style:VisualStyle='live_action'
    seconds:int=Field(default=15,ge=5,le=180)
    music:bool=False
    instrumental:bool=True
    narration:bool=True
    auto_captions:bool|None=None
    parent_id:UUID|None=None
    project_id:UUID|None=None
    project_revision:int|None=Field(default=None,ge=1)
    source_image_id:UUID|None=None
    source_job_id:UUID|None=None
    voice_profile_id:UUID|None=None
    office_format:Literal['docx','xlsx','pptx','pdf']|None=None
    max_credits:int=Field(ge=1,le=10)
    rights:Literal[True]
    @model_validator(mode='after')
    def valid(self):
        if self.auto_captions and self.kind!='video':raise ValueError('Automatic captions require video')
        if (self.kind=='office')!=(self.office_format is not None):raise ValueError('Select an office output format only for office tasks')
        if (self.project_id is None)!=(self.project_revision is None):raise ValueError('Project revision required')
        if self.voice_profile_id and not (self.kind=='voice' or (self.kind=='video' and self.narration)):raise ValueError('Custom voice requires narration')
        if self.source_image_id and self.source_job_id:raise ValueError('Select one source image')
        if self.source_image_id or self.source_job_id:
            if not self.project_id or self.kind not in ('photo_edit','video'):raise ValueError('Source image requires project and image edit or video')
        if self.kind=='photo_edit' and not (self.source_image_id or self.source_job_id):raise ValueError('Select an image to edit')
        if self.kind=='video' and self.seconds not in (5,10,15,20,25,30):
            raise ValueError('Video pilot supports 5 to 30 seconds in 5-second increments')
        if self.kind=='music' and not 15<=self.seconds<=180:
            raise ValueError('Music pilot supports 15 to 180 seconds')
        if self.kind=='voice' and len(self.prompt)>4000:
            raise ValueError('Voice pilot supports up to 4000 characters')
        if self.parent_id and self.kind!='chat':
            raise ValueError('Conversation history is for chat only')
        if self.kind not in ('video','music') and self.music:
            raise ValueError('Music is a video option or standalone workflow')
        return self

def units(p):
    kind=p['kind']
    if kind in ('chat','script','code'):return 1
    if kind in ('research','office'):return 2
    if kind=='photo':return 2
    if kind=='photo_edit':return 3
    if kind=='voice':return max(1,(len(p['prompt'])+499)//500)
    if kind=='music':return max(2,(p['seconds']+29)//30+1)
    return p['seconds']//5+2+int(p['narration'])+int(p['music'])+int(bool(p.get('auto_captions')))

def keys(kind):
    return {
      'chat':('OPENAI_API_KEY','OPENAI_MODEL'),
      'script':('OPENAI_API_KEY','OPENAI_MODEL'),
      'code':('OPENAI_API_KEY','OPENAI_MODEL'),
      'research':('OPENAI_API_KEY','OPENAI_MODEL'),
      'office':('OPENAI_API_KEY','OPENAI_MODEL'),
      'photo_edit':('OPENAI_API_KEY','OPENAI_MODEL','OPENAI_IMAGE_MODEL','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),
      'photo':('OPENAI_API_KEY','OPENAI_MODEL','OPENAI_IMAGE_MODEL','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),
      'voice':('OPENAI_API_KEY','OPENAI_MODEL','ELEVENLABS_API_KEY','CREATIVE_STOCK_VOICE_ID','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),
      'music':('OPENAI_API_KEY','OPENAI_MODEL','FAL_KEY','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),
      'video':('OPENAI_API_KEY','OPENAI_MODEL','OPENAI_IMAGE_MODEL','FAL_KEY','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY')
    }[kind]

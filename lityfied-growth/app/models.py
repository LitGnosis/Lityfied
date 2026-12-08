from pydantic import BaseModel, Field, EmailStr, field_validator
from typing import Literal
from uuid import UUID

class Media(BaseModel):
    image: str = Field(default='',max_length=2048)
    video: str = Field(default='',max_length=2048)
    alt: str = Field(default='',max_length=180)

class Page(BaseModel):
    headline: str = Field(min_length=1,max_length=100)
    description: str = Field(min_length=1,max_length=800)
    cta: str = Field(default='Request information',max_length=50)
    business: str = Field(min_length=1,max_length=100)
    privacy_url: str = Field(default='',max_length=2048)
    media: Media = Field(default_factory=Media)

class PageCreate(Page):
    slug: str = Field(pattern=r'^[a-z0-9][a-z0-9-]{2,62}$')

class Lead(BaseModel):
    request_id: UUID
    name: str = Field(min_length=1,max_length=100)
    email: EmailStr
    phone: str = Field(default='',pattern=r'^(\+[1-9][0-9]{7,14})?$',max_length=16)
    message: str = Field(default='',max_length=2000)
    email_opt_in: bool = False
    sms_opt_in: bool = False
    website: str = Field(default='',max_length=200)

class Offer(BaseModel):
    business: str = Field(min_length=1,max_length=100)
    offer: str = Field(min_length=1,max_length=1200)
    audience: str = Field(min_length=1,max_length=500)
    tone: str = Field(default='clear and professional',max_length=100)
    ai: bool = False

class Step(BaseModel):
    channel: Literal['email','sms']
    delay_hours: int = Field(ge=0,le=720)
    subject: str = Field(max_length=120)
    body: str = Field(min_length=1,max_length=1500)

class CampaignContent(BaseModel):
    headline: str = Field(min_length=1,max_length=100)
    description: str = Field(min_length=1,max_length=800)
    cta: str = Field(min_length=1,max_length=50)
    hooks: list[str] = Field(min_length=1,max_length=8)
    steps: list[Step] = Field(min_length=1,max_length=8)

class LeadUpdate(BaseModel):
    status: Literal['new','contacted','qualified','won','lost']
    value_cents: int = Field(default=0,ge=0,le=1000000000)

class HookCreate(BaseModel):
    url: str = Field(max_length=2048)

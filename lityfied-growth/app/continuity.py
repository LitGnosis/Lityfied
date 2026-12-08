"""Deterministic, no-provider-cost screenplay preproduction and reference selection."""
import re
from pydantic import BaseModel, Field, field_validator

HEADING = re.compile(r'^\s*(?:\d+\s+)?(?:INT\.?\s*/\s*EXT\.?|EXT\.?\s*/\s*INT\.?|INT\./EXT\.|I/E\.?|INT\.|EXT\.|EST\.)\s*.+$', re.I)

class Character(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    appearance: str = Field(min_length=1, max_length=600)
    wardrobe: str = Field(default='', max_length=400)
    voice: str = Field(default='', max_length=300)

class Location(BaseModel):
    name: str = Field(min_length=1,max_length=100)
    description: str = Field(min_length=1,max_length=600)

class StoryBible(BaseModel):
    characters: list[Character] = Field(default_factory=list,max_length=24)
    locations: list[Location] = Field(default_factory=list,max_length=24)
    story_arc: str = Field(default='',max_length=4000)
    visual_rules: str = Field(default='',max_length=2000)
    @field_validator('characters','locations')
    @classmethod
    def unique_names(cls, values):
        keys=[x.name.strip().casefold() for x in values]
        if any(not x for x in keys) or len(keys)!=len(set(keys)):
            raise ValueError('Names must be unique and nonblank')
        return values


def parse_scenes(script):
    scenes=[]; heading='OPENING'; lines=[]
    for line in script.splitlines():
        if HEADING.match(line):
            if any(x.strip() for x in lines): scenes.append((heading,'\n'.join(lines).strip()))
            heading=line.strip()[:200]; lines=[]
        else: lines.append(line)
    if any(x.strip() for x in lines): scenes.append((heading,'\n'.join(lines).strip()))
    if not scenes: raise ValueError('Screenplay has no scene content')
    return scenes


def matches(name,text):
    return bool(re.search(r'(?<!\w)'+re.escape(name.strip())+r'(?!\w)',text,re.I))


def build_plan(script,durations,bible):
    scenes=parse_scenes(script); n=len(durations)
    if not n or any(x<=0 for x in durations): raise ValueError('Invalid clip durations')
    if len(scenes)>n: raise ValueError('More screenplay scenes than generated clips; increase duration or shorten the screenplay')
    # Each scene gets at least one clip. Distribute remaining clips by word count using largest remainders.
    weights=[max(1,len(t.split())) for _,t in scenes]; total=sum(weights); extra=n-len(scenes)
    counts=[1+extra*w//total for w in weights]
    for i in sorted(range(len(scenes)),key=lambda j:(-(extra*weights[j]%total),j))[:n-sum(counts)]: counts[i]+=1
    result=[]; ordinal=0
    for scene_no,((heading,text),count) in enumerate(zip(scenes,counts),1):
        # Keep original whitespace and dialogue formatting inside each allocated excerpt.
        words=list(re.finditer(r"\S+",text)); cast=[x.name for x in bible.characters if matches(x.name,text)]
        locations=[x.name for x in bible.locations if matches(x.name,heading+' '+text)]
        for part in range(count):
            a=part*len(words)//count; b=(part+1)*len(words)//count
            excerpt=text[words[a].start():words[b-1].end()] if b>a else 'Continue the established action without adding unrelated dialogue.'
            result.append({'ordinal':ordinal,'scene_no':scene_no,'scene_heading':heading,'excerpt':excerpt,'cast_names':cast,'location_names':locations,'duration_seconds':durations[ordinal]})
            ordinal+=1
    return result


def reference_ordinals(shot,previous,limit=3):
    """Only trusted prior shot rows, no external customer URLs. Prefer earliest visual anchor in same scene, then shared cast/location."""
    cast=set(shot.get('cast_names') or []); loc=set(shot.get('location_names') or [])
    ranked=[]
    for p in previous:
        if p['ordinal']>=shot['ordinal']: continue
        same=bool(shot.get('scene_no') and p.get('scene_no')==shot['scene_no'])
        common=len(cast & set(p.get('cast_names') or [])); commonloc=len(loc & set(p.get('location_names') or []))
        if same or common or commonloc:
            ranked.append((not same,-common,-commonloc,p['ordinal']))
    return [x[-1] for x in sorted(ranked)[:limit]]


def shot_context(film,shot):
    b=film.get('story_bible') or {}; cast=set(shot.get('cast_names') or []); loc=set(shot.get('location_names') or [])
    return {'story_arc':b.get('story_arc',''),'visual_rules':b.get('visual_rules',''),
            'characters':[x for x in b.get('characters',[]) if x['name'] in cast],
            'locations':[x for x in b.get('locations',[]) if x['name'] in loc],
            'scene_heading':shot.get('scene_heading',''),'scene_no':shot.get('scene_no')}

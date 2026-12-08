import pytest
from app.continuity import StoryBible,build_plan,parse_scenes,reference_ordinals,shot_context
SCRIPT='INT. LAB - NIGHT\nMAYA\nThe device works.\nEXT. BRIDGE - DAY\nMAYA and JO cross the bridge.\nINT. LAB - NIGHT\nMAYA returns.'
BIBLE=StoryBible.model_validate({'characters':[{'name':'MAYA','appearance':'short black hair','wardrobe':'blue coat'},{'name':'JO','appearance':'tall, gray hair'}],'locations':[{'name':'LAB','description':'white walls'},{'name':'BRIDGE','description':'red steel'}],'story_arc':'Find the device and return safely'})
def test_feature_length_and_scene_order():
    shots=build_plan(SCRIPT,[15]*480,BIBLE)
    assert len(shots)==480 and sum(s['duration_seconds'] for s in shots)==7200
    assert [s['ordinal'] for s in shots]==list(range(480))
    assert [s['scene_no'] for s in shots]==sorted(s['scene_no'] for s in shots)
    assert {s['scene_no'] for s in shots}=={1,2,3}
    assert 'JO' not in shots[0]['cast_names']
    assert 'LAB' in shots[-1]['location_names']
    assert len(reference_ordinals(shots[-1],shots[:-1]))<=3
def test_scene_order_and_screenplay_format():
    assert len(parse_scenes(SCRIPT))==3
    shots=build_plan(SCRIPT,[15,15,5],BIBLE)
    assert shots[0]['excerpt']=='MAYA\nThe device works.'
    assert shots[1]['cast_names']==['MAYA','JO']
    assert shots[2]['location_names']==['LAB']
    assert reference_ordinals(shots[2],shots[:2])==[0,1]
    ctx=shot_context({'story_bible':BIBLE.model_dump()},shots[0])
    assert [c['name'] for c in ctx['characters']]==['MAYA']
    assert ctx['locations'][0]['description']=='white walls'
def test_bad_input_and_short_preview():
    with pytest.raises(ValueError):build_plan(SCRIPT,[5],BIBLE)
    with pytest.raises(ValueError):build_plan('  ',[15],BIBLE)
    assert build_plan('A tiny story.',[5,5],StoryBible())[0]['scene_no']==1
    with pytest.raises(ValueError):StoryBible.model_validate({'characters':[{'name':'A','appearance':'x'},{'name':' a ','appearance':'y'}]})

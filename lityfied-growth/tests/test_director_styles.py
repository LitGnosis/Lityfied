from app.director_styles import snapshot,style_text,STYLES

def test_scoped_direction_and_latest_style():
    c=[{'revision':1,'scene_no':None,'instruction':'warmer light','visual_style':'cartoon'},
       {'revision':2,'scene_no':2,'instruction':'keep the blue coat','visual_style':'3d_animation'},
       {'revision':3,'scene_no':1,'instruction':'more fog','visual_style':None}]
    one=snapshot('cinematic',1,c);two=snapshot('cinematic',2,c)
    assert one['revisions']==[1,3] and one['notes']==['warmer light','more fog']
    assert two['revisions']==[1,2] and two['style']==STYLES['3d_animation']
    assert 'cartoon' in one['style']
def test_original_style_and_empty_notes():
    assert snapshot('custom noir',3,[])=={'revisions':[],'notes':[],'style':'custom noir'}
    assert 'Photorealistic' in style_text('Cinematic','live_action')

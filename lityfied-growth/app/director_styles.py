"""Visual direction presets, not claims of physical 3D scene rendering."""
from typing import Literal

VisualStyle=Literal['custom','sketch','cartoon','anime','3d_animation','claymation','live_action','documentary']
STYLES={
 'custom':'',
 'sketch':'Hand-drawn graphite or ink sketch animation. Expressive linework, paper texture, consistent line weight and restrained shading.',
 'cartoon':'Original 2D cartoon animation, clean silhouettes, deliberate linework, coherent flat color palette, consistent character model sheets.',
 'anime':'Original 2D anime-inspired animation, expressive poses, clean line art, controlled color and character designs; no named franchise imitation.',
 '3d_animation':'Cinematic computer-generated 3D animation appearance, consistent stylized geometry, physically plausible materials, lighting and spatial continuity.',
 'claymation':'Stop-motion clay animation appearance, tactile miniature sets, sculpted characters and consistent materials.',
 'live_action':'Photorealistic live-action-style cinema, natural anatomy, practical lighting, coherent lens and camera behavior, realistic environments.',
 'documentary':'Photorealistic documentary-style footage with natural lighting, grounded camera movement and observational framing; fictional reconstruction, not evidence.'
}
def style_text(base,preset):
    return (base.strip()+'\n'+STYLES[preset]).strip()

def snapshot(base,scene,commands):
    """Immutable per-shot view of ordered instructions. Last matching style wins."""
    notes=[];style='custom';ids=[]
    for c in commands:
        if c['scene_no'] is not None and c['scene_no']!=scene:continue
        ids.append(c['revision'])
        if c.get('instruction'):notes.append(c['instruction'])
        if c.get('visual_style'):style=c['visual_style']
    return {'revisions':ids,'notes':notes,'style':style_text(base,style) if style=='custom' else style_text('',style)}

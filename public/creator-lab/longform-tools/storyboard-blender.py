"""Blender 4.3+ deterministic VSE storyboard. Still-image hold cuts, NOT AI animation."""
import argparse, json, sys
from pathlib import Path
import bpy

# Palette/style cards are design labels, not inferred artwork.
LOOKS={
'3d-cartoon':((.06,.10,.16),(.96,.81,.35,1)),
'anime':((.08,.04,.13),(.74,.61,1,1)),
'motion-comic':((.055,.055,.06),(.91,.79,.55,1)),
'documentary':((.05,.08,.08),(.79,.94,.91,1)),
'2d_cartoon':((.07,.10,.15),(.92,.79,.43,1)),
'3d_cinematic':((.06,.10,.16),(.96,.81,.35,1)),
'photorealistic':((.05,.08,.08),(.79,.94,.91,1)),
}
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('pack',type=Path);ap.add_argument('out',type=Path)
    ap.add_argument('--lang',choices=('en','es','pt','fr','hi','ar'),default='en')
    ap.add_argument('--sample',action='store_true',help='render a PNG of timeline first frame')
    ap.add_argument('--preview',action='store_true',help='small 640x360 24fps MP4 preview; otherwise project is 1080p')
    a=ap.parse_args(sys.argv[sys.argv.index('--')+1:]);root=a.pack.resolve(strict=True)
    p=json.loads((root/'plan.json').read_text('utf-8'))
    if p.get('schema')!='lityfied-storyboard-v1' or p.get('fps')!=24: raise ValueError('use convert.py')
    if a.out.is_symlink() or any(q.is_symlink() for q in a.out.parents) or set(a.out.resolve().parts)&{'public','static','.git','node_modules'} or any(((q/'.git').is_file() or (q/'.git'/'HEAD').is_file()) for q in a.out.resolve().parents): raise ValueError('choose private non-symlink output outside repository')
    if a.out.exists() or a.out.suffix!='.blend': raise ValueError('output requires new .blend file')
    if (a.sample and a.out.with_suffix('.png').exists()) or (a.preview and a.out.with_suffix('.mp4').exists()): raise ValueError('preview output exists')
    scene=bpy.context.scene
    # Fresh factory startup only; purge standard default scene objects.
    if not bpy.app.background: raise RuntimeError('background factory startup only')
    if bpy.data.filepath: raise RuntimeError('refusing to modify an existing Blender scene')
    for obj in list(scene.objects): bpy.data.objects.remove(obj,do_unlink=True)
    scene.frame_start=1;scene.frame_end=p['duration_frames'];scene.render.fps=24
    scene.render.resolution_x=640 if a.preview else 1920;scene.render.resolution_y=360 if a.preview else 1080
    scene.render.resolution_percentage=100
    scene.render.engine='BLENDER_EEVEE_NEXT'
    scene.view_settings.view_transform='Standard'
    scene.render.image_settings.color_mode='RGB'
    seq=scene.sequence_editor_create().sequences
    bg,accent=LOOKS[p['style']]
    def safe_asset(rel):
        q=root/rel
        if q.is_symlink() or any(x.is_symlink() for x in q.parents): raise ValueError('symlink assets forbidden')
        x=q.resolve(strict=True)
        if not x.is_relative_to(root/'assets') or not x.is_file(): raise ValueError('asset escapes pack')
        return x
    def tx(name,val,ch,aa,bb,xy,size,color):
        t=seq.new_effect(name=name,type='TEXT',channel=ch,frame_start=aa,frame_end=bb)
        t.text=val;t.font_size=size;t.color=color;t.location=xy;t.align_x='CENTER';t.align_y='CENTER'
        t.wrap_width=.85
        return t
    for shot in p['shots']:
        aa=shot['start_frame']+1;bb=shot['end_frame']+1;sid=shot['id']
        col=seq.new_effect(name=sid+' background',type='COLOR',channel=1,frame_start=aa,frame_end=bb);col.color=bg
        if shot.get('image'):
            x=safe_asset(shot['image'])
            st=seq.new_image(name=sid+' supplied artwork',filepath=str(x),channel=2,frame_start=aa,fit_method='FIT')
            st.frame_final_duration=bb-aa
        else:
            tx(sid+' title','STORYBOARD PROXY • '+sid,2,aa,bb,(.5,.63),38,accent)
            tx(sid+' action',shot['action'] or 'Awaiting approved artwork',3,aa,bb,(.5,.46),28,(1,1,1,1))
            tx(sid+' camera',shot['camera'] or 'Editorial hold',4,aa,bb,(.5,.26),22,(.82,.82,.82,1))
        mark=scene.timeline_markers.new(sid,frame=aa)
    if p['audio'].get(a.lang):
        sound=seq.new_sound('Supplied full timeline voice '+a.lang,str(safe_asset(p['audio'][a.lang])),channel=5,frame_start=1)
        sound.frame_final_duration=scene.frame_end
    scene['production_status']='Deterministic storyboard, no motion synthesis. Captions external; selected supplied voice only.'
    scene['language']=a.lang
    scene['external_captions']=str(root/f'captions-{a.lang}.srt') if (root/f'captions-{a.lang}.srt').exists() else 'Missing'
    scene.frame_set(1)
    if a.preview:
        scene.render.image_settings.file_format='FFMPEG';scene.render.ffmpeg.format='MPEG4';scene.render.ffmpeg.codec='H264';scene.render.ffmpeg.audio_codec='AAC'
        scene.render.filepath=str(a.out.with_suffix('.mp4'))
    else:
        scene.render.image_settings.file_format='PNG';scene.render.filepath=str(a.out.parent/'frame_')
    bpy.ops.wm.save_as_mainfile(filepath=str(a.out.resolve()),compress=True)
    if a.sample:
        scene.render.image_settings.file_format='PNG';scene.render.filepath=str(a.out.with_suffix('.png').resolve());bpy.ops.render.render(write_still=True)
    if a.preview:
        scene.frame_end=min(scene.frame_end,360)
        scene.render.image_settings.file_format='FFMPEG';scene.render.filepath=str(a.out.with_suffix('.mp4').resolve());bpy.ops.render.render(animation=True)
    print('Generated',len(p['shots']),'shots',p['duration_frames'],'project frames',a.lang,'; preview max 360 frames')
if __name__=='__main__':main()

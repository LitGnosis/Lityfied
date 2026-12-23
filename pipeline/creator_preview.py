#!/usr/bin/env python3
"""Private local Creator Preview: idea -> editable beats -> synthetic voice -> captioned MP4.

This is a deterministic production assistant, not a hosted AI text-to-video service.
It delegates narration to the project's reviewed, digest-checked offline voice runner.
No uploads, server, external API, or API key are involved.
"""
from __future__ import annotations

import argparse
from html import escape
import json
import math
from pathlib import Path
import shutil
import subprocess
import sys
import wave

from generate_voice_and_art import (
    ROOT, check, plain, private_output, voice_command, write_json, review_manifest,
)


def draft(title, idea, action):
    title = plain(title, 'title', 80)
    idea = plain(idea, 'idea', 160)
    action = plain(action, 'closing action', 120)
    return {
        'title': title,
        'beats': [
            {'heading': 'THE IDEA', 'text': idea},
            {'heading': 'WHY IT MATTERS', 'text': 'Pause for a moment. What changes if you approach this idea with intention?'},
            {'heading': 'YOUR NEXT STEP', 'text': action},
        ],
        'note': 'Editable template-generated draft. Review wording before generating narration.',
    }


def validate(doc):
    check(isinstance(doc, dict), 'Script must be an object.')
    title = ' '.join(plain(doc.get('title'), 'title', 80).split())
    beats = doc.get('beats')
    check(isinstance(beats, list) and 1 <= len(beats) <= 6, 'Use one to six beats.')
    rows = []
    for beat in beats:
        check(isinstance(beat, dict), 'Invalid beat.')
        heading = ' '.join(plain(beat.get('heading'), 'heading', 40).split())
        text = ' '.join(plain(beat.get('text'), 'spoken text', 180).split())
        rows.append({'heading': heading, 'text': text})
    return {'title': title, 'beats': rows}


def target_path(raw):
    target = Path(raw).expanduser()
    check(not target.is_symlink(), 'Do not use an output symlink.')
    target = target.resolve()
    check(ROOT.resolve() not in (target, *target.parents), 'Choose an output directory outside the repository.')
    check('public' not in {part.lower() for part in target.parts}, 'Output must remain outside public/.')
    check(not target.exists(), 'Output must be a fresh directory.')
    return target


def card(target, title, row, index, count, font_path):
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new('RGB', (1280, 720), '#0e0c18')
    d = ImageDraw.Draw(im)
    for i in range(0, 720, 4):
        t = i / 720
        d.rectangle((0, i, 1280, i+3), fill=(int(16+17*t), int(14+9*t), int(34+16*t)))
    d.rounded_rectangle((44, 44, 1236, 676), radius=21, outline='#9173bd', width=2)
    d.rectangle((76, 82, 156, 90), fill='#f5d58b')
    def ft(size): return ImageFont.truetype(font_path, size)
    def width(text, font): return d.textlength(text, font=font)
    def lines(text, font, max_width):
        out, line = [], ''
        for word in text.split():
            probe = (line + ' ' + word).strip()
            if width(probe, font) <= max_width:
                line = probe
            else:
                if line: out.append(line)
                line = ''
                for ch in word:
                    if line and width(line + ch, font) > max_width:
                        out.append(line); line = ch
                    else:
                        line += ch
        if line: out.append(line)
        return out
    d.text((76, 100), 'LITYFIED  /  PRIVATE CREATOR PREVIEW', font=ft(22), fill='#cfb8f1')
    title_font = ft(38)
    for i, line in enumerate(lines(title, title_font, 1120)):
        d.text((76, 151+i*50), line, font=title_font, fill='#f5d58b')
    d.text((76, 265), row['heading'], font=ft(28), fill='#c5a7ef')
    for size in (43, 40, 36, 32):
        font = ft(size); body = lines(row['text'], font, 1080)
        if len(body) * (size + 10) <= 250:
            break
    check(len(body) * (size + 10) <= 250, 'Text is too long for a readable preview card.')
    for i, line in enumerate(body):
        d.text((76, 318+i*(size+10)), line, font=font, fill='#f8f4fc')
    d.text((76, 626), f'{index:02d} / {count:02d}   •   SYNTHETIC VOICE REVIEW', font=ft(20), fill='#c5a7ef')
    im.save(target)


def run(args):
    target = target_path(args.output)
    if args.script:
        source = Path(args.script).expanduser().resolve(strict=True)
        check(source.is_file() and source.stat().st_size <= 40000, 'Script must be a small local JSON file.')
        doc = validate(json.loads(source.read_text(encoding='utf8')))
        note = 'Owner-supplied editable script.'
    else:
        doc = validate(draft(args.title, args.idea, args.action))
        note = 'Template-generated draft. Not LLM-generated; verify narration and wording.'
    if args.draft_only:
        with private_output(target, 'creator-draft') as stage:
            write_json(stage/'script.json', {**doc, 'note': note})
        return
    check(args.review_only, 'Pass --review-only to confirm private synthetic-voice review.')
    for key in ('model', 'voices', 'rights'):
        check(getattr(args, key), 'Missing local reviewed --' + key)
    check(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'Local FFmpeg and FFprobe are required.')
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError as ex:
        raise ValueError('Pillow must be installed in the same local renderer environment.') from ex
    font_path = Path(args.font).expanduser().resolve(strict=True)
    check(font_path.is_file(), 'A local font file is required.')
    ff = ['ffmpeg','-nostdin','-xerror','-hide_banner','-v','error','-protocol_whitelist','file,pipe']
    with private_output(target, 'creator-preview') as stage:
        write_json(stage/'script.json', {**doc, 'note': note})
        narration = {'episode':'creator-preview','source_receipt':'Local synthetic preview only; no commercial release asserted.',
            'lines':[{'id':f'beat-{i:02}','voice':args.voice,'language':'en-us','text':b['text'],'speed':1.0}
                for i,b in enumerate(doc['beats'],1)]}
        write_json(stage/'narration-input.json', narration)
        voice_command(argparse.Namespace(script=str(stage/'narration-input.json'), backend='kokoro',
            model=args.model, voices=args.voices, config=None, rights=args.rights,
            format='wav', output=str(stage/'narration')))
        duration = 0.0
        entries = []
        for i, row in enumerate(doc['beats'],1):
            voice = stage/'narration'/f'beat-{i:02}.wav'
            with wave.open(str(voice),'rb') as w: seconds = w.getnframes()/w.getframerate()
            span = math.ceil((seconds + .35) * 24) / 24
            png = stage/f'card-{i:02}.png'
            card(png, doc['title'], row, i, len(doc['beats']), str(font_path))
            name = f'clip-{i:02}.mp4'
            subprocess.run(ff + ['-loop','1','-framerate','24','-i',str(png),'-i',str(voice),
                '-t',f'{span:.6f}','-vf','format=yuv420p','-af','apad','-map','0:v:0','-map','1:a:0',
                '-c:v','libx264','-preset','fast','-threads','2','-c:a','aac','-ar','48000','-ac','1',
                '-movflags','+faststart','-map_metadata','-1',str(stage/name)],check=True, timeout=180)
            entries.append((name,duration,duration+span,row['text']))
            duration += span
        result = stage/'creator-preview.mp4'
        # Decode and join the timestamp-normalized streams. Copy-concat of AAC
        # packets can fail at encoder-delay boundaries with non-monotonic DTS.
        inputs = [value for name,_,_,_ in entries for value in ('-i',str(stage/name))]
        stems = ';'.join(f'[{i}:v]setpts=PTS-STARTPTS[v{i}];[{i}:a]asetpts=PTS-STARTPTS[a{i}]'
                         for i in range(len(entries)))
        mix = ''.join(f'[v{i}][a{i}]' for i in range(len(entries)))
        joined = stems + ';' + mix + f'concat=n={len(entries)}:v=1:a=1[v][a]'
        subprocess.run(ff + inputs + ['-filter_complex_threads','2','-filter_complex',joined,
            '-map','[v]','-map','[a]','-r','24','-c:v','libx264','-preset','fast','-threads','2',
            '-c:a','aac','-ar','48000','-ac','1','-movflags','+faststart',str(result)],check=True,timeout=180)
        subprocess.run(ff + ['-i',str(result),'-map','0:v:0','-map','0:a:0','-f','null','-'],check=True, timeout=120)
        evidence = json.loads(subprocess.check_output(['ffprobe','-v','error','-protocol_whitelist','file,pipe',
            '-show_streams','-show_format','-of','json',str(result)],timeout=45))
        video = next(s for s in evidence['streams'] if s['codec_type']=='video')
        audio = next(s for s in evidence['streams'] if s['codec_type']=='audio')
        actual = float(evidence['format']['duration'])
        check(video['codec_name']=='h264' and (video['width'],video['height'])==(1280,720)
              and audio['codec_name']=='aac' and abs(actual-duration)<.35,'Export did not match the timeline.')
        def stamp(t):
            ms = round(t*1000)
            return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}'
        (stage/'captions.vtt').write_text('WEBVTT\n\n'+''.join(
            f'{stamp(a)} --> {stamp(b)}\n{escape(text,quote=False)}\n\n' for _,a,b,text in entries),encoding='utf8')
        # Intermediate rendered files stay inside this private directory; no publication happens.
        review_manifest(stage, 'creator-preview', duration_seconds=actual,
            format='1280x720 H.264 / AAC, 24fps', narrative_source=note,
            status_note='PRIVATE REVIEW ONLY; visual and synthetic voice review, rights and publication approvals still required.')


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--idea'); p.add_argument('--title'); p.add_argument('--action')
    p.add_argument('--script',help='Editable local draft JSON instead of template inputs')
    p.add_argument('--output',required=True,help='Fresh private directory outside this repository')
    p.add_argument('--draft-only',action='store_true')
    p.add_argument('--review-only',action='store_true')
    p.add_argument('--model'); p.add_argument('--voices'); p.add_argument('--rights')
    p.add_argument('--voice',default='am_michael')
    p.add_argument('--font',default='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
    try:
        run(p.parse_args())
    except (OSError,ValueError,RuntimeError,subprocess.SubprocessError,StopIteration,KeyError,TypeError) as ex:
        print('Preview not generated:',ex,file=sys.stderr);return 1
    return 0


if __name__=='__main__':
    raise SystemExit(main())

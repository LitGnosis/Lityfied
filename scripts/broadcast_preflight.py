#!/usr/bin/env python3
"""Offline technical preflight for Kronos TV's preferred delivery profile.
Does not upload files, authorize rights, or claim broadcaster acceptance.
Usage: python broadcast_preflight.py master.mp4 --captions captions.srt --artwork poster.png
"""
import argparse, json, pathlib, re, subprocess, sys

def probe(path):
    p = subprocess.run(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)],capture_output=True,text=True,timeout=30,check=True)
    return json.loads(p.stdout)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('master',type=pathlib.Path);p.add_argument('--captions',type=pathlib.Path,required=True);p.add_argument('--artwork',type=pathlib.Path,required=True)
    args=p.parse_args();checks={};details={}
    try:
        d=probe(args.master);v=next((s for s in d['streams'] if s['codec_type']=='video' and not s.get('disposition',{}).get('attached_pic')),{});a=next((s for s in d['streams'] if s['codec_type']=='audio'),{});w,h=v.get('width',0),v.get('height',0);duration=float(d['format'].get('duration',0))
        checks.update(mp4=args.master.suffix.lower()=='.mp4' and 'mp4' in d['format'].get('format_name','').split(','),h264=v.get('codec_name')=='h264',resolution=w>=1920 and h>=1080,aspect_16_9=h>0 and abs(w/h-16/9)<.01 and v.get('sample_aspect_ratio','1:1') in ('1:1','N/A'),aac_stereo=a.get('codec_name')=='aac' and a.get('channels')==2,positive_duration=duration>0)
        details.update(width=w,height=h,duration_seconds=duration)
        c=args.captions.read_text(encoding='utf-8-sig');pattern=r'(?:(\d{2,}):)?(\d{2}):(\d{2})[,.](\d{3})';matches=re.findall(pattern+r'\s+-->\s+'+pattern,c)
        def seconds(t):return int(t[0] or 0)*3600+int(t[1])*60+int(t[2])+int(t[3])/1000
        intervals=[(seconds(m[:4]),seconds(m[4:])) for m in matches]
        checks['caption_format']=args.captions.suffix.lower() in ('.srt','.vtt') and bool(intervals) and (args.captions.suffix.lower()!='.vtt' or c.startswith('WEBVTT'))
        checks['caption_timing']=bool(intervals) and all(0<=s<e<=duration+.5 for s,e in intervals) and all(intervals[i][0]>=intervals[i-1][0] for i in range(1,len(intervals)))
        art=probe(args.artwork);im=next((s for s in art['streams'] if s['codec_type']=='video'),{});checks['artwork_format']=args.artwork.suffix.lower() in ('.png','.jpg','.jpeg') and im.get('codec_name') in ('png','mjpeg');checks['artwork_resolution']=im.get('width')==1920 and im.get('height')==1080
        details['caption_cues']=len(intervals)
    except (OSError,ValueError,KeyError,subprocess.SubprocessError) as e:
        checks['inputs_readable']=False;details['error']=str(e)
    passed=bool(checks) and all(checks.values());print(json.dumps({'preferred_profile_pass':passed,'checks':checks,'details':details,'manual_review':['Full playback and audio loudness','Caption accuracy and accessibility','Underlying rights and AI-tool provenance','Signed agreement and secure delivery approval']},indent=2));return 0 if passed else 1
if __name__=='__main__':sys.exit(main())

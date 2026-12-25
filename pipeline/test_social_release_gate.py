"""Offline regression tests. Creates only synthetic diagnostic assets; no publication."""
import tempfile,subprocess,sys,json,pathlib,os,hashlib
P=pathlib.Path;HERE=P(__file__).resolve().parent;G=HERE/'social_release_gate.py'
MODEL=P(os.environ['LG_SOCIAL_ASR_MODEL'])
def cmd(args):subprocess.run(args,check=True,capture_output=True)
def ff(*args):cmd(['ffmpeg','-hide_banner','-v','error','-nostdin','-y',*map(str,args)])
def run(a,code):
 x=subprocess.run([sys.executable,str(G),*map(str,a)],capture_output=True,text=True);assert x.returncode==code,(a,x.returncode,x.stdout,x.stderr);return x
def audit(root,name,media,expected=2,extra=()):
 rpt=root/(name+'.json');run(['audit','--platform','instagram','--media',media,'--report',rpt,*extra],expected);r=json.loads(rpt.read_text());print('PASS',name,r['status'],r['reasons'],flush=True);assert r['network_guard']=='LINUX_SECCOMP_NETWORK_DENIED';return rpt,r
with tempfile.TemporaryDirectory(prefix='lg-release-tests-') as t:
 root=P(t);v=root/'no-audio.mp4';black='color=c=black:s=320x180:r=24:d=5'
 ff('-f','lavfi','-i',black,'-c:v','libx264','-pix_fmt','yuv420p',v)
 zero=root/'zero-track.mp4';ff('-i',v,'-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-t','5','-c:v','copy','-c:a','aac',zero)
 tone=root/'tone-only.mp4';ff('-i',v,'-f','lavfi','-i','sine=frequency=600:sample_rate=48000:duration=5','-c:v','copy','-c:a','aac','-shortest',tone)
 low=root/'barely-audible.mp4';ff('-i',tone,'-af','volume=-65dB','-c:v','copy','-c:a','aac',low)
 pic=root/'photo.png';ff('-f','lavfi','-i','color=blue:s=320x180','-frames:v','1','-threads','1',pic)
 fake=root/'fake.jpg';fake.write_bytes(v.read_bytes());corrupt=root/'corrupt.mp4';corrupt.write_bytes(v.read_bytes()[:500])
 missing=root/'missing.mp4'
 audit(root,'no-audio',v);audit(root,'zero-audio-stream',zero);audit(root,'barely-audible',low);audit(root,'corrupt',corrupt);audit(root,'missing',missing);audit(root,'mislabel',fake,extra=['--type','photo']);audit(root,'video-masquerading-photo',v,extra=['--type','photo'])
 # Actual tone has audible signal but no spoken content. Never publish based on volume alone.
 audit(root,'tone-not-speech',tone,extra=['--asr-model',MODEL])
 report,r=audit(root,'photo',pic,0,['--type','photo']);run(['authorize','--platform','instagram','--media',pic,'--type','photo','--report',report],0)
 # Deliberate byte changed receipt, wrong target, wrong type all block.
 changed=root/'changed.png';changed.write_bytes(pic.read_bytes()+b'changed')
 run(['authorize','--platform','instagram','--media',changed,'--type','photo','--report',report],2)
 run(['authorize','--platform','youtube','--media',pic,'--type','photo','--report',report],2)
 run(['authorize','--platform','instagram','--media',pic,'--report',report],2)
 # No forged machine receipt accepted when code/guard/hash/platform differ.
 bogus=root/'bogus.json';bogus.write_text(json.dumps({'schema':'lg-social-gate/v1','status':'MACHINE_PASS_HUMAN_REVIEW_REQUIRED','utility_sha256':'wrong','platform':'instagram'}))
 run(['authorize','--platform','instagram','--media',v,'--report',bogus],2)
 # Contrived fake receipt with all matching fields, plus a synthetic test-only attestation.
 # Fresh actual QA must reject the video-only bytes even if the local JSON claims success.
 captions=root/'fake.vtt';captions.write_text('WEBVTT\n\n00:00:00.100 --> 00:00:02.000\nClaimed speech\n')
 h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
 fake_report=root/'forged-matching.json';fake_report.write_text(json.dumps({'schema':'lg-social-gate/v1','utility_sha256':h(G),'network_guard':'LINUX_SECCOMP_NETWORK_DENIED','status':'MACHINE_PASS_HUMAN_REVIEW_REQUIRED','platform':'instagram','media':{'sha256':h(v),'bytes':v.stat().st_size},'caption_file':{'sha256':h(captions)}}))
 fake_review=root/'synthetic-test-only-review.json';fake_review.write_text(json.dumps({'reviewer':'SYNTHETIC TEST FIXTURE NOT HUMAN APPROVAL','report_sha256':h(fake_report),'media_sha256':h(v),'platform':'instagram',**{k:True for k in ('listened_entire_final_file','speech_clear_and_intelligible','captions_visible_and_in_sync_entire_file','content_and_usage_rights_approved','platform_preview_audio_enabled')}}))
 res=run(['authorize','--platform','instagram','--media',v,'--captions',captions,'--asr-model',MODEL,'--report',fake_report,'--review',fake_review],2);assert 'Fresh prepublish machine re-audit blocked' in res.stderr
 print('PASS forged matching receipt rejected by actual fresh decode, synthetic attestation was test only',flush=True)
 print('PASS all synthetic fail-closed tests and actual static-photo-only exemption; no publish actions',flush=True)

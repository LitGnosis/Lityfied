#!/usr/bin/env python3
"""Reproduce Lityfied's public, pinned third-party ZIP model pack.
Run: python3 neural-audio-pack-builder.py kokoro
 or: python3 neural-audio-pack-builder.py whisper
Downloads model files from original public publishers using standard TLS.
Verifies every model asset's exact byte count and SHA-256. No inference or account.
Do not use preexisting untrusted files; output refuses overwrite.
"""
import argparse, hashlib, json, pathlib, tempfile, urllib.request, zipfile, shutil
MODELS = {'kokoro': {'model': 'onnx-community/Kokoro-82M-v1.0-ONNX', 'revision': '1939ad2a8e416c0acfeecc08a694d14ef25f2231', 'files': {'config.json': {'bytes': 44, 'sha256': 'df34b4f930b23447cd4dc410fabfb42eb3f24e803e6c3f97d618fb359380a36f'}, 'lexicon/cmudict.dict': {'bytes': 3618488, 'sha256': '81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22'}, 'onnx/model_quantized.onnx': {'bytes': 92361116, 'sha256': 'fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478'}, 'tokenizer.json': {'bytes': 3497, 'sha256': '77a02c8e164413299b4b4c403b14f8e0e1c1b727db4d46a09d6327b861060a34'}, 'tokenizer_config.json': {'bytes': 113, 'sha256': 'be1cb066d6ef6b074b3f15e6a6dd21ac88ff3cdaedf325f0aaed686c70f75d20'}, 'voices/af_heart.bin': {'bytes': 522240, 'sha256': 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b'}, 'voices/am_michael.bin': {'bytes': 522240, 'sha256': '1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1'}}}, 'whisper': {'model': 'Xenova/whisper-tiny.en', 'revision': '79fb389fc764e7c395bd330e9531d9d32ada7049', 'files': {'config.json': {'bytes': 2202, 'sha256': '37a1073be00d19118c06557896c7c148598f4d8277edc0f5bc07c9f5554839f1'}, 'generation_config.json': {'bytes': 1590, 'sha256': '132c95ba9db45f4498f2eab3fea7c1d6a174005010f8f6b7d20cfd5e9795996b'}, 'onnx/decoder_model_merged_quantized.onnx': {'bytes': 30727382, 'sha256': 'dbb2e063b7fbc41d9803b9698f93ecb035c50cbb3fb87b56cb131e4a5eb99059'}, 'onnx/encoder_model_quantized.onnx': {'bytes': 10124913, 'sha256': '8cc3c6f8563d1b3fbd2c5af9f64c2bed8b020bc593c402d1ef53b9f08fbf1b90'}, 'preprocessor_config.json': {'bytes': 339, 'sha256': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d'}, 'tokenizer.json': {'bytes': 2128494, 'sha256': 'c6ee8f089220a5b1188f6426456772572671c6141ae007eecb83c6a8349f5deb'}, 'tokenizer_config.json': {'bytes': 835, 'sha256': 'e082c1ad251541bf277967a703252cddd4bb37a71a43737e03d050c22ec08238'}}}}
CMU_REV='74790861f652b15e4ac49015a90074ad62a27690'
WHISPER_REV='86098128c0b4f24f0e2aa2994de830614b474227'
def get(url,path,expected=None):
    with urllib.request.urlopen(url,timeout=180) as response, path.open('wb') as output:
        shutil.copyfileobj(response,output,length=1024*1024)
    if expected:
        with path.open('rb') as stream:
            h=hashlib.sha256()
            for block in iter(lambda:stream.read(1024*1024),b''):h.update(block)
            digest=h.hexdigest()
        if path.stat().st_size!=expected['bytes'] or digest!=expected['sha256']:
            raise RuntimeError('Integrity mismatch: '+str(path))
def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('model',choices=['kokoro','whisper']);args=ap.parse_args()
    info=MODELS[args.model]; base='https://huggingface.co/'+info['model']+'/resolve/'+info['revision']+'/'
    out=pathlib.Path('Lityfied_'+args.model.capitalize()+'_English_Model_Pack.zip')
    if out.exists():raise SystemExit('Refusing to overwrite: '+str(out))
    with tempfile.TemporaryDirectory(prefix='lityfied-pack-') as tmp:
        root=pathlib.Path(tmp)
        for key,value in info['files'].items():
            path=root/key;path.parent.mkdir(parents=True,exist_ok=True);url=base+key
            if key=='lexicon/cmudict.dict':url='https://raw.githubusercontent.com/cmusphinx/cmudict/'+CMU_REV+'/cmudict.dict'
            print('Fetching and verifying',key,flush=True);get(url,path,value)
        get('https://www.apache.org/licenses/LICENSE-2.0.txt',root/'LICENSE-APACHE-2.0.txt')
        if args.model=='kokoro':
            get('https://raw.githubusercontent.com/cmusphinx/cmudict/'+CMU_REV+'/LICENSE',root/'lexicon/LICENSE')
        else:
            get('https://raw.githubusercontent.com/openai/whisper/'+WHISPER_REV+'/LICENSE',root/'LICENSE-OPENAI-WHISPER-MIT.txt')
        provenance='Pinned third-party model assets; no Lityfied IP or user data. Model: '+base+'\n'
        provenance+='Apache-2.0 model/ONNX conversion; Kokoro uses a BSD-style CMU dictionary; original OpenAI Whisper MIT as applicable. Review outputs, accuracy, voice and commercial rights.\n'
        (root/'PROVENANCE.txt').write_text(provenance,encoding='utf-8')
        # Explicit ZIP_STORED, without Zip64 or encrypted entries.
        part=out.with_suffix('.zip.part')
        if part.exists():raise SystemExit('Refusing to overwrite: '+str(part))
        try:
            with zipfile.ZipFile(part,'x',compression=zipfile.ZIP_STORED,allowZip64=False) as z:
                for path in sorted(root.rglob('*')):
                    if path.is_file():z.write(path,path.relative_to(root).as_posix())
            part.rename(out)
        except BaseException:
            part.unlink(missing_ok=True)
            raise
    print('Created',out,out.stat().st_size,'bytes; choose this ZIP in the corresponding Lityfied audio model picker.')
if __name__=='__main__':main()

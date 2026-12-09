"""Run only inside ACE-Step's isolated environment."""
import json
import os
import shutil
import sys
from pathlib import Path


def main(spec_path, output_path):
    os.environ["HF_HUB_OFFLINE"]="1"
    os.environ["TRANSFORMERS_OFFLINE"]="1"
    from acestep.handler import AceStepHandler
    from acestep.llm_inference import LLMHandler
    from acestep.inference import GenerationParams, GenerationConfig, generate_music
    p=json.loads(Path(spec_path).read_text(encoding='utf-8'))
    out=Path(output_path).resolve()
    # Operator preloads pinned checkpoints; no on-demand model downloads.
    checkpoint=Path(os.environ['ACESTEP_CHECKPOINTS_DIR'])
    for name in ('vae','Qwen3-Embedding-0.6B','acestep-v15-turbo'):
        if not (checkpoint/name).is_dir():
            raise RuntimeError('ACE-Step checkpoint missing: '+name)
    dit=AceStepHandler()
    dit.initialize_service(project_root='/opt/ace',config_path='acestep-v15-turbo',device='cuda')
    llm=LLMHandler()  # no optional LM weights: use explicitly supplied lyrics and caption
    params=GenerationParams(task_type='text2music',caption=p['prompt'],
        lyrics='[Instrumental]' if p['instrumental'] else p['lyrics'],
        instrumental=bool(p['instrumental']),duration=p['seconds'],thinking=False,
        use_cot_metas=False,use_cot_caption=False,use_cot_language=False,
        inference_steps=8)
    config=GenerationConfig(batch_size=1,seeds=[p['seed']],use_random_seed=False,audio_format='wav')
    result=generate_music(dit,llm,params,config,save_dir=str(out.parent/'ace-results'))
    if not result.success or len(result.audios)!=1:
        raise RuntimeError('ACE-Step generation failed')
    source=Path(result.audios[0]['path']).resolve()
    if not source.is_relative_to(out.parent.resolve()) or not source.is_file():
        raise RuntimeError('Unexpected ACE-Step output path')
    shutil.copyfile(source,out)

if __name__=='__main__':
    main(*sys.argv[1:])

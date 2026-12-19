# Lityfied Studio · free-first SDXL keyframe bench
**Purpose:** Generate controllable stills from owner-approved character art and an explicitly prepared camera/pose depth pass. The “arcane_dbz” filename is a requested internal style shorthand. The workflow uses original characters and a painted cinematic / hand-inked action visual vocabulary, not copyrighted character references. This is not a video, lip-sync or motion-consistency graph. No model weights or private inputs are bundled. No cloud account, runtime, dependency or billing was provisioned.

## Choose the runtime
| Path | When it fits | Limits |
| --- | --- | --- |
| **Existing local computer**, first choice for private art | Interactive UI or API on a machine you already control. [ComfyUI install guide](https://docs.comfy.org/installation/system_requirements). | No additional provider fee if you have suitable hardware, but no hardware/energy guarantee. CPU can be slow; project may exceed available RAM. Keep the server on loopback. |
| **Google Colab free**, conditional | An actively used notebook, running a few nonconfidential test stills through a localhost API. | [Colab FAQ](https://research.google.com/colaboratory/faq.html): resources and GPU allocation fluctuate; sessions disconnect; using a remote content-generation web UI often causes termination. Do not tunnel, port-forward or open a public ComfyUI interface. Stop if the runtime policy or allocation prevents the job. |
| **Kaggle Notebook**, conditional | Nonconfidential / cleared inputs, account already accessible, accelerator and Internet available, private visibility verified before use. | [Kaggle notebooks](https://www.kaggle.com/docs/notebooks): eligibility, quotas, storage and time limits apply. Read current notebook settings/docs; do not work around unavailable accelerators or network access. Avoid public datasets and outputs. |
| **Hugging Face Spaces** | Existing approved research demos using only public test material. | [Spaces hardware](https://huggingface.co/docs/hub/spaces-gpus) starts with CPU Basic; free GPU hosting is not guaranteed. [ZeroGPU](https://huggingface.co/docs/hub/spaces-zerogpu) usage and hosting eligibility differ; personal hosting may require PRO. Do not create a Space or upload private material. |

“Free” means no extra provider spend in an eligible session, not unlimited GPU time, guaranteed speed, service, private storage, or commercial rights. No paid upgrade or billing workaround.

## Install and prepare locally or in an approved private notebook
1. Install official [ComfyUI](https://github.com/Comfy-Org/ComfyUI) and matching PyTorch for your hardware. Read [IPAdapter Plus](https://github.com/cubiq/ComfyUI_IPAdapter_plus) before placing that extension in `ComfyUI/custom_nodes/ComfyUI_IPAdapter_plus`; install its documented dependencies in the same Python environment and restart ComfyUI. The repository is maintenance-only: test and pin the exact revisions that work together; do not blindly install forks or auto-update a production environment. Custom node code executes locally. Review it and keep its runtime isolated.
2. Place only the following checked files. Select these same basenames upon loading; neither JSON downloads them automatically.

| Folder under ComfyUI | Exact filename and source |
| --- | --- |
| models/checkpoints | [sd_xl_base_1.0.safetensors](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/sd_xl_base_1.0.safetensors) |
| models/ipadapter | [ip-adapter-plus_sdxl_vit-h.safetensors](https://huggingface.co/h94/IP-Adapter/blob/main/sdxl_models/ip-adapter-plus_sdxl_vit-h.safetensors) |
| models/clip_vision | Download [ViT-H image encoder weights](https://huggingface.co/h94/IP-Adapter/blob/main/models/image_encoder/model.safetensors) and rename to `CLIP-ViT-H-14-laion2B-s32B-b79K.safetensors`. Do not use the bigG encoder or SD 1.5 adapter with this graph. |
| models/controlnet | [control-lora-depth-rank128.safetensors](https://huggingface.co/stabilityai/control-lora/blob/main/control-LoRAs-rank128/control-lora-depth-rank128.safetensors), a depth ControlLoRA for SDXL. |
| input | `character_reference.png` and `shot_depth.png`, operator provided. The first is the approved crop/turnaround with consistent hair, face, outfit and relics; the second is a true registered depth image with near geometry white, e.g. from your own 3D scene. Match the depth guide and latent aspect ratio. Do not feed raw photos, line drawings or masks into the depth checkpoint. |

3. In the local browser UI, load `comfyui_arcane_dbz_workflow.json` (ComfyUI [workflow schema 0.4](https://docs.comfy.org/specs/workflow_json_0.4)). Resolve any missing-model selectors and confirm both input previews. Queue one frame at a time. Start 1024×576, 26 steps, seed fixed. If memory is tight, lower resolution to 768×432, keep batch 1, and use supported offload settings; if using a matched lower-resolution depth pass, replace the filename as needed. Do not bolt FLUX, an SD1.5 ControlNet, or arbitrary LoRAs onto this SDXL graph. No face recognition or face-ID embedding is needed.
4. An alternate **lineart** pass requires a separately verified SDXL lineart ControlNet that accepts your specific line polarity/preprocessing; change both the ControlNet checkpoint and the guide together. This package ships verified-source depth configuration only.

### Localhost-only notebook mode
Use the supplied `comfyui_sdxl_keyframe_api.json` with [ComfyUI’s server routes](https://docs.comfy.org/development/comfyui-server/comms_routes). Keep the files and user-cleared inputs in the same runtime. Start the installed server in the notebook without a tunnel, using `python main.py --listen 127.0.0.1 --port 8188` from the ComfyUI folder. In a separate active cell, after the server has initialized:

```python
import json
from pathlib import Path
from urllib.request import Request, urlopen

base = "http://127.0.0.1:8188"
graph = json.loads(Path("comfyui_sdxl_keyframe_api.json").read_text())
with urlopen(base + "/object_info", timeout=30) as response:
    installed = json.load(response)
missing = {node["class_type"] for node in graph.values()} - installed.keys()
if missing:
    raise RuntimeError(f"Missing node classes: {sorted(missing)}")
for node in graph.values():
    signature = installed[node["class_type"]]["input"]
    allowed = set(signature.get("required", {})) | set(signature.get("optional", {}))
    unknown = set(node["inputs"]) - allowed
    if unknown:
        raise RuntimeError(f"{node['class_type']}: changed inputs {sorted(unknown)}")
body = json.dumps({"prompt": graph}).encode()
request = Request(base + "/prompt", data=body, headers={"Content-Type": "application/json"})
with urlopen(request, timeout=30) as response:
    receipt = json.load(response)
print(receipt)
```

A prompt ID is a queue receipt, not a finished render; check `GET /history/<prompt_id>` for completion/errors and review PNGs in the configured output folder. Export finished tests and a SHA-256 manifest to your own approved storage before runtimes expire. Never put secrets or private character art into public notebooks, sharing links, datasets, examples or logs. Check the JSON for output paths before sharing.

## Turn controlled stills into finished motion
- Use a small set of hand-directed blocking poses and depth passes per shot. Hold seed, costume/colors, IP-Adapter weight, camera lens, and checkpoint steady within a shot; reuse the best character reference. Log per-shot versions and seeds. Reference guidance preserves tendencies, not exact identity or poses; adjacent stills can flicker or drift.
- Render a consistent 2D/3D rig for dialogue and walk cycles. Use approved keyframes as look guides, not independent image generations for every frame. Direct weight transfer, eye-lines, mouth shapes and rests to timed, authorized performances and use held poses where stylistic. Add compositing, cleanup, and lighting around the same face/wardrobe silhouettes.
- Grade and review contact sheets and clips for hands, head proportions, camera geography, relic continuity, and mouth synchronization. Preserve actor consent, audio/music licenses, accessibility captions, and individual approval records. Licensing is component-specific: review the [SDXL model license](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md), [ControlLoRA model card](https://huggingface.co/stabilityai/control-lora), [IP-Adapter model card](https://huggingface.co/h94/IP-Adapter), extension licensing, and input rights before commercial release. A permissive model or code license cannot clear likeness, music or third-party designs.

**Evidence boundary:** UI/API artifacts were generated as a typed 13-node, 18-edge graph and cross-checked for node/edge parity and documented signatures. No local GPU checkout, real ComfyUI import, cloud run, screenshots or render completed here. First runtime smoke acceptance: see all 13 nodes linked; API class/input check passes; review one complete 1024×576 still for canonical likeness, depth placement and absence of visible artifacts before batching.

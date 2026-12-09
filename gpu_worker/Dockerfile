FROM pytorch/pytorch:2.6.0-cuda12.4-cudnn9-runtime
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HOME=/runpod-volume/hf \
    HF_HUB_DISABLE_TELEMETRY=1 OMP_NUM_THREADS=2 MKL_NUM_THREADS=2
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng libsndfile1 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt && pip check
# Kokoro is a small CPU model, baked into the image; large GPU models use HF cache.
RUN mkdir -p /opt/kokoro && python -c "from urllib.request import urlretrieve; b='https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/'; [urlretrieve(b+n,'/opt/kokoro/'+n) for n in ('kokoro-v1.0.onnx','voices-v1.0.bin')]"
COPY handler.py object_store.py advanced_media.py ace_generate.py .
RUN python -m py_compile handler.py object_store.py advanced_media.py ace_generate.py
CMD ["python", "-u", "handler.py"]

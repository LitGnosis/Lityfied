FROM node:22-bookworm-slim AS browsercheck
WORKDIR /check
COPY web/ ./web/
RUN set -e; for f in web/*.js; do node --check "$f"; done; touch /js-check-passed

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng ca-certificates fonts-dejavu-core && rm -rf /var/lib/apt/lists/* && groupadd -g 10001 app && useradd -u 10001 -g app -m app
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
# CPU-only neural speech; release assets are verified at build, never downloaded by user requests.
RUN pip install kokoro-onnx==0.6.1 && mkdir -p /opt/lityfied-models && \
    python -c "import urllib.request; base='https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/'; names=['kokoro-v1.0.int8.onnx','voices-v1.0.bin']; [urllib.request.urlretrieve(base+n,'/opt/lityfied-models/'+n) for n in names]" && \
    cd /opt/lityfied-models && printf '%s\n' 'ae315a79b623f244700e4afb9246c46a26066782e049ba174bf3ba433970ee9c  kokoro-v1.0.int8.onnx' 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d  voices-v1.0.bin' | sha256sum -c -
COPY --chown=app:app . .
COPY --from=browsercheck /js-check-passed /tmp/js-check-passed
USER app
RUN python -m compileall -q app tools migrations && python -m tools.build_smoke && python -m unittest discover -s tests -p 'test_live_verify_contract.py' && python -m unittest discover -s tests -p 'test_creator_cloud_contract.py' && python -m unittest discover -s tests -p 'test_native_audio.py'
RUN NATIVE_SPEECH_ENGINE=kokoro NATIVE_AUDIO_ENABLED=true OMP_NUM_THREADS=1 python -m unittest discover -s tests -p 'test_native_audio.py'
ENTRYPOINT ["python","-m","app.startup"]
CMD ["sh","-c","exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-proxy-headers"]

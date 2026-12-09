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
COPY --chown=app:app . .
COPY --from=browsercheck /js-check-passed /tmp/js-check-passed
USER app
RUN python -m compileall -q app tools migrations && python -m tools.build_smoke && python -m unittest discover -s tests -p 'test_live_verify_contract.py' && python -m unittest discover -s tests -p 'test_creator_cloud_contract.py' && python -m unittest discover -s tests -p 'test_native_audio.py'
ENTRYPOINT ["python","-m","app.startup"]
CMD ["sh","-c","exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-proxy-headers"]

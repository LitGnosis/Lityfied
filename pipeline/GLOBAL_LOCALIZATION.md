# Localize an approved Lityfied episode

Run from the repository root with Python 3.10+:

    ./pipeline/global_localize.py /path/to/approved.srt --source en --target en --out /tmp/lityfied-source-QA

That command uses no third-party packages or network, verifies timings, and creates an English QA copy, not a translation. For local machine translation, install [Argos Translate](https://github.com/argosopentech/argos-translate) in an isolated environment. Install the language models yourself (check the model license separately; the CLI never downloads models or sends text to a translation server):

    python3 -m venv .venv-localize
    . .venv-localize/bin/activate
    python -m pip install argostranslate
    argospm update
    argospm search
    argospm install translate-en_es
    ./pipeline/global_localize.py /path/to/approved.srt --source en --target es-MX --out /tmp/lityfied-review

Add repeated target switches for other languages once corresponding models are installed. Argos uses base language codes, so its Spanish/Portuguese isn't tuned specifically to Mexico/Brazil: have a native speaker review vocabulary, pronunciation, captions, keywords, and canon names. Arabic review includes RTL playback. No missing model silently falls back to English.

JSON accepts a cue array, or {"cues":[...],"metadata":{...}}. Each cue has text and either start/end (numbers in seconds, or timestamp strings in HH:MM:SS.mmm), or startMs/endMs as integers. Titles, descriptions, and keyword arrays in metadata are translated; other metadata fields pass through. SRT input is UTF-8 (BOM and CRLF accepted). Output is per locale: captions.srt, captions.vtt, metadata.json, and, if requested, narration.mp3. All results are marked review_required. They are not automatically synced to the website or released. Existing output folders are rejected.

## Optional timed audio draft

For optional online-preview audio, install FFmpeg (with libmp3lame) and [edge-tts](https://github.com/rany2/edge-tts) in the isolated environment, then run:

    python -m pip install edge-tts
    ./pipeline/global_localize.py /path/to/approved.srt --source en --target es-MX --out /tmp/lityfied-audio-QA --dub edge-tts --allow-external-tts

This sends every cue's text to Microsoft's online Edge speech service via an unofficial client. No paid account is configured by this script; availability, terms, and the necessary commercial output/distribution rights are not guaranteed. Confirm they allow your use before opting in. Do not transmit unreleased manuscripts, private text or licensed text without permission. If rights or service availability are unclear, skip Edge and record with approved talent or a separate, independently cleared offline voice workflow. A locale-specific voice can be supplied with --voice for one target. Dubbing rejects overlapped captions or speech that overruns its cue; edit/review the cue rather than clipping a performance. The result is dry mono narration, not a mixed soundtrack and not lip-sync.

    python -m unittest discover -s pipeline -p 'test_global_localize.py'


## Use the site's approved timed theater catalog

    node pipeline/export_screening_cues.cjs pilot > /path/to/pilot-en.json
    ./pipeline/global_localize.py /path/to/pilot-en.json --target es-MX --target pt-BR --target fr-FR --target hi-IN --target ja-JP --out /path/to/new-review-folder

The exporter only reads the repository's theater configuration. Its keys also include `illusion-breaker` and `lantern`. Do not repurpose its script loader for untrusted JavaScript. Captions match those motion-comic timings, not a separate film cut. Check matching master runtime before submitting tracks.

For SRT sources, add `--title "Approved title" --description "Approved description"` to produce localized YouTube title and description candidates in `<out>/publishing/localized_youtube_metadata.json`. After language and rights review, you can copy that file to `publishing/localized_youtube_metadata.json`. Deliver reviewed dubs in `public/media/audio/dubs/<episode>/<locale>.mp3` only if public hosting rights are cleared. Files are not published automatically. Use SRT where a signed-in publisher supports file import; for social editors without that option, create a burned-caption cut or use the platform's native captions and review against the same timing. Availability of separate audio languages depends on the video and YouTube channel permissions.

Treat all automatic translations as drafts. Review matching shot timing, cultural idiom, names, and subtitle reading speed in each target language. Keep Glowville's audience setting and family experience separate.

## Ten-language package and voice notes

The English lane can run without an Argos model. The first-party [Argos model index](https://github.com/argosopentech/argospm-index/blob/main/index.json) lists these directions: en to es, pb (Brazilian Portuguese), fr, hi, ja, ar, de, ko, and id. Install the corresponding translate-en_CODE models via argospm; use locale pt-BR to select pb. The maintainer [states the published model binary license is MIT/CC0](https://github.com/argosopentech/argos-translate/issues/533); dataset terms and provenance can differ. Do not bundle models or claim commercial clearance merely from the repository license. Review the exact artifact, relevant attribution, and translated script before release.

Defaults: en-US, es-MX, pt-BR, fr-FR, hi-IN, ja-JP, ar-SA, de-DE, ko-KR, id-ID. An explicit non-default locale does not silently fall back to a different accent. [Microsoft Azure voice listings](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts) are not a commitment that the unofficial Edge client can use those voices or that commercial redistribution is permitted. No rights or live endpoint availability is asserted.

## Vertical social review export (local, no posting)

    ./pipeline/export_social_vertical.py /path/to/approved-master.mp4 --start 13 --duration 20 --framing fit --out /tmp/hook-review

The tool requires FFmpeg and ffprobe. Fit retains all action within a dark portrait canvas; crop fills portrait and should only be used if the shot was framed for it. It validates 1080×1920 H.264/yuv420p, AAC if source audio is present, duration, and records a JSON manifest. It does not auto-caption, re-time captions, tag a platform, or publish. Inspect composition, captions, audio and rights against the exact export; apply manually edited clip-time captions before delivery.

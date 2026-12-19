# Build the Lityfied broadcast loop

Use a machine with Bash, FFmpeg (libx264 and AAC), ffprobe, Python 3 and several GB of scratch space. This is a free local export path, not a hosted streaming service.

1. Put only owned or licensed, public-playout-ready clips in `public/media/broadcast_clips/`, with names such as `001-ident.mp4`. Supported: MP4, MOV, MKV, WebM and M4V. Each eligible file is included once per cycle in lexicographic filename order. An empty input directory uses the existing Lityfied Studio Ident and The Borrowed Door.
2. Run `pipeline/test_24_7_loop.sh` for a short mixed-input test; then run `pipeline/build_24_7_loop.sh` for the full 4-hour package. Override `--input`, `--output`, `--threads` and testing duration `--seconds` as needed. The script writes a 1920×1080, 30 fps H.264 MP4, normalizes the cycle to -14 LUFS (true-peak target -1.5 dBTP before AAC) and emits AAC stereo at 44.1 kHz. Silent source clips stay silent. All-silent input has no finite LUFS reading.
3. Your MP4 is `public/media/lityfied_24_7_loop.mp4`. The portable 1080p/720p/480p HLS VOD master is `public/media/hls/live_24_7.m3u8`; deploy the master and its versioned directory together if you choose to publish it. Serve via HTTPS with playlist and TS MIME types. The master is replaced only after its complete segment set exists. Old version directories are intentionally retained for in-flight viewers; remove them manually once unreferenced. Do not commit generated video, segments, unpublished source clips, credentials, or log files.

## Playout and channel ingest

This is finite HLS VOD, not a live ingest endpoint. It will not start a stream, reserve a stream slot, change your website player, or publish in accounts. Continuous playout needs an authorized, always-on encoder (e.g. OBS looping the local MP4), adequate upstream bandwidth, and the provider's current ingest profile and channel permissions. Never paste stream keys into code, chat, or GitHub. Keep sponsor insertions separate until booked and verified.

- [YouTube Live encoder settings](https://support.google.com/youtube/answer/2853702): use the selected channel's ingest destination and RTMPS settings.
- [Kick encoding guidance](https://help.kick.com/en/articles/14994318-obs-or-streamlabs-not-connecting-to-kick): use H.264 with constant-bitrate live encoder settings, not passthrough of the variable-bitrate MP4.
- [Rumble livestream setup](https://rumble.support/help/how-to-setup-a-livestream): use the channel's authorized RTMP ingest information.

Loop joins use hard cuts, no fades. The four-hour export may end partway through its final cycle. PCM audio repeats before one continuous AAC encode, so repeated AAC priming does not insert gaps. Start with an ident or a natural cutpoint and verify the loop by ear before relying on the handoff for continuous live programming.

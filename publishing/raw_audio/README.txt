PRIVATE WORKING DIRECTORY — never commit full audiobook masters or unapproved auditions to this public repo.
Place edited 01-opening-credits.wav, 02-chapter-01.wav, etc., closing credits and a separate retail sample here. One chapter per file. Trim existing excessive spacing first. Keep channel layout consistent. Record a separate clean room-tone WAV, then run:
  bash publishing/master_audiobook.sh --room-tone /path/to/room-tone.wav
The default head is 1 second and tail 2.5 seconds. For the requested 0.75-second legacy head use --head 0.75. Digital silence without a room tone file is a preview only. Inspect mastering-report.json and listen before submission. Originals are never overwritten. Use a fresh output directory for reruns.

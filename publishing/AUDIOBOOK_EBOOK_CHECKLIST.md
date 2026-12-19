# Lit Gnosis — read and listen everywhere
## Release rules
Use final rights-cleared EPUB, narration and cover, matching title page/ISBN/ASIN. Never represent a planned title as published. The existing three Spotify show-format editions are distinct from paid audiobook listings. A publisher-owned digital bundle must actually deliver EPUB and audiobook files before enabling checkout; the free QR/XP/tracker is independent of purchase. No first-upload acceptance guarantee: retailer QA is separate.

## Ebook
- Prepare reflowable EPUB 3 with cover, navigation, correct language and metadata. Validate with EPUBCheck and retailer previewers. Cover target: 1600 px wide × 2560 px high, RGB JPEG (KDP recommended dimensions); keep title/author legible.
- KDP: sign in at https://kdp.amazon.com/ ; create or edit the existing Kindle edition, enter matching title/author/rights, upload EPUB and marketing cover, preview, set territorial rights/prices, then publish. Leave KDP Select off for unrestricted retail and direct distribution, and verify no active exclusivity term.
- Draft2Digital: https://draft2digital.com/ ; select the ebook, upload EPUB and cover, set metadata/price/rights, choose Apple Books, Kobo, Barnes & Noble, Bookshop.org and OverDrive where eligible. Exclude Amazon if publishing it directly through KDP. Review library pricing and availability; distribution does not guarantee that a library acquires the title. Publish, obtain Books2Read title URL and exact retailer listings, then enable config keys.
- Direct: confirm Gumroad/Fourthwall file delivery, refunds, taxes and supported regions. Never enable the Sovereign Bundle URL for an ebook-only product. Free Transformation Workbook remains free; do not advertise audio editions that do not exist.

## Audio: preparing the assets
- Edit narration for pronunciation, chapter headers, silence, clicks, breaths, clipping and continuity. Use rights-cleared narration and genuine room tone; check whether digitally narrated content is accepted by each retailer and disclose where required.
- Cover target: square 3000 × 3000 px, RGB JPEG or PNG according to partner. No promotional prices/URLs or unauthorized marks. Include title and author.
- Separate opening/closing credits, one chapter per file, under 120 minutes, retail sample per retailer length requirement. Choose consistent mono or stereo. The mastering utility outputs 44.1 kHz, 192 kbps CBR MP3 with target RMS -23 to -18 dBFS and peak at or below -3 dBFS. It measures decoded RMS/sample peak/true peak and quiet head/tail, but cannot certify the noise floor of narration, performance, or artistic quality. Loudnorm -20 LUFS is not equivalent to -20 dBFS RMS.
- Default 1.0 second head, 2.5 seconds tail for current guidance; --head 0.75 is available for the requested legacy timing. Record and supply clean room tone (<= -60 dBFS RMS); generated digital silence is not a substitute for genuine room tone. Check existing source spacing and avoid doubling it. Review every file and run ACX Audio Lab.
- Run: bash publishing/master_audiobook.sh --room-tone /private/room-tone.wav . Use --channels 2 for stereo projects. Keep private source/masters out of public GitHub. Report is in mastered_audiobook/mastering-report.json.

## Spotify for Authors + Voices by INaudio
1. Visit https://authors.spotify.com/ , complete account/payment details, create or claim the correct audiobook.
2. Upload chapters, credits, retail sample and square cover, set metadata, rights, territories and narration disclosure. Preview all files and submit.
3. Opt to send the title to Voices by INaudio for wide distribution if available; finish the Voices account/metadata setup at https://voices.inaudio.com/ . Alternatively initiate through D2D's audio partnership. Choose exactly one supply route per retailer.
4. Select eligible partners (Apple Books Audio, Libro.fm, Chirp, OverDrive and others where offered); exclude Audible/Amazon/Apple routes already supplied by ACX or another distributor. Confirm channel availability and partner-specific terms before submission. Wait for quality review and storefront propagation.
5. Copy exact Spotify /audiobook/ link and other approved retail links, not podcast /show/ links, to the title's config.

## ACX (non-exclusive)
1. Visit https://www.acx.com/ ; claim the existing Amazon title and confirm account and territory eligibility and audiobook rights.
2. Choose non-exclusive distribution, if available under the contract; do not choose royalty share if it obligates exclusivity. Read the distribution agreement and avoid duplicate Audible delivery.
3. Upload mastered chapters, opening/closing credits, retail sample and square art. Run Audio Lab and address every alert; listen to all source and final files and confirm noise floor <= -60 dBFS, acceptable room tone, consistency and credits.
4. Submit for ACX review. Only after publication verify the Audible title URL and enable it.

## Storefront configuration
In public/config/live-endpoints.js, digitalEditions.core and digitalEditions.reflection use bundle, books2read, kindle, appleEbook, kobo, nook, bookshop, library, spotify, audible, appleAudio, libro, chirp, audioLibrary. Workbook has the same retail keys except bundle; its direct link is the free publisher vault. Set released:true and url to the verified exact edition. Core sample uses sample:{released:true,url:'/media/audio/lit-gnosis-sample.mp3'} only after uploading an approved narrated sample. The fallback displays the actual Chapter 1 excerpt from the publisher master under its source title, plus optional non-narration ambience.

Sources checked 2026-12-18: https://kdp.amazon.com/en_US/help/topic/G6GTK3T3NUHKLEFX ; https://kdp.amazon.com/en_US/select ; https://draft2digital.com/steps/ ; https://draft2digital.com/partners/ ; https://authors.spotify.com/blog/how-to-publish-an-audiobook ; https://authors.spotify.com/blog/spotify-for-authors-and-voices-by-inaudio ; https://voices.inaudio.com/technical-requirements-for-assets ; https://www.acx.com/mp/blog/mastering-audiobooks-with-alex-the-audio-scientist ; https://www.acx.com/mp/blog/turn-up-the-feedback-acx-audio-analysis-now-checks-spacing ; https://help.acx.com/s/article/acx-book-posting-agreement .

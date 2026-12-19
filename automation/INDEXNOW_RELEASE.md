# Search discovery after a production release

The public ownership proof is already hosted at `/indexnow-key.txt` on Lit Gnosis and at the existing key-named text file on Lityfied. Reuse those keys; do not add duplicate files or publish any unrelated credential. See [IndexNow protocol and supported endpoints](https://www.indexnow.org/documentation).

After Render reports a release live, pass only the production pages that actually changed. First run a read-only preflight:

```sh
python3 automation/ping_search_engines.py https://litgnosis.com/joey-sosa https://lityfied.com/joey-sosa
```

Then add `--submit` to notify IndexNow. The script groups by host, confirms the key is available, the page is not blocked, the sitemap lists it, and it returns an indexable 200 with one self-canonical. It sends one request per host, never from a browser or public bundle. For future releases, pass new canonical book, interview, or translated URLs after the sitemap deploys. The script is intentionally not a timed crawler; avoid repeated submissions of unchanged pages.

200 means the notification was accepted, and 202 means receipt with key validation pending. Neither means indexed. On 429, pause before trying again; do not loop. Google discovery uses the [sitemap and Search Console](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap). Do not report IndexNow receipt as Google indexing, independent coverage on every search engine, AI inclusion, or creation of a knowledge panel.

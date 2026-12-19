import unittest
from urllib.error import HTTPError
from unittest.mock import patch
from ping_search_engines import HOSTS, ENDPOINT, checked_url, main, preflight

HOST = "litgnosis.com"
BASE = "https://" + HOST
PAGE = BASE + "/joey-sosa"
KEY = "testIndexNowKey2026"


class IndexNowTest(unittest.TestCase):
    def fixture(self, url, max_size=2_000_000, payload=None):
        if url == BASE + HOSTS[HOST]:
            return 200, {"Content-Type": "text/plain"}, KEY.encode()
        if url == BASE + "/sitemap.xml":
            return 200, {}, f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{PAGE}</loc></url></urlset>'.encode()
        if url == BASE + "/robots.txt":
            return 200, {}, b"User-agent: *\nAllow: /\n"
        if url == PAGE:
            return 200, {}, f'<link rel="canonical" href="{PAGE}">'.encode()
        self.fail(f"Unexpected outbound request: {url}")

    def test_exact_payload_from_live_metadata(self):
        self.assertEqual(preflight(HOST, [PAGE], self.fixture), {"host": HOST, "key": KEY, "keyLocation": BASE + HOSTS[HOST], "urlList": [PAGE]})

    def test_unapproved_inputs(self):
        for url in ("http://litgnosis.com/joey-sosa", "https://litgnosis.com.evil.test/", PAGE + "?ref=1", PAGE + "#ref", BASE + "/private/x", BASE + "/abc/../joey-sosa"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                checked_url(url)

    def test_not_in_sitemap(self):
        with self.assertRaisesRegex(ValueError, "present in the sitemap"):
            preflight(HOST, [BASE + "/omitted"], self.fixture)

    def test_noindex_and_duplicate_canonical_fail_closed(self):
        for headers, body in [({"X-Robots-Tag": "noindex"}, f'<link rel="canonical" href="{PAGE}">'), ({}, f'<link rel="canonical" href="{PAGE}"><link rel="canonical" href="{PAGE}">')]:
            def network(url, max_size=2_000_000):
                return (200, headers, body.encode()) if url == PAGE else self.fixture(url, max_size)
            with self.assertRaisesRegex(ValueError, "canonical and be indexable"):
                preflight(HOST, [PAGE], network)

    def test_robots_block(self):
        def network(url, max_size=2_000_000):
            return (200, {}, b"User-agent: *\nDisallow: /joey-sosa\n") if url.endswith("/robots.txt") else self.fixture(url, max_size)
        with self.assertRaisesRegex(ValueError, "allowed by robots"):
            preflight(HOST, [PAGE], network)

    def test_dry_run_and_submit_distinct(self):
        expected = preflight(HOST, [PAGE], self.fixture)
        with patch("ping_search_engines.preflight", return_value=expected), patch("ping_search_engines.fetch", return_value=(202, {}, b"")) as api:
            self.assertFalse(main([PAGE]))
            api.assert_not_called()
            self.assertFalse(main(["--submit", PAGE, PAGE]))
            api.assert_called_once_with(ENDPOINT, 16_384, payload=expected)

    def test_http_rejections_are_not_retried(self):
        with patch("ping_search_engines.preflight", return_value={}), patch("ping_search_engines.fetch", side_effect=HTTPError(ENDPOINT, 429, "Too Many Requests", None, None)) as api:
            self.assertTrue(main(["--submit", PAGE]))
            api.assert_called_once()


if __name__ == "__main__":
    unittest.main()

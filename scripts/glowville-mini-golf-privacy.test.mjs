import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const html = read('../public/family/glowville-mini-golf/index.html')
const cfg = read('../next.config.ts')
const route = '/family/glowville-mini-golf/index.html'

test('Mini Golf is a private-by-design single document', () => {
  assert.match(html, /<html lang="en">/i)
  assert.match(html, /Glowville Mini Golf/i)
  assert.doesNotMatch(html, /<\s*(iframe|object|embed|audio|video|link|img|form|base)\b|\s(?:href|src|srcset|action|ping|style|on\w+)\s*=|https?:\/\/|url\s*\(/i)
  assert.doesNotMatch(html, /\b(?:localStorage|sessionStorage|indexedDB|caches|serviceWorker|fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|window\.open)\b|document\s*\.\s*cookie/i)
  assert.doesNotMatch(html, /architect passport|analytics|checkout|cart drawer|subscribe now/i)
})

test('Mini Golf route pins only the complete inline script and style', () => {
  const rows = cfg.split(`source: '${route}'`)
  assert.equal(rows.length, 2)
  const header = rows[1].split('] },')[0]
  for (const [tag, directive] of [['script', 'script-src'], ['style', 'style-src']]) {
    const chunks = [...html.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))]
    assert.equal(chunks.length, 1)
    assert.equal((html.match(new RegExp(`<${tag}\\b`, 'gi')) ?? []).length, 1)
    const hash = createHash('sha256').update(chunks[0][1]).digest('base64')
    assert.ok(header.includes(`${directive} 'sha256-${hash}'`))
  }
  for (const policy of ["default-src 'none'", "frame-ancestors 'none'", "connect-src 'none'", "worker-src 'none'", "object-src 'none'", "form-action 'none'", "'no-store'", "'no-referrer'"]) {
    assert.ok(header.includes(policy), policy)
  }
  assert.doesNotMatch(header, /unsafe-inline|unsafe-eval|\bhttps?:|\bself\b/)
})

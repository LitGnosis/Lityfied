// Read-only public schedule: one source of truth shared with the existing player.
import core from '../public/universe/live-guide-core.js';
const { EPOCH, channels, schedule } = core;
const origin = 'https://lityfied.com';
const slugs = Object.freeze({ prime: 'lityfied-prime', mindset: 'lit-gnosis-mindset', space: 'lityfied-space-visuals', interviews: 'mind-body-interviews', intelligence: 'science-intelligence', culture: 'culture-innovation', cosmos: 'cosmos-physical-world', life: 'life-materials' });
// Planned lanes are deliberately separate from the active guide. A missing
// licensed program must not turn into a fake schedule or substitute trailer.
const planned = Object.freeze([
  Object.freeze({slug:'lit-gnosis-mindset',name:'Lit Gnosis Mindset',status:'not-broadcasting',reason:'Only one audio program reaches ten minutes; independent podcast listening remains available.'}),
  Object.freeze({slug:'lityfied-prime',name:'Lityfied Prime',status:'not-broadcasting',reason:'Awaiting approved first-party programs of at least 10 minutes in HD.'}),
  Object.freeze({slug:'lityfied-cinema',name:'Lityfied Indie Cinema',status:'not-broadcasting',reason:'Awaiting verified, playable full-length programming and title-specific rights.'}),
  Object.freeze({slug:'classic-tv-vault',name:'Lityfied Retro TV',status:'not-broadcasting',reason:'Awaiting verified classic television editions and playable sources.'}),
  Object.freeze({slug:'lil-lit-kids',name:'Lil Lit Kids TV',status:'not-broadcasting',reason:'Requires a separately approved and isolated family lineup.'})
]);
const absolute = value => new URL(value, origin).href;
const iso = ms => new Date(ms).toISOString();

function descriptor(p, start) {
  return {
    title: p.title, kind: p.kind, media_url: absolute(p.src),
    source_type: p.src.split('?')[0].endsWith('.mp3') ? 'mp3' : p.src.endsWith('.webm') ? 'webm' : 'mp4',
    ...(p.external ? { external_source: true, silent: p.silent === true, credit: p.credit, usage_policy_url: p.license, source_url: p.page } : {}),
    poster_url: p.poster ? absolute(p.poster) : null,
    viewing_url: absolute(p.page || p.src),
    duration_seconds: p.ms / 1000,
    ...(p.audioLanguage ? {audio_language:p.audioLanguage,caption_kind:p.captionKind} : {}),
    ...(p.width&&p.height?{width:p.width,height:p.height}:{}),
    start_utc: iso(start), end_utc: iso(start + p.ms),
    subtitles: ['en','es'].filter(lang => p[lang]).map(lang => ({language: lang, url: absolute(p[lang])})),
    // No title has been separately classified as family-safe in this catalog.
    is_kids_safe: false
  };
}
export function buildGuide(now = Date.now()) {
  if (!Number.isSafeInteger(now)) throw new TypeError('Invalid UTC clock');
  return {
    schema_version: 1, server_utc: iso(now), server_epoch_ms: now,
    schedule_epoch_utc: iso(EPOCH), mode: 'scheduled_on_demand', kids_catalog: false,
    availability_notice:'Reviewed source schedule only; playback is dependent on the viewer connection to the official NASA or Sound & Vision media host, not a live broadcast.',
    planned_channels: planned.map(lane => ({...lane})),
    channels: channels.map(c => {
      const current = schedule(c.id, now);
      let start = current.nextAt;
      const upcoming = Array.from({length: 4}, (_, n) => {
        const p = c.programs[(current.index + n + 1) % c.programs.length];
        const result = descriptor(p, start);
        start += p.ms;
        return result;
      });
      return {
        id: c.id, slug: slugs[c.id], name: c.name, media_type: c.type, ...(c.silent ? { silent: true } : {}),
        is_kids_safe: false, watch_url: origin + '/watch/live?channel=' + c.id,
        cycle_seconds: current.cycle / 1000,
        now_playing: { ...descriptor(current.program, now-current.elapsed),
          seek_offset_seconds: current.elapsed / 1000,
          seconds_remaining: current.remaining / 1000,
          progress_percent: current.elapsed / current.program.ms * 100 },
        up_next: upcoming
      };
    })
  };
}
export function buildTvFeed(now = Date.now()) {
  const guide = buildGuide(now);
  return {
    ...guide, title: 'Lityfied Studio · TV discovery',
    distribution_status: 'Public web discovery only. Not a certified Roku/Fire TV channel, live HLS broadcast, or grant of redistribution rights.',
    viewing_url: origin + '/watch/tv', rights_url: origin + '/rights',
    rights_notice: 'Lityfied original rights reserved. Separate title-specific licensing and delivery approval required for redistribution of originals. External NASA SVS items follow their source policies. VPRO / The Mind of the Universe raw interviews are CC BY-SA 4.0; direct scheduled on-demand access only, no rebroadcast or ad insertion. Attribution and no implied endorsement apply.'
  };
}
export const PUBLIC_WATCH_HEADERS = Object.freeze({
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow'
});

/* Shared, dependency-free JSON contract for local Scene Studio and ArcaneSceneEngine. */
(function (root) {
  'use strict';
  const VERSION = 1;
  const MAX_BYTES = 2097152;
  const MAX_ACTS = 100;
  const CAMERAS = Object.freeze(['none', 'push', 'pull', 'shake']);
  const RIMS = Object.freeze(['gold', 'magenta']);
  const CUES = Object.freeze(['none', 'hum', 'fracture', 'chord']);
  const LAYERS = Object.freeze(['background', 'character', 'foreground']);
  const FLAGS = ['impact', 'stepped', 'grain', 'lighting'];
  const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  function isAssetPath(path) {
    return typeof path === 'string' && path.length <= 240 &&
      /^\/(?:universe|media)\/(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:png|webp|jpe?g)$/i.test(path) &&
      !path.includes('..') && !/[\u0000-\u0020\u007f]/.test(path);
  }
  function isAudioPath(path) {
    return typeof path === 'string' && path.length <= 240 &&
      /^\/media\/audio\/(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*\.(?:mp3|wav|m4a|ogg)$/i.test(path) &&
      !path.includes('..') && !/[\u0000-\u0020\u007f]/.test(path);
  }
  function validate(input) {
    const errors = [];
    const fail = (field, error) => errors.push(field + ': ' + error);
    if (!object(input)) return {ok:false, errors:['Project: expected a JSON object.'], value:null};
    if (input.version !== VERSION) fail('Version', 'use version 1.');
    function str(value, max, path, allowEmpty = false) {
      if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim())) {
        fail(path, 'enter '+(allowEmpty?'at most ':'1 to ')+max+' characters.');
        return '';
      }
      if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) fail(path, 'contains unsupported control characters.');
      return value;
    }
    const result = {version: VERSION, title: str(input.title, 120, 'Title'), acts: []};
    if (!Array.isArray(input.acts) || !input.acts.length || input.acts.length > MAX_ACTS) {
      fail('Beats', 'include between 1 and '+ MAX_ACTS+' beats.');
      return {ok:false, errors, value:null};
    }
    input.acts.forEach((act, idx) => {
      const path = 'Beat '+(idx+1);
      if (!object(act)) { fail(path, 'expected an object.'); return; }
      const beat = {
        title: str(act.title, 120, path+' title'),
        text: str(act.text, 3200, path+' caption', true),
        duration: act.duration
      };
      if (!Number.isInteger(act.duration) || act.duration < 250 || act.duration > 300000) {
        fail(path+' duration', 'use a whole number of milliseconds from 250 to 300000.');
      }
      const paths = {};
      for (const layer of [...LAYERS, 'image']) {
        if (!own(act, layer) || act[layer] === '' || act[layer] === null) continue;
        if (!isAssetPath(act[layer])) fail(path+' '+layer, 'use a same-origin /media/ or /universe/ PNG, WebP, or JPEG path.');
        else paths[layer] = act[layer];
      }
      paths.background = paths.background ?? paths.image;
      for (const layer of LAYERS) if (paths[layer]) beat[layer] = paths[layer];
      for (const channel of ['voice','score']) {
        if (!own(act,channel) || act[channel] === '' || act[channel] === null) continue;
        if (!isAudioPath(act[channel])) fail(path+' '+channel, 'use a same-origin /media/audio/ MP3, WAV, M4A or Ogg path.');
        else beat[channel] = act[channel];
      }
      if (own(act,'captions')) {
        if (!Array.isArray(act.captions) || act.captions.length > 100) fail(path+' timed captions', 'include at most 100 lines.');
        else {
          beat.captions = [];
          let prevEnd = 0;
          act.captions.forEach((entry,index)=>{
            const where = path+' timed caption '+(index+1);
            if (!object(entry)) { fail(where,'expected a caption with start, end and text.'); return; }
            const {start,end} = entry;
            if (!Number.isInteger(start) || !Number.isInteger(end) || start < prevEnd || !(end > start) || end > act.duration) {
              fail(where,'use ordered, non-overlapping whole milliseconds within the beat.');
              return;
            }
            prevEnd=end;
            beat.captions.push({start,end,text:str(entry.text,1200,where+' text')});
          });
        }
      }
      for (const [field, values] of [['rim',RIMS], ['camera',CAMERAS], ['cue',CUES]]) {
        if (!own(act, field)) continue;
        if (!values.includes(act[field])) fail(path+' '+field, 'choose '+values.join(', ')+'.');
        else beat[field] = act[field];
      }
      for (const field of FLAGS) {
        if (!own(act, field)) continue;
        if (typeof act[field] !== 'boolean') fail(path+' '+field, 'must be true or false.');
        else beat[field] = act[field];
      }
      if (own(act,'depth')) {
        if (!object(act.depth)) fail(path+' depth', 'expected an object.');
        else {
          beat.depth = {};
          for (const layer of LAYERS) {
            if (!own(act.depth, layer)) continue;
            const value = act.depth[layer];
            if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
              fail(path+' '+layer+' depth', 'must be a number between 0 and 1.');
            } else beat.depth[layer] = value;
          }
        }
      }
      result.acts.push(beat);
    });
    return {ok:errors.length===0, errors, value:errors.length===0?result:null};
  }
  function requireValid(data) {
    const result = validate(data);
    if (!result.ok) throw new Error(result.errors.join('\n'));
    return result.value;
  }
  function parse(text) {
    if (typeof text !== 'string' || text.length > MAX_BYTES || new TextEncoder().encode(text).byteLength > MAX_BYTES) throw new Error('Import a JSON document no larger than 2 MiB.');
    return requireValid(JSON.parse(text.replace(/^\uFEFF/,'')));
  }
  function stringify(data) {
    // Escaping HTML delimiters also makes JSON safe to embed in a <script type="application/json">.
    return JSON.stringify(requireValid(data),null,2)
      .replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026')
      .replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+'\n';
  }
  const api = Object.freeze({version:VERSION, maxActs:MAX_ACTS, cameras:CAMERAS, rims:RIMS, cues:CUES, layers:LAYERS, isAssetPath, isAudioPath, validate, parse, stringify});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LityfiedSceneSchema = api;
})(typeof window !== 'undefined' ? window : null);

# Glowville vendored A-Frame 1.7.1

Official release: https://github.com/aframevr/aframe/blob/v1.7.1/dist/aframe-v1.7.1.min.js. Exact upstream Git blob: `e7295c96d79d70ec21e91c7f6398ccb41bb9aa52`. Staged derivative Git blob: `edc6648bd2dbd5e58dec79186eeedecad246ceb6`. Upstream MIT notice sits at `public/glowville/AFRAME-LICENSE.txt`. Review bundled third-party notices before public distribution. The two deterministic replacements below are the only changes; no permissions are added to Glowville's CSP. The upstream source map, not shipped here, does not cover the derivative.

1. Bundled bitmap-font layout metric accessor. Instead of generating a named JavaScript getter at load time, capture the suffix in a lexical closure and look up the same property on its invocation receiver. Function-name introspection is not used by this accessor.

```js
function d(t){return new Function(["return function "+t+"() {","  return this._"+t,"}"].join("\n"))()}
// becomes
function d(t){return function(){return this["_"+t]}}
```

2. Webpack global object fallback. Select standard `globalThis`, worker/browser `self`, or browser `window`, before the legacy receiver or an empty object; no eval for feature detection. 

```js
n.g=function(){if("object"==typeof globalThis)return globalThis;try{return this||new Function("return this")()}catch(t){if("object"==typeof window)return window}}()
// becomes
n.g=function(){if("object"==typeof globalThis)return globalThis;if("object"==typeof self)return self;if("object"==typeof window)return window;return this||{}}()
```

Before release: run `node scripts/glowville-privacy-smoke.cjs` and run through real browser WebGL, interaction, remote request log, and (if supported) headset-controller targeting. No `unsafe-eval` exception should be granted.

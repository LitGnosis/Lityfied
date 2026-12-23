# Browser-local 3D animation workspace

Open `/ai-studio/scene-3d.html` (or import and call `initThree(root)`).
Real WebGL 2 renders an original, geometric studio demo figure assembled from primitive meshes. The demo is not a released franchise character or production rig. A user can orbit the camera, adjust material color and five rigid joints, use walking/signal gesture presets, save custom pose keyframes from 0–10 seconds, preview real keyframe animation, export a genuine animated glTF 2.0 binary (GLB) with geometry/materials and rotation channels, and save/load validated local pose JSON. No paid inference, camera, motion capture, upload, cloud storage or automatic publication is enabled. Camera and microphone remain denied by the existing AI Studio Permissions-Policy. This is explicitly manual rig/keyframe animation rather than recorded human movement or a skinned character pipeline.

## Third-party dependency verification

Vendor only the selected files from the official npm package `three@0.180.0`. The registry metadata declared MIT, tarball `https://registry.npmjs.org/three/-/three-0.180.0.tgz`, integrity:
`sha512-o+qycAMZrh+TsE01GqWUxUIKR1AL0S8pq7zDkYOQw8GqfX8b8VoCKYUoHbhiX5j+7hr8XsuHDVU6+gkQJQKg9w==`.
The downloaded tarball matched this SHA-512. Included original minified module/core builds, the official GLTFExporter addon with its single bare import rewritten to the same-dir local Three module, and original MIT LICENSE. No CDN, package install at runtime, model weights, or inference service. See https://threejs.org/docs/pages/GLTFExporter.html.

## Local QA

`CHROMIUM_PATH=/path/to/chromium LITYFIED_PUBLIC_BASE=/path/to/existing/public python scripts/ai-studio-3d-browser-smoke.py`

The test loads the real page under the existing AI Studio CSP and camera-denial header, exercises a real WebGL 2 canvas and motion pixels, manually adds a pose, exports and parses a real GLB 2.0 binary (meshes, scene nodes, five rotation tracks and expected duration), downloads and reimports the JSON timeline. Checks mobile/desktop widths, no storage and no new post-load requests. Device support varies; when WebGL 2 fails the editor honestly disables the renderer. Inspect actual exported assets in the destination editor before external distribution.

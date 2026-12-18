# Third-party code

The vendored files below are copied unchanged from the user's Pulso Arcade repository at commit cab6f62, to avoid runtime CDN dependencies.

- Three.js r128 — MIT, copyright Three.js authors. https://github.com/mrdoob/three.js
- PeerJS 1.5.4 — MIT, copyright PeerJS authors. https://github.com/peers/peerjs
- QR Code Generator for JavaScript — MIT, copyright 2009 Kazuhiko Arase. https://github.com/kazuhikoarase/qrcode-generator

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Webcam (optional remote dependency, v0.5)
- MediaPipe Tasks Vision 0.10.36-rc.20260613 (Google AI Edge, Apache 2.0 SDK): https://github.com/google-ai-edge/mediapipe
- SDK/WASM CDN: https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.36-rc.20260613/
- Face Landmarker model: https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
- These resources are downloaded by the browser only when enabling head tracking, not bundled or redistributed in this repository. Camera imagery is passed to a worker on-device.

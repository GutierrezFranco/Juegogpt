# Ringside Optical Lab 1
Independent local browser diagnostic, not a release of the boxing game.

## How to test
1. On the PC, open this directory through HTTPS and allow the webcam. Select a camera and 1080p (or 720p if processing is too slow).
2. Open each QR with its corresponding iPhone (13 Pro Max/14 Pro Max). The large patterns are optical identifiers; they are not QR codes and do not require PeerJS or sensor permissions. Keep the phones upright, screens towards the camera, without covering the black pattern. Tap the optional sensor button to send motion readings by PeerJS and request wake lock.
3. Optional: put one screen square to the lens, centered, at a measured 70 cm (editable) and click *Medir lente*. This estimates the focal length, not full intrinsic/lens distortion calibration. Without it, a nominal 65° horizontal field of view is used.
4. Both IDs should appear with depth, image size, tilt and estimated velocity. Mark guard, move each hand towards and away from the camera. Run the 20-second guided test. The result reports sample coverage, reader throughput, processing pipeline delay (not total end-to-end latency), largest observed detection gap and depth excursion.
5. Copy the diagnostic or share a screenshot. No actual force, body tracking, opponent or fight simulation is included. No image is sent to the network.

## Notes
- Each 5×5 pattern has a black border. The two custom codewords and their rotations have a minimum Hamming separation of 11. Decoder allows at most one data-bit error. Marker physical size assumes the active screen width of the two Pro Max models (71.25 mm), with the black square occupying 7/8 of it. The phone optionally sends its rendered-size estimate.
- Planar homography yields camera-relative metric translation for an estimated focal length and known marker size; reprojection refinement rejects very small/edge-on/bad fits. Typical corner quantization, glare, display refresh, lens distortion, occlusion and fast motion can materially affect real accuracy. This does not infer position while the marker is hidden.
- Worker analyzes full resolution periodically and reacquires immediately after a loss, with padded tracking windows between full scans. No body-landmark model is loaded in this test.
- Node test.cjs: synthetic raster marker/rotation/depth, focal calibration and reacquisition tests. Real hardware is not represented by the synthetic images.
- Vendor: js-aruco2 2.0.0, aruco.js, cv.js and associated license in vendor/. Existing PeerJS and QR libraries are reused from the repository.

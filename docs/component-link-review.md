# Component engine and phone sensor review

This branch extends the Beatbox line, which includes the main app at 510870f. The live cockpit has its own review branch. No production deployment is required to test the changes.

## Listen

In Synth Studio choose an editable combustion preset and select **Use component engine**. The component engine replaces the audible legacy mix while enabled. The prior source stack is preserved. Switch between six engines and use the selector to adjust one strip at a time. Supercharger and sub-bass start at zero gain. Only the turbo inline six has a turbine channel. Depth changes spectral balance. Stereo pan works independently of depth.

The optional EnginePatch.components field carries version 1, engine ID, a disabled firing-slot bitmask (least significant bit first), and strips keyed by the names in components.ts. Missing strips get defaults. Mute overrides solo. The worklet accepts mix-v1 with three floats per strip in buses order (left gain, right gain, signed depth), a mask, and a 15 ms time constant. A shift edge cuts combustion for 100 ms. The adapter voice is excluded.

Run node scripts/component-audition.mjs /tmp/auditions for the 15-second scene, from start through a parked rev, pull, shift, lift and stop. Stems have independent listening gains and cannot be summed to reproduce the mix. Run npm run render:snippets then node scripts/gen-preview-trims.mjs after changing built-ins.

## Phone test

Use HTTPS and open #/sensor-test while parked. Select the phone audio route in the operating system and keep the page visible. Start audio and sensors. The local test uses an inline six and requests location, motion and screen wake lock. The browser may suspend audio when hidden. This test does not pair devices.

Telemetry v1 is a peer-only JSON array of version, sequence, speed in m/s, longitudinal and lateral acceleration in m/s², yaw in degrees/s, jerk in m/s³, pedal fraction and reverse bit. No coordinates or timestamps cross this boundary. Instantiate a new Receiver for every authenticated session. Use a local monotonic clock in milliseconds. Reject duplicates, mark loss after 350 ms and complete the blend back to the local car input by 1250 ms. The phone predictor stops after three seconds without fresh speed. WheelReader is an optional adapter interface.

The separate reliable command type in control.ts specifies the intended session messages. The original Phone Link source must supply pairing, authenticated transport, validation and state ownership before commands can be enabled. No relay or discovery code is shipped by this module. Sensor accuracy, latency, hands-off reconnect and background behavior require device testing.

## Standalone phone audio

Open #/link or #/phone while parked. Select a sound pack and route the phone to the desired speaker through system settings. Start sound requests motion and GPS. The phone runs the sound engine and its RPM and gear calculations without rendering a cockpit. GPS is the fallback while waiting for calibration. Keep the page visible.

Automatic compensation reads AudioContext.outputLatency twice per second. If unavailable, the lead defaults to zero. Manual mode overrides the estimate for the session, from 0 to 350 ms. Prediction extrapolates speed from calibrated longitudinal acceleration and adjusts the RPM target in the current gear. Rapid acceleration changes reduce confidence. No prediction occurs from rest or from stale motion. RPM correction pauses during shifts. Prediction cannot eliminate Bluetooth buffering or anticipate a sudden pedal change. Check the actual route on hardware.

Tandem operation requires the original Phone Link transport. A future connected display should use measured current speed, independent of any audio prediction.

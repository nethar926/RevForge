# RevForge for iPhone and iPad

Native audio-only beta 0.1.0 for iOS 17 and later. This first target has a procedural inline six, a parked route-delay check, and local motion and GPS input. It has no pairing, account, microphone, or cloud telemetry. The web sound library remains separate.

## Upload

Use a Mac with current Xcode selected and the owner's Apple Developer account signed in under Xcode Settings → Accounts. Run `bash ios/Upload.command` from the repository root. This archives and uploads to the existing RevForge record with automatic signing. It does not submit the app for sale. After processing, open TestFlight in App Store Connect and assign the build to the internal tester. For subsequent builds, set up the shared RevForge scheme in Xcode Cloud with an iOS Archive action for TestFlight and an internal testing post-action.

## Parked check

1. Set a low volume and select the cabin stereo in Control Center. Start sound and check the output name. Speed and motion stay on device. Location is optional for the click test.
2. Tap Play sync click several times while parked. Use manual compensation to match the indicator to the sound in 5 ms steps. A click after the indicator means increase the delay. Compare against the phone speaker. This is a perceptual alignment exercise, not a microphone measurement.
3. Lock the phone for a minute and listen for continued idle. Unlock and check the route. Test disconnect and interruption recovery before relying on background behavior. Stop sound to end the session.
4. Manual timing resets when the output changes. Prediction advances continuous speed changes by at most 350 ms and 1.5 m/s. Sudden inputs still encounter Bluetooth buffering. A stale speed fix returns the voice to idle. Motion availability under lock is device dependent.

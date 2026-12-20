import SwiftUI
import UIKit
import Combine
import AVFoundation
import AVKit
import CoreLocation
import CoreMotion
import simd

private final class Voice: @unchecked Sendable {
    let motor: OpaquePointer
    init?(_ rate: Double) {
        guard let ptr = RFCreate(rate) else { return nil }
        motor = ptr
    }
    deinit { RFDelete(motor) }
}

final class Player: NSObject, ObservableObject, CLLocationManagerDelegate {
    @Published var playing = false
    @Published var output = "System output"
    @Published var latency = 0
    @Published var manual = false
    @Published var delay = 150.0
    @Published var message = "Connect your speaker, then start sound."
    @Published var marker = false
    @Published var checking = false
    @Published var moving = false
    private let session = AVAudioSession.sharedInstance()
    private let location = CLLocationManager()
    private let motion = CMMotionManager()
    private var engine: AVAudioEngine?
    private var voice: Voice?
    private var clock: Timer?
    private var direction: SIMD3<Double>?
    private var pull = SIMD3<Double>.zero
    private var lastFix = -Double.infinity, lastMotion = -Double.infinity
    private var speed = 0.0, lastSpeed = 0.0, accel = 0.0, gpsAccel = 0.0
    private var resumeAfterCall = false
    private var routeID = ""
    private var markerTask: DispatchWorkItem?
    private var now: Double { ProcessInfo.processInfo.systemUptime }
    var lead: Int { manual ? Int(delay) : min(350,latency) }

    override init() {
        super.init()
        location.delegate = self
        location.activityType = .automotiveNavigation
        location.desiredAccuracy = kCLLocationAccuracyBest
        location.showsBackgroundLocationIndicator = true
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(routeChanged(_:)), name: AVAudioSession.routeChangeNotification, object: session)
        center.addObserver(self, selector: #selector(interruption(_:)), name: AVAudioSession.interruptionNotification, object: session)
        refresh()
    }

    private func refresh() {
        let port = session.currentRoute.outputs.first
        if routeID != port?.uid {
            routeID = port?.uid ?? ""
            manual = false
        }
        output = port?.portName ?? "System output"
        latency = max(0,Int((session.outputLatency * 1000).rounded()))
    }

    func start() {
        guard !playing else { return }
        do {
            try session.setCategory(.playback, mode: .default)
            try? session.setPreferredIOBufferDuration(0.005)
            try session.setActive(true)
            refresh()
            let graph = AVAudioEngine()
            let rate = session.sampleRate
            guard let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1),
                  let source = Voice(rate) else { throw NSError(domain: "Audio format", code: 1) }
            let node = AVAudioSourceNode(format: format) { _, _, frames, list in
                let buffers = UnsafeMutableAudioBufferListPointer(list)
                guard let data = buffers[0].mData else { return -50 }
                RFRender(source.motor, data.assumingMemoryBound(to: Float.self), frames)
                return noErr
            }
            graph.attach(node)
            graph.connect(node, to: graph.mainMixerNode, format: format)
            graph.prepare()
            try graph.start()
            engine = graph
            voice = source
            playing = true
            message = "Idle · waiting for speed"
            if location.authorizationStatus == .notDetermined { location.requestWhenInUseAuthorization() }
            beginLocation()
            motion.deviceMotionUpdateInterval = 1.0 / 50
            if motion.isDeviceMotionAvailable {
                motion.startDeviceMotionUpdates(to: .main) { [weak self] sample, _ in
                    guard let self, self.playing, let sample else { return }
                    let dt = max(0,min(0.06,self.now-self.lastMotion))
                    self.lastMotion = self.now
                    let a = sample.userAcceleration, g = sample.gravity
                    let gravity = SIMD3(g.x,g.y,g.z)
                    let raw = SIMD3(a.x,a.y,a.z)
                    let flat = (raw - gravity * simd_dot(raw,gravity)) * 9.81
                    if self.direction == nil && abs(sample.rotationRate.z) < 0.15 {
                        self.pull += flat * dt
                    }
                    if let axis = self.direction {
                        self.accel += (max(-9,min(7,simd_dot(flat,axis)))-self.accel) * min(1,dt*10)
                        self.speed = max(0,self.speed+self.accel*dt)
                    }
                    self.drive()
                }
            }
            clock = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self] _ in
                self?.drive()
                self?.refresh()
            }
        } catch {
            stop()
            message = error.localizedDescription
        }
    }

    func stop() {
        playing = false
        clock?.invalidate()
        markerTask?.cancel()
        checking = false
        marker = false
        motion.stopDeviceMotionUpdates()
        location.stopUpdatingLocation()
        location.allowsBackgroundLocationUpdates = false
        engine?.stop()
        engine = nil
        voice = nil
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        lastFix = -.infinity
        lastMotion = -.infinity
        speed = 0
        gpsAccel = 0
        resetMount()
        message = "Stopped"
    }

    func resetMount() {
        direction = nil
        pull = .zero
        accel = 0
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) { beginLocation() }
    private func beginLocation() {
        guard playing else { return }
        switch location.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse:
            location.allowsBackgroundLocationUpdates = true
            location.startUpdatingLocation()
        case .denied, .restricted: message = "Location unavailable · parked audio only"
        default: break
        }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard playing, let fix = locations.last, fix.speed >= 0,
              abs(fix.timestamp.timeIntervalSinceNow) < 2 else { return }
        let dt = now-lastFix
        let delta = fix.speed-lastSpeed
        gpsAccel = dt > 0.1 && dt < 3 ? max(-8,min(6,delta/dt)) : 0
        if direction == nil && dt < 3 && delta > 0.8 && simd_length(pull) > 0.5 {
            direction = simd_normalize(pull)
        }
        pull = .zero
        speed = dt < 3 ? speed*0.22 + fix.speed*0.78 : fix.speed
        lastFix = now
        lastSpeed = fix.speed
        moving = fix.speed > 0.5
        message = direction == nil ? "GPS · learning mount" : "Motion + GPS"
        drive()
    }

    private func drive() {
        guard let voice else { return }
        guard now-lastFix < 3 else {
            RFDrive(voice.motor,800,0)
            if lastFix.isFinite { message = "Speed lost · idle" }
            return
        }
        let a = direction != nil && now-lastMotion < 0.25 ? accel : gpsAccel
        let correction = speed < 0.5 ? 0 : min(1.5,max(-1.5,a*Double(lead)/1000))
        let projected = max(0,speed+correction)
        let load = max(0,min(1,a/4))
        RFDrive(voice.motor,Float(800+projected*115+1000*load),Float(load))
    }

    func ping() {
        guard let voice, !moving, !checking else { return }
        markerTask?.cancel()
        checking = false
        marker = false
        checking = true
        RFClick(voice.motor)
        let work = DispatchWorkItem { [weak self] in
            self?.marker = true
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
            DispatchQueue.main.asyncAfter(deadline: .now()+0.16) { self?.marker = false; self?.checking = false }
        }
        markerTask = work
        DispatchQueue.main.asyncAfter(deadline: .now()+Double(lead)/1000, execute: work)
    }

    @objc private func routeChanged(_ note: Notification) {
        let reason = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
        DispatchQueue.main.async {
            self.refresh()
            if self.playing && (reason == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue || self.engine?.isRunning == false) {
                self.stop()
                self.message = "Output changed · tap Start to resume"
            }
        }
    }

    @objc private func interruption(_ note: Notification) {
        guard let type = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt else { return }
        let options = note.userInfo?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0
        DispatchQueue.main.async {
            if type == AVAudioSession.InterruptionType.began.rawValue {
                self.resumeAfterCall = self.playing
                if self.playing { self.stop(); self.message = "Playback interrupted" }
            } else {
                if self.resumeAfterCall && AVAudioSession.InterruptionOptions(rawValue: options).contains(.shouldResume) { self.start() }
                self.resumeAfterCall = false
            }
        }
    }
}

struct OutputPicker: UIViewRepresentable {
    func makeUIView(context: Context) -> AVRoutePickerView { AVRoutePickerView() }
    func updateUIView(_ uiView: AVRoutePickerView, context: Context) {}
}

@main
struct RevForgeApp: App {
    @StateObject private var audio = Player()
    var body: some Scene {
        WindowGroup {
            NavigationStack {
                List {
                    Section("Inline six") {
                        HStack {
                            Label(audio.output, systemImage: "speaker.wave.2")
                            Spacer()
                            OutputPicker().frame(width: 48,height: 48).accessibilityLabel("Audio output")
                        }
                        Button(action: { if audio.playing {audio.stop()} else {audio.start()} }) {
                            Label(audio.playing ? "Stop sound" : "Start sound",systemImage: audio.playing ? "stop.fill" : "play.fill")
                                .frame(maxWidth: .infinity,minHeight: 52)
                        }.buttonStyle(.borderedProminent).tint(audio.playing ? .red : .indigo)
                        Text(audio.message)
                    }
                    Section {
                        LabeledContent("Output estimate",value: audio.playing ? "\(audio.latency) ms" : "—")
                        Toggle("Manual compensation",isOn: $audio.manual)
                        if audio.manual {
                            Slider(value: $audio.delay,in: 0...350,step: 5)
                                .accessibilityLabel("Delay in milliseconds")
                        }
                        LabeledContent("Prediction",value: "\(audio.lead) ms")
                        Button(action: audio.ping) {
                            Label("Play sync click",systemImage: audio.marker ? "circle.fill" : "circle")
                                .frame(minHeight: 48)
                        }
                        .disabled(audio.checking)
                        Button("Re-zero mount",action: audio.resetMount).frame(minHeight: 48)
                    } header: { Text("Parked calibration") } footer: {
                        Text("Start at low volume. Compare the click with the tap and circle. If the click comes later, increase the manual delay. If it comes first, decrease it. The estimate is approximate.")
                    }.disabled(!audio.playing || audio.moving)
                    Text("Start while parked. Lock the screen to check playback. Stop sound to end motion and location updates. Speed is processed on this device.")
                        .font(.footnote)
                }.navigationTitle("RevForge")
            }
        }
    }
}

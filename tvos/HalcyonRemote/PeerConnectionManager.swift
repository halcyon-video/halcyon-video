import AVFoundation
import Foundation
@preconcurrency import WebRTC

/// The WebRTC half of a Remote Play session: one answering peer connection, the
/// host's video track, and the input data channel.
///
/// The store is always the OFFERER (`src/remote-play.ts` calls `createOffer` the
/// moment a viewer says hello), so this side never negotiates — it answers, adds
/// candidates, and renders. There is no local media at all: nothing is captured
/// on the Apple TV, which is also why the audio session below asks for playback
/// rather than play-and-record.
///
/// Threading: libwebrtc calls its delegates on its own signaling thread. The
/// class is main-actor bound, the delegate methods are not, and each of them does
/// nothing but hop across. An event is ignored unless it comes from the peer
/// connection in use now: one that was just closed still has news in flight, and
/// its `closed` must not be read as the new session failing.
@MainActor
final class PeerConnectionManager: NSObject {

    // MARK: - Callbacks

    /// The host's video track, once one exists. Handed straight to the renderer.
    var onVideoTrack: ((RTCVideoTrack) -> Void)?
    /// One locally gathered candidate, or nil for "done gathering" — which the
    /// protocol says to forward as an explicit JSON null.
    var onLocalCandidate: ((IceCandidateSpec?) -> Void)?
    var onConnectionState: ((RTCPeerConnectionState) -> Void)?
    /// `{"t":"state","playback":bool}` from the host: are these frames a film?
    var onPlaybackState: ((Bool) -> Void)?

    // MARK: - Factory
    //
    // Exactly one factory for the whole process. Each one spins up its own
    // worker threads and audio device module, and the SDK's own guidance is to
    // keep a single instance alive rather than build one per connection.

    private static let factory: RTCPeerConnectionFactory = {
        _ = RTCInitializeSSL()
        return RTCPeerConnectionFactory(
            encoderFactory: RTCDefaultVideoEncoderFactory(),
            decoderFactory: RTCDefaultVideoDecoderFactory()
        )
    }()

    /// Neither the offer nor the answer needs a constraint: the host decides
    /// what it sends, and this side receives whatever arrives.
    private static let emptyConstraints = RTCMediaConstraints(
        mandatoryConstraints: nil, optionalConstraints: nil
    )

    // MARK: - State

    private var peer: RTCPeerConnection?
    private var channel: RTCDataChannel?
    /// Tracks already handed up: up to three routes report the same one.
    private var deliveredTrackIds = Set<String>()

    /// Last reported peer state, so the session loop can ask rather than having
    /// to remember every callback.
    private(set) var connectionState: RTCPeerConnectionState = .new

    var isDataChannelOpen: Bool { channel?.readyState == .open }

    // MARK: - Session

    /// Answer the host's offer. Returns the answer SDP to post back through the
    /// signaling mailbox.
    func accept(offerSDP: String, iceServers: [IceServerSpec]) async throws -> String {
        close()

        let config = RTCConfiguration()
        config.iceServers = iceServers.map {
            RTCIceServer(urlStrings: $0.urls, username: $0.username, credential: $0.credential)
        }
        config.sdpSemantics = .unifiedPlan
        // The host gathers continually and re-sends candidates after a
        // renegotiation; matching it keeps a mid-session network change (the TV
        // moving from wired to WiFi) recoverable without a fresh offer.
        config.continualGatheringPolicy = .gatherContinually
        config.bundlePolicy = .maxBundle
        config.rtcpMuxPolicy = .require

        guard let peer = Self.factory.peerConnection(
            with: config, constraints: Self.emptyConstraints, delegate: self
        ) else {
            throw PeerError.connectionRefused
        }
        self.peer = peer
        connectionState = .new

        try await setRemote(RTCSessionDescription(type: .offer, sdp: offerSDP), on: peer)
        let answer = try await makeAnswer(on: peer)
        try await setLocal(RTCSessionDescription(type: .answer, sdp: answer), on: peer)
        // Closed or replaced while this was waiting: the answer belongs to
        // nobody, and its tracks must not reach the screen.
        guard self.peer === peer else { throw PeerError.superseded }
        // Belt and braces: whichever of the two "a track arrived" delegate
        // routes libwebrtc takes for this SDK version, the receivers exist by
        // the time the answer is applied.
        for receiver in peer.receivers {
            if let track = receiver.track as? RTCVideoTrack { deliver(track, from: peer) }
        }
        return answer
    }

    /// One candidate from the host. Failures are ignored on purpose: a stale
    /// candidate arriving after a re-offer is normal, and the browser client
    /// swallows the same error.
    func add(candidate: IceCandidateSpec) {
        peer?.add(
            RTCIceCandidate(
                sdp: candidate.sdp, sdpMLineIndex: candidate.sdpMLineIndex, sdpMid: candidate.sdpMid
            )
        ) { @Sendable error in
            if let error { Log.info("candidate not used: \(error.localizedDescription)") }
        }
    }

    func close() {
        channel?.close()
        peer?.close()
        channel = nil
        peer = nil
        deliveredTrackIds.removeAll()
        connectionState = .closed
    }

    // MARK: - Input

    /// One input message on the data channel.
    ///
    /// `droppable` implements the protocol's backpressure rule: the channel is
    /// ordered and reliable, so anything queued behind a stall is applied in a
    /// burst once it clears — which reads as the store running away from you.
    /// Key repeats are the droppable case; a real press or release never is.
    @discardableResult
    func send(_ message: [String: Any], droppable: Bool = false) -> Bool {
        guard let channel, channel.readyState == .open else { return false }
        if droppable && channel.bufferedAmount > 2048 { return false }
        guard let data = try? JSONSerialization.data(withJSONObject: message) else { return false }
        return channel.sendData(RTCDataBuffer(data: data, isBinary: false))
    }

    /// The host's one message, `{"t":"state","playback":bool}`. Nil for anything
    /// else, so a message type added later is ignored rather than misread.
    nonisolated static func playbackState(from data: Data) -> Bool? {
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              object["t"] as? String == "state" else { return nil }
        return object["playback"] as? Bool ?? false
    }

    // MARK: - Audio session

    /// Route the host's audio mix to the TV.
    ///
    /// Left at its default the SDK configures play-AND-record, because its usual
    /// job is a call. This client captures nothing, and a record category on an
    /// Apple TV asks for a microphone that generally isn't there. Playback +
    /// movie playback is the honest description of what this app does.
    static func configureAudioSession() {
        let config = RTCAudioSessionConfiguration.webRTC()
        config.category = AVAudioSession.Category.playback.rawValue
        config.mode = AVAudioSession.Mode.moviePlayback.rawValue
        config.categoryOptions = []
        RTCAudioSessionConfiguration.setWebRTC(config)

        let session = RTCAudioSession.sharedInstance()
        session.lockForConfiguration()
        do {
            try session.setConfiguration(config, active: true)
        } catch {
            Log.error("audio session: \(error.localizedDescription)")
        }
        session.unlockForConfiguration()
    }

    // MARK: - SDP plumbing
    //
    // The SDK is completion-handler based. These three wrappers are the only
    // reason the session loop above can read as a straight line. The handlers
    // run on the SDK's thread, hence `@Sendable`; only strings and errors cross.

    private func setRemote(_ sdp: RTCSessionDescription, on peer: RTCPeerConnection) async throws {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            peer.setRemoteDescription(sdp) { @Sendable error in
                if let error { cont.resume(throwing: error) } else { cont.resume(returning: ()) }
            }
        }
    }

    private func setLocal(_ sdp: RTCSessionDescription, on peer: RTCPeerConnection) async throws {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            peer.setLocalDescription(sdp) { @Sendable error in
                if let error { cont.resume(throwing: error) } else { cont.resume(returning: ()) }
            }
        }
    }

    private func makeAnswer(on peer: RTCPeerConnection) async throws -> String {
        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<String, Error>) in
            peer.answer(for: Self.emptyConstraints) { @Sendable answer, error in
                if let text = answer?.sdp {
                    cont.resume(returning: text)
                } else {
                    cont.resume(throwing: error ?? PeerError.noAnswer)
                }
            }
        }
    }

    // MARK: - Events, back on the main actor

    private func deliver(_ track: RTCVideoTrack, from source: RTCPeerConnection) {
        guard source === peer, deliveredTrackIds.insert(track.trackId).inserted else { return }
        onVideoTrack?(track)
    }

    private func forward(_ candidate: IceCandidateSpec?, from source: RTCPeerConnection) {
        guard source === peer else { return }
        onLocalCandidate?(candidate)
    }

    private func report(_ state: RTCPeerConnectionState, from source: RTCPeerConnection) {
        guard source === peer, connectionState != state else { return }
        connectionState = state
        onConnectionState?(state)
    }

    private func adopt(_ dataChannel: RTCDataChannel, from source: RTCPeerConnection) {
        guard source === peer else { return }
        channel = dataChannel
    }

    private func report(playback: Bool, from source: RTCDataChannel) {
        guard source === channel else { return }
        onPlaybackState?(playback)
    }
}

enum PeerError: Error {
    case connectionRefused
    case noAnswer
    case superseded
}

// MARK: - RTCPeerConnectionDelegate

extension PeerConnectionManager: RTCPeerConnectionDelegate {

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didGenerate candidate: RTCIceCandidate) {
        let spec = IceCandidateSpec(
            sdp: candidate.sdp, sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex
        )
        Task { @MainActor in self.forward(spec, from: peerConnection) }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceGatheringState) {
        // "Complete" is how the ObjC SDK spells the browser's null candidate;
        // the host reads that null as end-of-gathering.
        guard newState == .complete else { return }
        Task { @MainActor in self.forward(nil, from: peerConnection) }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCPeerConnectionState) {
        Task { @MainActor in self.report(newState, from: peerConnection) }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didOpen dataChannel: RTCDataChannel) {
        // The host opens exactly one channel ("input") and keeps it for the life
        // of the session; this side only ever receives it. The delegate is set
        // here, not after the hop: the host may speak the moment it opens.
        dataChannel.delegate = self
        Task { @MainActor in self.adopt(dataChannel, from: peerConnection) }
    }

    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didAdd stream: RTCMediaStream) {
        guard let track = stream.videoTracks.first else { return }
        Task { @MainActor in self.deliver(track, from: peerConnection) }
    }

    nonisolated func peerConnection(
        _ peerConnection: RTCPeerConnection,
        didAdd rtpReceiver: RTCRtpReceiver,
        streams mediaStreams: [RTCMediaStream]
    ) {
        guard let track = rtpReceiver.track as? RTCVideoTrack else { return }
        Task { @MainActor in self.deliver(track, from: peerConnection) }
    }

    /// The ICE state is a second witness to the peer connection state above. It
    /// only ever promotes to connected or reports a terminal failure: ICE
    /// `disconnected` is routinely transient, and treating it as a drop would
    /// restart sessions that were about to recover on their own.
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceConnectionState) {
        Log.info("ice \(newState.rawValue)")
        let state: RTCPeerConnectionState
        switch newState {
        case .connected, .completed: state = .connected
        case .failed: state = .failed
        case .closed: state = .closed
        default: return
        }
        Task { @MainActor in self.report(state, from: peerConnection) }
    }

    // The rest of the protocol is required by Obj-C and uninteresting here: this
    // side never renegotiates and never removes a stream it added.
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didChange stateChanged: RTCSignalingState) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
    nonisolated func peerConnection(_ peerConnection: RTCPeerConnection, didRemove candidates: [RTCIceCandidate]) {}
    nonisolated func peerConnectionShouldNegotiate(_ peerConnection: RTCPeerConnection) {}
}

// MARK: - RTCDataChannelDelegate

extension PeerConnectionManager: RTCDataChannelDelegate {

    nonisolated func dataChannelDidChangeState(_ dataChannel: RTCDataChannel) {
        Log.info("data channel \(dataChannel.readyState.rawValue)")
    }

    nonisolated func dataChannel(_ dataChannel: RTCDataChannel, didReceiveMessageWith buffer: RTCDataBuffer) {
        guard !buffer.isBinary, let playback = Self.playbackState(from: buffer.data) else { return }
        Task { @MainActor in self.report(playback: playback, from: dataChannel) }
    }
}

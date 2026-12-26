import Foundation
@preconcurrency import WebRTC
@testable import HalcyonRemote

/// A store server in the test process: the `/__remote/*` routes, answered from
/// memory. No socket is opened, so no port and no permission is needed.
final class StubStore: @unchecked Sendable {

    /// Every store has an address of its own. A session says goodbye after it has
    /// stopped, and on a shared address that would reach the next test's store.
    let origin = URL(string: "http://store-\(UUID().uuidString.lowercased()).invalid:1420")!

    private static let directoryLock = NSLock()
    nonisolated(unsafe) private static var directory: [String: StubStore] = [:]

    fileprivate static func at(_ url: URL) -> StubStore? {
        directoryLock.withLock { directory[url.host ?? ""] }
    }

    private let lock = NSLock()
    private var outbox: [[String: Any]] = []
    private var received: [[String: Any]] = []
    private let status: (code: Int, body: [String: Any])
    private let instance: (code: Int, body: [String: Any])
    /// What the host does with each signal the client posts.
    var onSignal: ((_ type: String, _ payload: [String: Any]?) -> Void)?

    init(
        status: (code: Int, body: [String: Any]),
        instance: (code: Int, body: [String: Any]) = (500, [:])
    ) {
        self.status = status
        self.instance = instance
        Self.directoryLock.withLock { Self.directory[origin.host ?? ""] = self }
    }

    func client() -> SignalingClient {
        SignalingClient(base: origin, protocolClasses: [StubStoreProtocol.self])
    }

    /// Put a message in the client's mailbox, for its next poll.
    func post(_ type: String, _ payload: [String: Any]?) {
        lock.withLock { outbox.append(["from": "host", "type": type, "payload": payload ?? NSNull()]) }
    }

    /// The signals the client has sent, in the order they arrived here.
    var signalTypes: [String] { lock.withLock { received.compactMap { $0["type"] as? String } } }

    fileprivate func answer(_ path: String, _ body: Data) -> (Int, [String: Any]) {
        switch path {
        case "/__remote/status":
            return status
        case "/__remote/instance":
            return instance
        case "/__remote/poll":
            let messages = lock.withLock { () -> [[String: Any]] in
                defer { outbox = [] }
                return outbox
            }
            return (200, ["msgs": messages])
        case "/__remote/send":
            let signal = (try? JSONSerialization.jsonObject(with: body)) as? [String: Any] ?? [:]
            lock.withLock { received.append(signal) }
            onSignal?(signal["type"] as? String ?? "", signal["payload"] as? [String: Any])
            return (200, [:])
        default:
            return (404, [:])
        }
    }
}

final class StubStoreProtocol: URLProtocol, @unchecked Sendable {

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func stopLoading() {}

    override func startLoading() {
        let path = request.url?.path ?? ""
        let body = Self.body(of: request)
        // A poll is held briefly, as the real one is, or the client's loop spins.
        let delay = path.hasSuffix("/poll") ? 0.05 : 0
        DispatchQueue.global().asyncAfter(deadline: .now() + delay) { self.finish(path, body) }
    }

    private func finish(_ path: String, _ body: Data) {
        guard let url = request.url, let store = StubStore.at(url) else { return }
        let (code, json) = store.answer(path, body)
        let response = HTTPURLResponse(url: url, statusCode: code, httpVersion: nil, headerFields: nil)!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: (try? JSONSerialization.data(withJSONObject: json)) ?? Data())
        client?.urlProtocolDidFinishLoading(self)
    }

    /// URLSession turns a request's body into a stream before a protocol sees it.
    private static func body(of request: URLRequest) -> Data {
        if let data = request.httpBody { return data }
        guard let stream = request.httpBodyStream else { return Data() }
        stream.open()
        defer { stream.close() }
        var data = Data()
        var buffer = [UInt8](repeating: 0, count: 4096)
        while true {
            let count = stream.read(&buffer, maxLength: buffer.count)
            if count <= 0 { return data }
            data.append(buffer, count: count)
        }
    }
}

/// The offering half, as `src/remote-play.ts` plays it: one video track, one
/// "input" channel, and no patience for a candidate that beats the answer.
final class StubHost: NSObject, @unchecked Sendable {

    private let store: StubStore
    private let factory: RTCPeerConnectionFactory
    private let lock = NSLock()
    private var peer: RTCPeerConnection?
    private var channel: RTCDataChannel?
    private var heard: [[String: Any]] = []

    var messages: [[String: Any]] { lock.withLock { heard } }

    init(store: StubStore) {
        self.store = store
        _ = RTCInitializeSSL()
        factory = RTCPeerConnectionFactory()
        super.init()
        store.onSignal = { [weak self] type, payload in self?.handle(type, payload) }
    }

    func say(_ message: String) {
        let channel = lock.withLock { self.channel }
        _ = channel?.sendData(RTCDataBuffer(data: Data(message.utf8), isBinary: false))
    }

    func close() {
        lock.withLock { self.peer }?.close()
    }

    private func handle(_ type: String, _ payload: [String: Any]?) {
        let peer = lock.withLock { self.peer }
        switch type {
        case "hello":
            if peer == nil { offer() }
        case "answer":
            guard let sdp = payload?["sdp"] as? String else { return }
            peer?.setRemoteDescription(RTCSessionDescription(type: .answer, sdp: sdp)) { _ in }
        case "ice":
            guard let payload, let candidate = IceCandidateSpec(payload: payload) else { return }
            peer?.add(RTCIceCandidate(
                sdp: candidate.sdp, sdpMLineIndex: candidate.sdpMLineIndex, sdpMid: candidate.sdpMid
            )) { _ in }
        default:
            break
        }
    }

    private func offer() {
        let config = RTCConfiguration()
        config.sdpSemantics = .unifiedPlan
        let none = RTCMediaConstraints(mandatoryConstraints: nil, optionalConstraints: nil)
        guard let peer = factory.peerConnection(with: config, constraints: none, delegate: self) else { return }
        peer.add(factory.videoTrack(with: factory.videoSource(), trackId: "store"), streamIds: ["store"])
        let channel = peer.dataChannel(forLabel: "input", configuration: RTCDataChannelConfiguration())
        channel?.delegate = self
        lock.withLock {
            self.peer = peer
            self.channel = channel
        }
        peer.offer(for: none) { [store] offer, _ in
            guard let offer else { return }
            peer.setLocalDescription(offer) { _ in store.post("offer", ["sdp": offer.sdp]) }
        }
    }
}

extension StubHost: RTCPeerConnectionDelegate, RTCDataChannelDelegate {
    func peerConnection(_ peerConnection: RTCPeerConnection, didGenerate candidate: RTCIceCandidate) {
        store.post("ice", IceCandidateSpec(
            sdp: candidate.sdp, sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex
        ).json)
    }
    func peerConnection(_ peerConnection: RTCPeerConnection, didChange stateChanged: RTCSignalingState) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceConnectionState) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didChange newState: RTCIceGatheringState) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didAdd stream: RTCMediaStream) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didRemove stream: RTCMediaStream) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didRemove candidates: [RTCIceCandidate]) {}
    func peerConnection(_ peerConnection: RTCPeerConnection, didOpen dataChannel: RTCDataChannel) {}
    func peerConnectionShouldNegotiate(_ peerConnection: RTCPeerConnection) {}

    func dataChannelDidChangeState(_ dataChannel: RTCDataChannel) {}
    func dataChannel(_ dataChannel: RTCDataChannel, didReceiveMessageWith buffer: RTCDataBuffer) {
        guard let message = (try? JSONSerialization.jsonObject(with: buffer.data)) as? [String: Any] else { return }
        lock.withLock { heard.append(message) }
    }
}

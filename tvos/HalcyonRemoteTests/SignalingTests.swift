import XCTest
@testable import HalcyonRemote

/// The wire format of `docs/remote-play-protocol.md`, asserted. A wrong field
/// name here fails silently on a television: the host ignores what it does not
/// recognise, and the viewer sees "Connecting…" forever.
final class SignalingTests: XCTestCase {

    private func data(_ json: String) -> Data { Data(json.utf8) }

    // MARK: - Status

    func testStatusFromTheProtocolDocument() {
        let status = SignalingClient.parseStatus(data("""
        { "hostOnline": true,
          "instances": { "cap": 2, "running": 1, "seeded": true },
          "iceServers": [{ "urls": "stun:stun.example.com:19302" }] }
        """))
        XCTAssertEqual(status, RemoteStatus(
            hostOnline: true, instanceCap: 2, instancesRunning: 1, seeded: true,
            iceServers: [IceServerSpec(urls: ["stun:stun.example.com:19302"], username: nil, credential: nil)]
        ))
        XCTAssertEqual(status?.supportsPrivateInstances, true)
    }

    func testStatusFromAnOlderServerHasNoPrivateStores() {
        let status = SignalingClient.parseStatus(data(#"{ "hostOnline": false }"#))
        XCTAssertEqual(status?.hostOnline, false)
        XCTAssertEqual(status?.supportsPrivateInstances, false)
        XCTAssertEqual(status?.iceServers, [])
    }

    func testStatusThatIsNotJSONIsNil() {
        XCTAssertNil(SignalingClient.parseStatus(data("<html>")))
        XCTAssertNil(SignalingClient.parseStatus(data("[]")))
    }

    func testTurnEntryKeepsItsCredentialsAndUnusableEntriesAreDropped() {
        let servers = SignalingClient.parseIceServers([
            ["urls": ["turn:a:3478", "turn:a:3478?transport=tcp"], "username": "u", "credential": "c"],
            ["urls": [String]()],
            ["username": "no urls"],
        ] as [[String: Any]])
        XCTAssertEqual(servers, [
            IceServerSpec(urls: ["turn:a:3478", "turn:a:3478?transport=tcp"], username: "u", credential: "c"),
        ])
    }

    // MARK: - Poll

    func testPollMessages() throws {
        let messages = try SignalingClient.parseMessages(data("""
        { "msgs": [
          { "from": "host", "type": "offer", "payload": { "sdp": "v=0" } },
          { "from": "host", "type": "ice", "payload": null },
          { "from": "host" },
          { "type": "bye" } ] }
        """))
        XCTAssertEqual(messages.map(\.type), ["offer", "ice", "bye"])
        XCTAssertEqual(messages[0].payload?["sdp"] as? String, "v=0")
        XCTAssertNil(messages[1].payload)
        XCTAssertTrue(try SignalingClient.parseMessages(data(#"{ "msgs": [] }"#)).isEmpty)
        XCTAssertThrowsError(try SignalingClient.parseMessages(data("[]")))
    }

    // MARK: - Private instances

    func testInstanceAnswers() {
        func parse(_ json: String, _ code: Int) -> InstanceResult {
            SignalingClient.parseInstance(data(json), status: code)
        }
        XCTAssertEqual(parse(#"{ "id": "i8xk2p", "fresh": false }"#, 200), .ready(id: "i8xk2p", fresh: false))
        XCTAssertEqual(parse(#"{ "error": "at capacity" }"#, 503), .atCapacity)
        // The same status code, but permanent: retrying would never help.
        XCTAssertEqual(
            parse(#"{ "error": "no-webgl2", "message": "No GPU." }"#, 503), .unavailable(message: "No GPU.")
        )
        XCTAssertEqual(parse(#"{ "id": "" }"#, 200), .failed)
        XCTAssertEqual(parse("oops", 500), .failed)
    }

    // MARK: - Send

    private func body(_ signal: OutgoingSignal) -> NSDictionary {
        signal.body(to: "host-i1", from: "v1") as NSDictionary
    }

    func testOutgoingBodies() {
        XCTAssertEqual(body(.hello), ["to": "host-i1", "from": "v1", "type": "hello"])
        XCTAssertEqual(body(.bye), ["to": "host-i1", "from": "v1", "type": "bye"])
        XCTAssertEqual(
            body(.answer(sdp: "v=0")),
            ["to": "host-i1", "from": "v1", "type": "answer", "payload": ["sdp": "v=0"]]
        )
    }

    /// End-of-candidates is an explicit null on this wire, not a missing key.
    func testEndOfCandidatesIsAnExplicitNull() throws {
        let sent = try JSONSerialization.data(withJSONObject: body(.ice(nil)))
        XCTAssertTrue(String(decoding: sent, as: UTF8.self).contains(#""payload":null"#))
    }

    func testCandidateHasTheBrowsersFieldNamesAndSurvivesTheRoundTrip() {
        let candidate = IceCandidateSpec(sdp: "candidate:1 1 udp 1 10.0.0.2 5000 typ host", sdpMid: "0", sdpMLineIndex: 2)
        XCTAssertEqual(candidate.json as NSDictionary, [
            "candidate": candidate.sdp, "sdpMid": "0", "sdpMLineIndex": 2,
        ])
        XCTAssertEqual(IceCandidateSpec(payload: candidate.json), candidate)
        XCTAssertNil(IceCandidateSpec(payload: ["candidate": ""]))
        XCTAssertNil(IceCandidateSpec(payload: [:]))
    }

    // MARK: - Data channel

    func testOnlyAStateMessageIsAPlaybackState() {
        XCTAssertEqual(PeerConnectionManager.playbackState(from: data(#"{"t":"state","playback":true}"#)), true)
        XCTAssertEqual(PeerConnectionManager.playbackState(from: data(#"{"t":"state","playback":false}"#)), false)
        XCTAssertNil(PeerConnectionManager.playbackState(from: data(#"{"t":"later","playback":true}"#)))
        XCTAssertNil(PeerConnectionManager.playbackState(from: data("not json")))
    }

    func testPeerIdShape() {
        let id = SignalingClient.makePeerId()
        XCTAssertEqual(id.count, 9)
        XCTAssertTrue(id.hasPrefix("v"))
    }
}

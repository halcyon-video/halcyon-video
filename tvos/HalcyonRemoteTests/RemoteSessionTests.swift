import WebRTC
import XCTest
@testable import HalcyonRemote

/// The connection loop against a stub store: what the viewer is told in each
/// state, and one whole session with a real peer connection at both ends.
@MainActor
final class RemoteSessionTests: XCTestCase {

    private func session(with store: StubStore) -> RemoteSession {
        let session = RemoteSession(makeSignaling: { _ in store.client() })
        let defaults = UserDefaults(suiteName: "RemoteSessionTests")!
        defaults.removePersistentDomain(forName: "RemoteSessionTests")
        session.connect(to: StubStore.origin, settings: StoreSettings(defaults: defaults))
        return session
    }

    private func eventually(
        _ what: String, within seconds: TimeInterval = 5, line: UInt = #line, _ condition: () -> Bool
    ) async {
        let deadline = Date().addingTimeInterval(seconds)
        while !condition() {
            if Date() > deadline { return XCTFail("never happened: \(what)", line: line) }
            try? await Task.sleep(nanoseconds: 20_000_000)
        }
    }

    // MARK: - What the viewer is told

    func testServerThatDoesNotAnswerProperlyIsUnreachable() async {
        let session = session(with: StubStore(status: (500, [:])))
        await eventually("unreachable") { session.status == "Store server unreachable — retrying…" }
        session.stop()
    }

    func testNoHostAndNoPrivateStoresIsOffline() async {
        let session = session(with: StubStore(status: (200, ["hostOnline": false])))
        await eventually("offline") { session.status == "Store offline — start it with Remote Play on" }
        session.stop()
    }

    func testEveryPrivateStoreTaken() async {
        let session = session(with: StubStore(
            status: (200, ["hostOnline": false, "instances": ["cap": 2]]),
            instance: (503, ["error": "at capacity"])
        ))
        await eventually("at capacity") { session.status == "All private stores are in use — retrying…" }
        session.stop()
    }

    func testServerThatCannotRenderSaysWhy() async {
        let session = session(with: StubStore(
            status: (200, ["hostOnline": false, "instances": ["cap": 2]]),
            instance: (503, ["error": "no-webgl2", "message": "No GPU here."])
        ))
        await eventually("the reason") { session.message == "No GPU here." }
        XCTAssertNil(session.status)
        session.stop()
    }

    /// The reason must outlive the reconnects going on underneath it.
    func testFatalReasonIsNotBuriedByTheNextAttempt() async {
        let store = StubStore(status: (200, ["hostOnline": true]))
        store.onSignal = { [weak store] type, _ in
            if type == "hello" { store?.post("fatal", ["reason": " It is showing the flat view. "]) }
        }
        let session = session(with: store)
        await eventually("the reason") { session.message == "It is showing the flat view." }
        await eventually("a second hello") { store.signalTypes.filter { $0 == "hello" }.count >= 2 }
        XCTAssertEqual(session.message, "It is showing the flat view.")
        XCTAssertNil(session.status)
        session.stop()
    }

    /// A cancelled loop wakes up once more. It must not write to the screen or
    /// close the peer connection of whatever came after it.
    func testAStoppedSessionStaysSilent() async throws {
        let session = session(with: StubStore(status: (200, ["hostOnline": true])))
        await eventually("connecting") { session.status == "Connecting…" }
        session.stop()
        try await Task.sleep(nanoseconds: 400_000_000)
        XCTAssertNil(session.status)
        XCTAssertNil(session.message)
    }

    // MARK: - A whole session

    /// Both of these are optional in the SDK's protocol, so the compiler accepts
    /// a misspelt one without a word and it would simply never be called.
    func testOptionalDelegateMethodsHaveTheNamesTheSDKCalls() {
        let manager = PeerConnectionManager()
        for name in ["peerConnection:didChangeConnectionState:", "peerConnection:didAddReceiver:streams:"] {
            XCTAssertTrue(manager.responds(to: NSSelectorFromString(name)), name)
        }
    }

    func testHelloToKeyPressToGoodbye() async throws {
        let store = StubStore(status: (200, ["hostOnline": true]))
        let host = StubHost(store: store)
        defer { host.close() }
        let session = session(with: store)

        await eventually("a connection", within: 20) { session.isConnected }
        await eventually("a video track") { session.videoTrack != nil }
        XCTAssertNil(session.status)
        XCTAssertTrue(session.isLegendVisible)

        // The channel opens a moment after the connection; a press before that
        // goes nowhere, so press until one is heard.
        await eventually("a key press at the host", within: 10) {
            session.sendKey(" ", code: "Space", down: true, isRepeat: false)
            return !host.messages.isEmpty
        }
        XCTAssertEqual(host.messages.first as NSDictionary?, [
            "t": "key", "et": "down", "key": " ", "code": "Space", "repeat": false,
        ])

        host.say(#"{"t":"state","playback":true}"#)
        await eventually("the playback legend") { session.isPlayback }

        // The host drops a candidate that arrives before the answer.
        let signals = store.signalTypes
        XCTAssertEqual(signals.first, "hello")
        let answer = try XCTUnwrap(signals.firstIndex(of: "answer"))
        let candidate = try XCTUnwrap(signals.firstIndex(of: "ice"))
        XCTAssertLessThan(answer, candidate)

        session.stop()
        XCTAssertFalse(session.isConnected)
        XCTAssertNil(session.videoTrack)
        await eventually("a goodbye") { store.signalTypes.last == "bye" }
    }
}

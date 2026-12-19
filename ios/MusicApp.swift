import SwiftUI
import UIKit
import WebKit
import AVFoundation
import Network

/// Serves the bundled web app from a loopback HTTP server so it runs with a real http origin
/// inside WKWebView. That gives YouTube's embedded player a proper Referer (some videos refuse
/// to start without one), lets search mirrors answer with normal CORS, and keeps localStorage
/// and the rest of the web platform working. It listens on 127.0.0.1 only and serves nothing
/// but the app's own bundled docs folder.
final class LocalServer {
    private let root: URL
    private let queue = DispatchQueue(label: "io.github.shashank4066.music.server")
    private var listener: NWListener?

    init(root: URL) { self.root = root }

    func start() -> UInt16? {
        // A stable loopback port keeps the page origin — and with it localStorage, IndexedDB
        // and the service-worker cache — the same across launches. Nearby ports are tried if it
        // is already taken.
        for candidate in UInt16(47821)...UInt16(47840) {
            guard let port = NWEndpoint.Port(rawValue: candidate) else { continue }
            let params = NWParameters.tcp
            params.allowLocalEndpointReuse = true
            guard let l = try? NWListener(using: params, on: port) else { continue }
            let ready = DispatchSemaphore(value: 0)
            var resolved: UInt16?
            var failed = false
            l.stateUpdateHandler = { state in
                switch state {
                case .ready:
                    resolved = l.port?.rawValue ?? candidate
                    ready.signal()
                case .failed(_), .cancelled:
                    failed = true
                    ready.signal()
                default:
                    break
                }
            }
            l.newConnectionHandler = { [weak self] connection in self?.handle(connection) }
            l.start(queue: queue)
            _ = ready.wait(timeout: .now() + 2)
            if !failed, let bound = resolved {
                listener = l
                return bound
            }
            l.cancel()
        }
        return nil
    }

    private func handle(_ connection: NWConnection) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, _, _ in
            guard let self = self, let data = data, let request = String(data: data, encoding: .utf8),
                  let line = request.components(separatedBy: "\r\n").first else {
                connection.cancel()
                return
            }
            let parts = line.split(separator: " ")
            guard parts.count >= 2 else { connection.cancel(); return }
            let method = String(parts[0])
            var path = String(parts[1])
            if let q = path.firstIndex(of: "?") { path = String(path[..<q]) }
            path = path.removingPercentEncoding ?? path
            let headOnly = method == "HEAD"
            if method != "GET" && !headOnly {
                self.respond(connection, status: "405 Method Not Allowed", type: "text/plain", body: Data(), headOnly: false)
                return
            }
            if path == "/" { path = "/index.html" }
            let rel = path.hasPrefix("/") ? String(path.dropFirst()) : path
            if rel.isEmpty || rel.contains("..") || rel.contains("\\") || rel.hasPrefix("api/") {
                self.respond(connection, status: "404 Not Found", type: "text/plain", body: Data(), headOnly: headOnly)
                return
            }
            let file = self.root.appendingPathComponent(rel)
            guard let body = try? Data(contentsOf: file) else {
                self.respond(connection, status: "404 Not Found", type: "text/plain", body: Data(), headOnly: headOnly)
                return
            }
            self.respond(connection, status: "200 OK", type: self.mimeType(rel), body: body, headOnly: headOnly)
        }
    }

    private func respond(_ connection: NWConnection, status: String, type: String, body: Data, headOnly: Bool) {
        let head = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"
        var out = Data(head.utf8)
        if !headOnly { out.append(body) }
        connection.send(content: out, completion: .contentProcessed { _ in connection.cancel() })
    }

    private func mimeType(_ path: String) -> String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "webmanifest": return "application/manifest+json"
        case "webp": return "image/webp"
        case "png": return "image/png"
        case "woff2": return "font/woff2"
        case "mp3": return "audio/mpeg"
        case "txt": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}

@main
struct MusicApp: App {
    init() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default)
        try? session.setActive(true)
    }

    var body: some Scene {
        WindowGroup {
            PlayerView()
                .ignoresSafeArea(.container)
                .background(Color.black)
                .preferredColorScheme(.dark)
        }
    }
}

struct PlayerView: UIViewRepresentable {
    final class Coordinator: NSObject, WKNavigationDelegate {
        private let server: LocalServer
        var port: UInt16?

        override init() {
            let docs = Bundle.main.resourceURL?.appendingPathComponent("docs")
                ?? Bundle.main.bundleURL.appendingPathComponent("docs")
            server = LocalServer(root: docs)
            super.init()
            port = server.start()
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { decisionHandler(.cancel); return }
            if url.scheme == "http" && url.host == "127.0.0.1" || url.isFileURL {
                decisionHandler(.allow); return
            }
            if url.scheme == "about" || url.scheme == "blob" || url.scheme == "data" {
                decisionHandler(.allow); return
            }
            // YouTube's official embedded player runs in subframes and stays inside the app.
            if let frame = action.targetFrame, !frame.isMainFrame, url.scheme == "https" {
                decisionHandler(.allow); return
            }
            // Links that leave the app open in Safari.
            if url.scheme == "https" || url.scheme == "http" {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url, url.scheme == "https" || url.scheme == "http" {
                UIApplication.shared.open(url)
            }
            return nil
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let settings = WKWebViewConfiguration()
        settings.allowsInlineMediaPlayback = true
        settings.mediaTypesRequiringUserActionForPlayback = []
        settings.websiteDataStore = .default()
        settings.defaultWebpagePreferences.allowsContentJavaScript = true
        let view = WKWebView(frame: .zero, configuration: settings)
        view.navigationDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = .black
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false
        view.allowsBackForwardNavigationGestures = true
        if let port = context.coordinator.port, let url = URL(string: "http://127.0.0.1:\(port)/index.html") {
            view.load(URLRequest(url: url))
        } else if let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "docs") {
            view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}

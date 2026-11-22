// Myolica.app: a native window for the dashboard, built by `bun run app` (scripts/build-app.ts).
//
// Everything it runs is inside it: the compiled server and the page (see scripts/build-app.ts). It starts the
// server as a child process, with the user's files (layout, API keys, .env) in ~/Library/Application Support/Myolica,
// and shows the dashboard in a WebKit window (the system's own engine, nothing bundled). Quitting
// stops the server. Closing the window keeps the app in the menu bar: with no dashboard open the server runs
// no widgets, so a closed window costs almost nothing. If Myolica already answers on the port (e.g.
// `bun run dev`), the app shows that one and leaves it alone; another program there is never shown.

import AppKit
import UniformTypeIdentifiers
import WebKit

/// Where things are: the server and the page inside the app, the user's files in Application Support.
/// `PORT` and `MYOLICA_DATA` in the environment win (to run a test copy next to the real one).
struct Setup {
  let server: URL
  let page: URL
  let data: URL
  let port: Int

  static func fromBundle() -> Setup? {
    guard let server = Bundle.main.url(forAuxiliaryExecutable: "myolica-server"), let resources = Bundle.main.resourceURL else { return nil }
    let environment = ProcessInfo.processInfo.environment
    let info = Bundle.main.infoDictionary ?? [:]
    let port = Int(environment["PORT"] ?? "") ?? (info["MyolicaPort"] as? Int) ?? 7777
    let data = environment["MYOLICA_DATA"].map { URL(fileURLWithPath: $0) }
      ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Myolica")
    return Setup(server: server, page: resources.appendingPathComponent("page"), data: data, port: port)
  }
}

/// The dashboard's server: started by the app, or one that was already running.
final class Server {
  let url: URL
  private let setup: Setup
  private var process: Process?
  /// The server's output, for when something goes wrong.
  static let log = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/Myolica/server.log")

  init(setup: Setup) {
    self.setup = setup
    url = URL(string: "http://127.0.0.1:\(setup.port)/")!
  }

  /// Starts the server (unless one already answers), off the main thread.
  func start(done: @escaping (String?) -> Void) {
    DispatchQueue.global().async {
      let problem = self.startNow()
      DispatchQueue.main.async { done(problem) }
    }
  }

  /// Returns why it couldn't start, or nil once the server answers.
  private func startNow() -> String? {
    switch probe() {
    case .myolica: return nil
    case .other: return "Another program is using port \(setup.port). Quit it, then open Myolica again."
    case .nothing: break
    }
    do {
      let output = try openLog()
      try FileManager.default.createDirectory(at: setup.data, withIntermediateDirectories: true)
      process = try runServer(output: output)
    } catch {
      return "Couldn't start the server: \(error.localizedDescription)"
    }
    // The server is usually up in well under a second; give a slow first start some room.
    for _ in 0..<100 {
      if probe() == .myolica { return nil }
      if process?.isRunning == false { return "The server stopped while starting." }
      Thread.sleep(forTimeInterval: 0.1)
    }
    return "The server didn't answer."
  }

  /// Stops the server if the app started it.
  func stop() {
    guard let process, process.isRunning else { return }
    process.terminate()
    process.waitUntilExit()
  }

  private func runServer(output: FileHandle) throws -> Process {
    let process = Process()
    process.executableURL = setup.server
    // Run from the data folder: the server reads a .env there itself. src/server/test-server.ts (startLikeApp) runs
    // the server the same way, to test it: keep the two in step.
    process.currentDirectoryURL = setup.data
    let environment = ["PORT": String(setup.port), "MYOLICA_DATA": setup.data.path, "MYOLICA_PAGE": setup.page.path]
    process.environment = ProcessInfo.processInfo.environment.merging(environment) { _, new in new }
    process.standardOutput = output
    process.standardError = output
    try process.run()
    return process
  }

  private func openLog() throws -> FileHandle {
    let folder = Server.log.deletingLastPathComponent()
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    // A fresh log per launch: it only needs to explain the current run.
    FileManager.default.createFile(atPath: Server.log.path, contents: nil)
    return try FileHandle(forWritingTo: Server.log)
  }

  /// What answers on the port.
  private enum Answer { case nothing, myolica, other }

  /// Asks the port for something only Myolica has (`/api/keys`, as JSON), so another program there is never shown
  /// as the dashboard.
  private func probe() -> Answer {
    var request = URLRequest(url: url.appendingPathComponent("api/keys"))
    request.timeoutInterval = 1
    let finished = DispatchSemaphore(value: 0)
    var answer = Answer.nothing
    URLSession.shared.dataTask(with: request) { _, response, _ in
      if let response = response as? HTTPURLResponse {
        let json = response.value(forHTTPHeaderField: "Content-Type")?.hasPrefix("application/json") ?? false
        answer = response.statusCode == 200 && json ? .myolica : .other
      }
      finished.signal()
    }.resume()
    finished.wait()
    return answer
  }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, WKDownloadDelegate {
  private var server: Server?
  private var window: NSWindow!
  private var webView: WKWebView!
  private var statusItem: NSStatusItem!

  func applicationDidFinishLaunching(_ notification: Notification) {
    NSApp.mainMenu = mainMenu()
    makeWindow()
    makeStatusItem()
    guard let setup = Setup.fromBundle() else {
      return showMessage("This app is missing its server: build it with <code>bun run app</code>.")
    }
    let server = Server(setup: setup)
    self.server = server
    showMessage("Starting…")
    server.start { [weak self] problem in
      if let problem {
        self?.showMessage("\(problem) Details: ~/Library/Logs/Myolica/server.log")
      } else {
        self?.webView.load(URLRequest(url: server.url))
      }
    }
  }

  func applicationWillTerminate(_ notification: Notification) {
    server?.stop()
  }

  // Closing the window keeps the app (and its menu bar icon) running.
  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

  func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
    showDashboard()
    return true
  }

  // MARK: Window

  private func makeWindow() {
    let configuration = WKWebViewConfiguration()
    // The page's per-screen choices (useStoredState) live in localStorage, kept between launches.
    configuration.websiteDataStore = .default()
    configuration.userContentController.add(self, name: "theme")
    webView = WKWebView(frame: .zero, configuration: configuration)
    webView.navigationDelegate = self
    webView.uiDelegate = self

    window = NSWindow(
      contentRect: NSRect(x: 0, y: 0, width: 1512, height: 860),
      styleMask: [.titled, .closable, .miniaturizable, .resizable],
      backing: .buffered,
      defer: false
    )
    window.title = "Myolica"
    window.isReleasedWhenClosed = false
    window.collectionBehavior = [.fullScreenPrimary]
    window.contentView = webView
    paint(Theme.saved)
    window.center()
    // Remembers its size, position and screen between launches.
    window.setFrameAutosaveName("Dashboard")
    window.makeKeyAndOrderFront(nil)
    NSApp.activate()
  }

  /// A short text in the window while there's no dashboard to show.
  private func showMessage(_ html: String) {
    let theme = Theme.saved
    let page = """
      <body style="margin:0;height:100vh;display:grid;place-items:center;background:\(theme.css(theme.background));
      color:\(theme.css(theme.text));opacity:0.65;font:14px -apple-system,system-ui,sans-serif">\(html)</body>
      """
    webView.loadHTMLString(page, baseURL: nil)
  }

  /// The window's colour behind the page, seen while it loads or resizes.
  private func paint(_ theme: Theme) {
    window.backgroundColor = theme.color
    webView.underPageBackgroundColor = theme.color
  }

  /// The page tells its colours whenever the theme changes (src/web/theme.ts): use them now and at the next start.
  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let theme = Theme(message.body) else { return }
    theme.save()
    paint(theme)
  }

  @objc private func showDashboard() {
    window.makeKeyAndOrderFront(nil)
    NSApp.activate()
  }

  @objc private func reload() {
    webView.reload()
  }

  @objc private func editLayout() {
    showInPage("myolica:edit")
  }

  @objc private func addWidget() {
    showInPage("myolica:add")
  }

  @objc private func openSettings() {
    showInPage("myolica:settings")
  }

  /// Shows the window and sends the page an event (src/web/menu.ts: edit mode, Add widget, the Settings dialog).
  private func showInPage(_ event: String) {
    showDashboard()
    webView.evaluateJavaScript("dispatchEvent(new Event('\(event)'))")
  }

  // MARK: Links

  /// The window only ever shows the dashboard: any other address opens in the default browser.
  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
               decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let url = action.request.url else { return decisionHandler(.allow) }
    // Settings → Export: the page's own data: link, saved where the user picks (see Files below).
    if action.shouldPerformDownload && url.scheme == "data" { return decisionHandler(.download) }
    let isDashboard = url.host == server?.url.host && url.port == server?.url.port
    // The "Starting…" message is a local page with no address (about:blank).
    if isDashboard || url.scheme == "about" { return decisionHandler(.allow) }
    openInBrowser(url)
    decisionHandler(.cancel)
  }

  /// Links that open a new tab (`<WebLink>`) go to the default browser too.
  func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
               for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
    if let url = action.request.url { openInBrowser(url) }
    return nil
  }

  /// Only web addresses: anything else a page could try to open (files, other apps) is ignored.
  private func openInBrowser(_ url: URL) {
    if url.scheme == "http" || url.scheme == "https" { NSWorkspace.shared.open(url) }
  }

  // MARK: Files and questions (WebKit shows none of these by itself)

  func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
    download.delegate = self
  }

  /// Where an exported layout goes: a save panel, named as the page suggests.
  func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String,
                completionHandler: @escaping (URL?) -> Void) {
    let panel = NSSavePanel()
    panel.nameFieldStringValue = suggestedFilename
    panel.beginSheetModal(for: window) { result in
      guard result == .OK, let url = panel.url else { return completionHandler(nil) }
      // The panel has already asked before replacing a file, and a download never overwrites one.
      try? FileManager.default.removeItem(at: url)
      completionHandler(url)
    }
  }

  /// A file picker (`<input type="file">`): the page's only one is Settings → Import, for a layout file.
  func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = parameters.allowsMultipleSelection
    panel.allowedContentTypes = [.json]
    panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.urls : nil) }
  }

  /// `window.confirm` (replace the dashboard, discard edits): without this, WebKit answers Cancel by itself.
  func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
               initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
    let alert = NSAlert()
    alert.messageText = message
    alert.addButton(withTitle: "OK")
    alert.addButton(withTitle: "Cancel")
    alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
  }

  // MARK: Menus

  private func makeStatusItem() {
    statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    let icon = NSApp.applicationIconImage.copy() as! NSImage
    icon.size = NSSize(width: 18, height: 18)
    statusItem.button?.image = icon
    let menu = NSMenu()
    menu.addItem(withTitle: "Show Dashboard", action: #selector(showDashboard), keyEquivalent: "")
    // Shows the same ⌘E and ⌘N as the View menu, so either menu teaches them.
    menu.addItem(withTitle: "Edit Layout", action: #selector(editLayout), keyEquivalent: "e")
    menu.addItem(withTitle: "Add Widget…", action: #selector(addWidget), keyEquivalent: "n")
    menu.addItem(withTitle: "Settings…", action: #selector(openSettings), keyEquivalent: ",")
    menu.addItem(withTitle: "Reload", action: #selector(reload), keyEquivalent: "")
    menu.addItem(.separator())
    menu.addItem(withTitle: "Quit Myolica", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
    statusItem.menu = menu
  }

  /// The standard menus: Quit, copy and paste in text fields (note, settings), reload and full screen.
  private func mainMenu() -> NSMenu {
    let main = NSMenu()
    func submenu(_ title: String, _ items: [NSMenuItem]) {
      let menu = NSMenu(title: title)
      items.forEach(menu.addItem)
      main.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = menu
    }
    func item(_ title: String, _ action: Selector, _ key: String, _ modifiers: NSEvent.ModifierFlags = .command) -> NSMenuItem {
      let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
      item.keyEquivalentModifierMask = modifiers
      return item
    }
    submenu("Myolica", [
      item("Settings…", #selector(openSettings), ","),
      .separator(),
      item("Hide Myolica", #selector(NSApplication.hide(_:)), "h"),
      .separator(),
      item("Quit Myolica", #selector(NSApplication.terminate(_:)), "q"),
    ])
    submenu("Edit", [
      item("Undo", Selector(("undo:")), "z"),
      item("Redo", Selector(("redo:")), "z", [.command, .shift]),
      .separator(),
      item("Cut", #selector(NSText.cut(_:)), "x"),
      item("Copy", #selector(NSText.copy(_:)), "c"),
      item("Paste", #selector(NSText.paste(_:)), "v"),
      item("Select All", #selector(NSText.selectAll(_:)), "a"),
    ])
    submenu("View", [
      // Plain E can't be a menu shortcut (it would take the key from text fields); the page handles E itself.
      item("Edit Layout", #selector(editLayout), "e"),
      item("Add Widget…", #selector(addWidget), "n"),
      item("Reload", #selector(reload), "r"),
      item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
    ])
    submenu("Window", [
      item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
      item("Close", #selector(NSWindow.performClose(_:)), "w"),
    ])
    return main
  }
}

/// The dashboard's colours, as the page last told them, so the window opens in its theme (no dark or white flash).
struct Theme {
  var background: [Int]
  var text: [Int]

  /// The dark theme (src/web/styles.css), until the page tells another.
  static let dark = Theme(background: [0x26, 0x24, 0x27], text: [0xfb, 0xf1, 0xc7])

  private static let key = "theme"

  static var saved: Theme { UserDefaults.standard.object(forKey: key).flatMap(Theme.init) ?? dark }

  func save() { UserDefaults.standard.set(["background": background, "text": text], forKey: Theme.key) }

  var color: NSColor {
    NSColor(srgbRed: CGFloat(background[0]) / 255, green: CGFloat(background[1]) / 255,
            blue: CGFloat(background[2]) / 255, alpha: 1)
  }

  func css(_ rgb: [Int]) -> String { "rgb(\(rgb[0]),\(rgb[1]),\(rgb[2]))" }
}

extension Theme {
  /// Reads what the page sent (or what was saved): nil unless both colours are three numbers 0–255.
  init?(_ value: Any) {
    guard let colors = value as? [String: Any],
          let background = Theme.rgb(colors["background"]), let text = Theme.rgb(colors["text"]) else { return nil }
    self.init(background: background, text: text)
  }

  private static func rgb(_ value: Any?) -> [Int]? {
    guard let rgb = value as? [Int], rgb.count == 3, rgb.allSatisfy((0...255).contains) else { return nil }
    return rgb
  }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)

// A plain `kill` would end the app without applicationWillTerminate, leaving the server running: quit properly.
signal(SIGTERM, SIG_IGN)
let terminate = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
terminate.setEventHandler { app.terminate(nil) }
terminate.resume()

app.run()

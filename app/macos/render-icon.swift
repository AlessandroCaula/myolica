// Renders an SVG to a 1024 px PNG with a transparent background, for the app icon (used by scripts/build-app.ts).
// Quick Look (`qlmanage`) can't: it paints transparent parts white, which showed as a white frame in the Dock.
// Usage: swift render-icon.swift in.svg out.png

import AppKit

let args = CommandLine.arguments
guard args.count == 3, let svg = NSImage(contentsOfFile: args[1]) else {
  fputs("usage: swift render-icon.swift in.svg out.png\n", stderr)
  exit(1)
}
let size = 1024
let bitmap = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4,
  hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
svg.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
NSGraphicsContext.current = nil
try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: args[2]))

// Draws the 1024 px app icon: rising bars with a live dot on a deep blue gradient.
import AppKit
let size = 1024.0
let image = NSImage(size: NSSize(width: size, height: size))
image.lockFocus()
let ctx = NSGraphicsContext.current!.cgContext
let colors = [NSColor(srgbRed: 0.06, green: 0.15, blue: 0.36, alpha: 1).cgColor, NSColor(srgbRed: 0.10, green: 0.42, blue: 0.85, alpha: 1).cgColor] as CFArray
let gradient = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: colors, locations: [0, 1])!
ctx.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: size, y: size), options: [])
let heights = [0.28, 0.42, 0.36, 0.58, 0.72]
let barWidth = 104.0, gap = 44.0
let startX = (size - (Double(heights.count) * barWidth + Double(heights.count - 1) * gap)) / 2
for (i, h) in heights.enumerated() {
    let rect = CGRect(x: startX + Double(i) * (barWidth + gap), y: 200, width: barWidth, height: size * h)
    ctx.setFillColor(NSColor.white.withAlphaComponent(i == heights.count - 1 ? 1 : 0.55 + Double(i) * 0.08).cgColor)
    ctx.addPath(CGPath(roundedRect: rect, cornerWidth: 26, cornerHeight: 26, transform: nil)); ctx.fillPath()
}
let lastX = startX + Double(heights.count - 1) * (barWidth + gap) + barWidth / 2
ctx.setFillColor(NSColor(srgbRed: 0.35, green: 0.95, blue: 0.55, alpha: 1).cgColor)
ctx.fillEllipse(in: CGRect(x: lastX - 52, y: 200 + size * heights.last! + 40, width: 104, height: 104))
image.unlockFocus()
let rep = NSBitmapImageRep(cgImage: image.cgImage(forProposedRect: nil, context: nil, hints: nil)!)
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))

import Foundation

struct Request: Decodable {
    let engine: String
    let pattern: String
    let flags: String
    let subjects: [String]
    let all: Bool
    let template: String?
}

struct Capture: Encodable {
    let index: Int
    let values: [String?]
    let names: [String: String]
    var replacement: String? = nil
}

func swiftMatches(_ req: Request) throws -> [[Capture]] {
    var regex = try Regex(req.pattern)
    if req.flags.contains("i") { regex = regex.ignoresCase() }
    if req.flags.contains("m") { regex = regex.anchorsMatchLineEndings() }
    if req.flags.contains("s") { regex = regex.dotMatchesNewlines() }
    return try req.subjects.map { text in
        let matches = req.all ? text.matches(of: regex) : [try regex.firstMatch(in: text)].compactMap { $0 }
        return matches.map { match in
            var names: [String: String] = [:]
            let values: [String?] = match.output.map { element in
                let value = element.substring.map(String.init)
                if let name = element.name { names[name] = value }
                return value
            }
            return Capture(index: text.utf8.distance(from: text.startIndex, to: match.range.lowerBound), values: values, names: names)
        }
    }
}

func icuMatches(_ req: Request) throws -> [[Capture]] {
    var opts: NSRegularExpression.Options = []
    if req.flags.contains("i") { opts.insert(.caseInsensitive) }
    if req.flags.contains("m") { opts.insert(.anchorsMatchLines) }
    if req.flags.contains("s") { opts.insert(.dotMatchesLineSeparators) }
    if req.flags.contains("x") { opts.insert(.allowCommentsAndWhitespace) }
    let regex = try NSRegularExpression(pattern: req.pattern, options: opts)
    return req.subjects.map { text in
        let range = NSRange(location: 0, length: text.utf16.count)
        let matches = req.all ? regex.matches(in: text, range: range) : [regex.firstMatch(in: text, range: range)].compactMap { $0 }
        let ns = text as NSString
        return matches.map { match in
            let values: [String?] = (0..<match.numberOfRanges).map { i in
                let r = match.range(at: i)
                return r.location == NSNotFound ? nil : ns.substring(with: r)
            }
            let index = ns.substring(to: match.range.location).utf8.count
            let replacement = req.template.map { regex.replacementString(for: match, in: text, offset: 0, template: $0) }
            return Capture(index: index, values: values, names: [:], replacement: replacement)
        }
    }
}

do {
    let req = try JSONDecoder().decode(Request.self, from: Data((readLine() ?? "").utf8))
    let results = try req.engine == "swift" ? swiftMatches(req) : icuMatches(req)
    print(String(decoding: try JSONEncoder().encode(results), as: UTF8.self))
} catch {
    print(String(decoding: try JSONEncoder().encode(String(describing: error)), as: UTF8.self))
}

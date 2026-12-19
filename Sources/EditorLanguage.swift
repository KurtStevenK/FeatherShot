import AppKit
import Foundation

/// One of the editor's 44 languages: the same list, order and flags as the website and the
/// Windows/Linux editor (`electron-app/renderer/i18n.js`).
struct EditorLanguageInfo: Decodable, Hashable, Identifiable, Sendable {
    let code: String
    /// The language's own name ("Deutsch").
    let name: String
    let locale: String
    /// "eu" for the 24 official EU languages, "more" for the others.
    let group: String
    let rtl: Bool
    /// Key of the flag in `EditorStringsCatalog.flags`.
    let flag: String

    var id: String { code }
}

/// The languages, texts and flags of the generated `EditorStrings.swift`, read once.
struct EditorStringsCatalog: Decodable, Sendable {
    let languages: [EditorLanguageInfo]
    /// Language code → text key → text.
    let strings: [String: [String: String]]
    /// Flag key → base64 PNG (72×48 px).
    let flags: [String: String]

    static let shared: EditorStringsCatalog = {
        do {
            return try JSONDecoder().decode(EditorStringsCatalog.self, from: Data(EditorStringsData.json.utf8))
        } catch {
            assertionFailure("EditorStrings.swift does not decode: \(error)")
            return EditorStringsCatalog(languages: [], strings: [:], flags: [:])
        }
    }()
}

/// The language the editor is shown in. Until one is picked, the first system language the editor
/// has; the pick is kept in UserDefaults. Used from the main thread only (SwiftUI views).
final class EditorLanguage: ObservableObject, @unchecked Sendable {
    static let shared = EditorLanguage()
    static let storageKey = "feathershot.lang"
    /// Other codes that mean one of ours (as on the website).
    static let aliases = ["prs": "fa", "kmr": "ku", "ckb": "ku", "sh": "sr", "cnr": "sr", "rmy": "rom", "ydd": "yi"]

    @Published private(set) var code: String
    let catalog: EditorStringsCatalog
    private let defaults: UserDefaults
    private var flagCache: [String: NSImage] = [:]

    init(
        defaults: UserDefaults = .standard,
        preferredLanguages: [String] = Locale.preferredLanguages,
        catalog: EditorStringsCatalog = .shared
    ) {
        self.defaults = defaults
        self.catalog = catalog
        code = Self.detect(
            saved: defaults.string(forKey: Self.storageKey),
            preferred: preferredLanguages,
            known: Set(catalog.languages.map(\.code))
        )
    }

    /// The saved language if it is one of ours, else the first system language we have, else English.
    static func detect(saved: String?, preferred: [String], known: Set<String>) -> String {
        if let saved, known.contains(saved) { return saved }
        for preference in preferred {
            let base = preference.lowercased().split(whereSeparator: { $0 == "-" || $0 == "_" }).first.map(String.init) ?? ""
            if known.contains(base) { return base }
            if let alias = aliases[base], known.contains(alias) { return alias }
        }
        return "en"
    }

    var current: EditorLanguageInfo? {
        catalog.languages.first { $0.code == code }
    }

    /// The text for `key` in the current language, else in English, else the key itself.
    func t(_ key: String) -> String {
        catalog.strings[code]?[key] ?? catalog.strings["en"]?[key] ?? key
    }

    /// Shows the editor in `code` and remembers it. Unknown codes are ignored.
    func select(_ code: String) {
        guard catalog.languages.contains(where: { $0.code == code }) else { return }
        self.code = code
        defaults.set(code, forKey: Self.storageKey)
    }

    /// The name of `language` in the current language ("Deutsch" → "German"), or nil when the
    /// system has no name for it or it is the language's own name.
    func localName(of language: EditorLanguageInfo) -> String? {
        let locale = Locale(identifier: current?.locale ?? "en")
        guard let name = locale.localizedString(forLanguageCode: language.code),
              name.lowercased() != language.code,
              name.lowercased() != language.name.lowercased()
        else { return nil }
        return name.prefix(1).uppercased() + name.dropFirst()
    }

    /// The flag drawn as an image; `key` is `EditorLanguageInfo.flag`, "eu" or "globe".
    func flagImage(_ key: String) -> NSImage? {
        if let cached = flagCache[key] { return cached }
        guard let base64 = catalog.flags[key], let data = Data(base64Encoded: base64), let image = NSImage(data: data) else {
            return nil
        }
        flagCache[key] = image
        return image
    }
}

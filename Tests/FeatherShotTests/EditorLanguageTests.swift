import AppKit
import Foundation
import Testing
@testable import FeatherShot

@Test func catalogHasAll44LanguagesWithEveryTextAndFlag() {
    let catalog = EditorStringsCatalog.shared
    #expect(catalog.languages.count == 44)
    #expect(catalog.languages.filter { $0.group == "eu" }.count == 24)
    let englishKeys = Set(catalog.strings["en"].map { Array($0.keys) } ?? [])
    #expect(englishKeys.count > 40)
    for language in catalog.languages {
        let keys = Set(catalog.strings[language.code].map { Array($0.keys) } ?? [])
        #expect(keys == englishKeys, "\(language.code) has other text keys than English")
        #expect(catalog.flags[language.flag] != nil, "\(language.code) has no flag")
    }
    #expect(catalog.flags["eu"] != nil)
    #expect(catalog.flags["globe"] != nil)
}

@Test func detectPrefersTheSavedThenTheSystemLanguage() {
    let known: Set<String> = ["en", "de", "fa", "sr"]
    #expect(EditorLanguage.detect(saved: "fa", preferred: ["de-AT"], known: known) == "fa")
    #expect(EditorLanguage.detect(saved: nil, preferred: ["ja-JP", "de-AT"], known: known) == "de")
    #expect(EditorLanguage.detect(saved: "xx", preferred: ["prs-AF"], known: known) == "fa")
    #expect(EditorLanguage.detect(saved: nil, preferred: ["sr-Latn-RS"], known: known) == "sr")
    #expect(EditorLanguage.detect(saved: nil, preferred: ["ja"], known: known) == "en")
}

@Test func selectingALanguageTranslatesAndIsRemembered() throws {
    let defaults = try #require(UserDefaults(suiteName: "FeatherShotTests.language.\(UUID().uuidString)"))
    let language = EditorLanguage(defaults: defaults, preferredLanguages: ["en-US"])
    #expect(language.code == "en")
    #expect(language.t("undo") == "Undo")

    language.select("de")
    #expect(language.t("undo") == "Rückgängig")
    #expect(language.t("lang.title") == "Sprache")
    #expect(defaults.string(forKey: EditorLanguage.storageKey) == "de")
    #expect(EditorLanguage(defaults: defaults, preferredLanguages: ["en-US"]).code == "de")

    language.select("xx")
    #expect(language.code == "de")
    #expect(language.t("no.such.key") == "no.such.key")
}

@Test func flagsDecodeToImages() throws {
    let defaults = try #require(UserDefaults(suiteName: "FeatherShotTests.flags.\(UUID().uuidString)"))
    let language = EditorLanguage(defaults: defaults, preferredLanguages: ["de-AT"])
    let flag = try #require(language.flagImage(language.current?.flag ?? ""))
    #expect(flag.size.width > 0)
    #expect(language.flagImage("no-such-flag") == nil)
}

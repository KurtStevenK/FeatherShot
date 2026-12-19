import SwiftUI

/// A flag image with the website's thin ring.
struct EditorFlag: View {
    let image: NSImage?
    let width: CGFloat
    let height: CGFloat

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: max(3, height * 0.2), style: .continuous)
        Group {
            if let image {
                Image(nsImage: image).resizable().interpolation(.high)
            } else {
                Color.gray
            }
        }
        .frame(width: width, height: height)
        .clipShape(shape)
        .overlay(shape.strokeBorder(Color.black.opacity(0.25), lineWidth: 1))
        .accessibilityHidden(true)
    }
}

/// The action bar's language button: the flag and the code ("DE"), like the website's.
struct EditorLanguageButton: View {
    @ObservedObject var language: EditorLanguage
    var showsCode: Bool
    let action: () -> Void
    @State private var isHovered = false

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                EditorFlag(image: language.flagImage(language.current?.flag ?? "globe"), width: 22, height: 15)
                if showsCode {
                    Text(language.code.uppercased())
                        .font(.system(size: 12, weight: .semibold))
                        .tracking(0.5)
                }
            }
            .foregroundStyle(EditorTheme.text)
            .padding(.horizontal, showsCode ? 11 : 9)
            .frame(height: 32)
            .background(Capsule().fill(isHovered ? Color.white.opacity(0.08) : EditorTheme.background.opacity(0.6)))
            .overlay(Capsule().strokeBorder(Color.white.opacity(isHovered ? 0.22 : 0.12), lineWidth: 1))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .onHover { isHovered = $0 }
        .animation(.easeOut(duration: 0.15), value: isHovered)
        .help(language.t("lang.title"))
        .accessibilityLabel(language.t("lang.title"))
    }
}

/// All 44 languages in two groups, as on the website: the official EU languages, then the others.
struct EditorLanguagePicker: View {
    @ObservedObject var language: EditorLanguage
    let close: () -> Void

    private let columns = [GridItem(.adaptive(minimum: 196), spacing: 10)]

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(language.t("lang.title"))
                    .font(.system(size: 22, weight: .heavy))
                    .foregroundStyle(.white)
                Spacer()
                Button(action: close) {
                    Image(systemName: "xmark")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 34, height: 34)
                        .background(Circle().fill(Color.white.opacity(0.12)))
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .keyboardShortcut(.cancelAction)
                .help(language.t("lang.close"))
                .accessibilityLabel(language.t("lang.close"))
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 16)

            EditorTheme.border.frame(height: 1)

            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    group("eu", title: language.t("lang.eu"), flag: "eu")
                    group("more", title: language.t("lang.more"), flag: "globe")
                }
                .padding(24)
            }
        }
        .frame(width: 700, height: 520)
        .background(EditorTheme.bar)
        .environment(\.colorScheme, .dark)
    }

    private func group(_ group: String, title: String, flag: String) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                EditorFlag(image: language.flagImage(flag), width: 22, height: 15)
                Text(title.uppercased())
                    .font(.system(size: 11, weight: .bold))
                    .tracking(1.3)
                    .foregroundStyle(EditorTheme.muted)
            }
            LazyVGrid(columns: columns, spacing: 10) {
                ForEach(language.catalog.languages.filter { $0.group == group }) { item in
                    LanguageTile(
                        item: item,
                        localName: language.localName(of: item),
                        flag: language.flagImage(item.flag),
                        isCurrent: item.code == language.code
                    ) {
                        language.select(item.code)
                        close()
                    }
                }
            }
        }
    }
}

private struct LanguageTile: View {
    let item: EditorLanguageInfo
    let localName: String?
    let flag: NSImage?
    let isCurrent: Bool
    let action: () -> Void
    @State private var isHovered = false

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 14, style: .continuous)
        Button(action: action) {
            HStack(spacing: 12) {
                EditorFlag(image: flag, width: 36, height: 24)
                VStack(alignment: .leading, spacing: 1) {
                    Text(item.name)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    if let localName {
                        Text(localName)
                            .font(.system(size: 11.5))
                            .foregroundStyle(EditorTheme.muted)
                            .lineLimit(1)
                    }
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .frame(height: 58)
            .background(shape.fill(isCurrent ? EditorTheme.blue.opacity(0.14) : (isHovered ? Color(hex: 0x161636) : EditorTheme.card)))
            .overlay(shape.strokeBorder(isCurrent ? EditorTheme.blue : (isHovered ? EditorTheme.blue.opacity(0.45) : Color.white.opacity(0.06)), lineWidth: 1))
            .contentShape(shape)
        }
        .buttonStyle(.plain)
        .onHover { isHovered = $0 }
        .animation(.easeOut(duration: 0.15), value: isHovered)
        .accessibilityAddTraits(isCurrent ? .isSelected : [])
    }
}

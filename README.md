# <img src="public/flux.svg" alt="InstaFlux" width="30"> InstaFlux – Instagram Desktop Client for Windows

**Flux your Instagram experience.**

InstaFlux is a **keyboard-first Instagram client for Windows** built with Rust and Tauri. Its lightweight desktop shell is designed to keep memory overhead low while you chat alongside other apps.

**v0.1.0** · Windows 10 & 11 x64 · [MIT License](LICENSE) · [Developer Pranav](https://github.com/developer-pranav)

> InstaFlux is an unofficial client. It is not affiliated with, endorsed by or sponsored by Instagram or Meta.

## 🎯 Problem Statement

Instagram’s [Microsoft Store app](https://apps.microsoft.com/detail/9nblggh5l9xt) brings the [Instagram web experience](https://www.engadget.com/2020-02-27-instagram-adds-direct-messaging-windows-10.html) into a standalone window. For someone who spends the day at a keyboard, that can feel much like opening Instagram in its own Edge window.

**InstaFlux puts everyday chat controls on the keyboard.** Press F1 to insert ❤️, type `:brb:` to expand a saved reply, or press Ctrl + Shift + M to keep just the current conversation beside your editor. You can remap these shortcuts to fit how you type.

**Low memory overhead is a design goal.** Rust handles window controls, shortcuts and tray actions. Tauri uses the Microsoft Edge WebView2 runtime already on Windows to display Instagram. Total RAM usage still depends on the website and WebView2. We haven’t benchmarked it against the Store app.

| Desktop friction | How InstaFlux helps |
| --- | --- |
| The chat list and navigation compete with the conversation for space. | Mini Chat hides both so you can keep one thread open in a phone-sized window. |
| You open Instagram to reply and get distracted by the feed. | DM Only Mode opens Direct and hides supported feed and discovery links. |
| Picking the same emoji repeatedly takes you away from the keyboard. | Map emoji to F1–F12 and optionally show a single row of clickable keys below the composer. |
| You type the same replies across conversations. | Insert a saved reply with a shortcut or expand a trigger like `:brb:`, then review it before sending. |

## 🚀 Features

### v0.1.0 — Initial Release

- **Mini Chat** keeps the current conversation visible and hides the chat list and Instagram navigation. Resize the window down to 320 logical pixels to work side by side.
- **DM Only Mode** opens Direct and hides supported Home, Explore, Reels and Stories navigation while keeping your inbox accessible.
- **Custom hotkeys** let you record shortcuts, detect conflicts, control key repeat and assign emoji, plain text, replies or app actions.
- **Emoji strip** shows your F1–F12 emoji mappings in one clickable row below the Mini Chat composer. Assign a shortcut to show or hide it.
- **Quick replies and text expansion** let you save multiline messages and insert them with a key combination or a typed trigger.
- **Account profiles** keep sessions in separate WebView2 browsing directories. Add, rename, switch or remove profiles from Settings.
- **Local app lock** supports a PIN, lock on minimize and automatic locking after Windows inactivity.
- **Desktop controls** include always on top, startup preferences, window size and position restoration, and system tray controls.
- **Appearance** includes dark, light and system themes for the app shell, plus a compact title bar.
- **Backup and restore** lets you export shortcuts, replies, triggers and preferences as a versioned JSON file.

## 💾 Installation

You need **Windows 10 or 11 x64** and the **Microsoft Edge WebView2 Runtime**. Linux and macOS builds are currently unsupported.

For a packaged release, choose **one** Windows executable from the release assets.

| Download | Best for | How to use |
| --- | --- | --- |
| Setup EXE | Everyday use | Run the installer and launch InstaFlux from the Start menu. |
| Standalone EXE | Running without installation | Save the executable in a permanent folder and double-click it. |

Both editions store preferences and browsing data on your computer. Moving the standalone EXE does not move your sessions.

The binaries are unsigned, so Windows SmartScreen may show a warning. Verify the source before running a downloaded executable. If release assets are unavailable, follow [Build from source](#build-from-source).

## 💬 Getting started

1. Open InstaFlux and select **Log in** on Instagram’s official page.
2. Open a Direct conversation and press `Ctrl + Shift + M` to enter Mini Chat. Drag the window edge to make it narrower.
3. Click the message field and press `F1` to insert ❤️. Edit the draft or send it yourself.
4. Press `Ctrl + Shift + M` again to restore the full chat layout.

Closing the window hides InstaFlux in the system tray by default. To exit completely, right-click its tray icon and choose **Quit InstaFlux**.

### Show the emoji strip

Go to **Settings → Hotkeys → Add shortcut**. Choose **Toggle emoji strip**, click the shortcut field, press `Insert` or another available key, then save.

In Mini Chat, press your chosen key to show the strip and press it again to hide it. **No key is assigned by default.** F12 remains available for ✨.

### Set up quick replies

Open **Settings → Quick Replies** and enable text expansion to try these built-in examples. You can change each trigger and its replacement.

| Type | Inserts |
| --- | --- |
| `:love:` | ❤️ |
| `:cry:` | 😭 |
| `:gm:` | Good morning ❤️ |
| `:brb:` | Wait, I'll be back. |

## ⌨️ Default keyboard shortcuts

### Emoji keys

| Key | Emoji | Key | Emoji | Key | Emoji |
| --- | --- | --- | --- | --- | --- |
| F1 | ❤️ | F5 | 😘 | F9 | 🙄 |
| F2 | 😭 | F6 | 🫠 | F10 | 🤌 |
| F3 | 😂 | F7 | 💀 | F11 | 🥰 |
| F4 | 🥹 | F8 | 🫶 | F12 | ✨ |

### App controls

| Shortcut | Action |
| --- | --- |
| `Ctrl + Shift + M` | Toggle Mini Chat in the current conversation |
| `Ctrl + Shift + D` | Toggle DM Only Mode |
| `Ctrl + Shift + L` | Lock InstaFlux or open PIN setup |
| `Ctrl + Shift + H` | Hide to the system tray |
| `Ctrl + Shift + F` | Toggle fullscreen |
| `Ctrl + ,` | Open Settings |
| `Ctrl + R` | Reload Instagram |
| `Alt + ←` / `Alt + →` | Navigate back / forward |

Shortcuts apply while the Instagram view is focused. Insertion requires an editable field and replaces selected text at the caret. Some laptops require the **Fn** key. Windows, WebView2 and keyboard layouts can reserve certain combinations.

## 🛠️ Tech stack

| Component | Technology |
| --- | --- |
| Desktop application | Rust, Tauri v2 |
| Local interface | React, TypeScript, Vite |
| Styling and icons | Tailwind CSS v4, Lucide React |
| Instagram browsing | Microsoft Edge WebView2 |
| Local configuration | JSON, Zod, atomic file writes in Rust |
| PIN verification | Argon2id with a random salt |
| Testing and packaging | Node.js test runner, Playwright with Edge, Cargo, NSIS, GitHub Actions |

## 🏗️ Architecture

```mermaid
flowchart TD
    Shell["Local React shell and settings"] -->|Restricted commands| Native["Rust and Tauri"]
    Native --> Tray["Windows tray and window controls"]
    Native --> Store["Local preferences and PIN verifier"]
    Native -->|Creates isolated child view| Site["Instagram WebView2 profile"]
    Site <-->|HTTPS| Instagram["Official Instagram website"]
    Adapter["Editor and Mini Chat scripts"] -->|Focused editor and layout| Site
```

The trusted shell in `src/` renders the title bar and settings. Rust code in `src-tauri/src/` checks the caller’s WebView label and origin, manages profiles and validates navigation. The remote Instagram view receives no privileged Tauri capabilities.

InstaFlux uses Instagram’s own login and website. It requires no separate application server, database, API credentials or `.env` file.

## 🔒 Privacy and security

- WebView2 manages authenticated sessions. InstaFlux does not collect Instagram passwords or manually export cookies.
- Local data lives under `%LOCALAPPDATA%\com.developerpranav.instaflux`. Restoring the last page can store a conversation identifier in the saved path.
- JSON backups include **plaintext quick replies**. Keep them private. They exclude browsing profiles, cookies, credentials, PIN hashes and browsing history.
- The PIN lock conceals the app. It does not encrypt local files, hide Windows notifications or protect against someone who controls your Windows account.

Read the [security policy](SECURITY.md) before reporting a vulnerability.

## 👨‍💻 Development

### Build from source

Install Node.js 24 with npm, Git, stable Rust with the `x86_64-pc-windows-msvc` target, Visual Studio C++ Build Tools, the Windows SDK and WebView2. Make sure Cargo is on your PATH. Microsoft Edge is required for the browser tests.

```powershell
git clone https://github.com/developer-pranav/instaflux.git
cd instaflux
npm ci
npm run tauri dev
```

Quit any running instance from the tray before launching another build. To generate the Windows executable and NSIS installer, run the following from the repository root.

```powershell
npm run tauri build
```

| Output | Path |
| --- | --- |
| Standalone EXE | `src-tauri/target/release/instaflux.exe` |
| NSIS installer | `src-tauri/target/release/bundle/nsis/InstaFlux_0.1.0_x64-setup.exe` |

### Run checks

```powershell
npm run lint
npm run build
npm test
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo check --manifest-path src-tauri/Cargo.toml
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

Automated tests use local Edge fixtures and a simulated native bridge for shell tests. No Instagram account is required. Use the [manual verification checklist](VERIFY.md) for authenticated features and installer checks.

The [Windows workflow](.github/workflows/windows.yml) validates builds and uploads artifacts for pull requests, pushes to main, manual runs and version tags. Publishing a GitHub release is a separate step.

## ⚠️ Known limitations

- Instagram can change its layout or embedded sign-in behavior. Mini Chat, navigation hiding, editor integration, shared reels and uploads depend on the website and WebView2.
- Switching profiles or changing site integration settings may reload the page. Save important drafts first.
- The app theme controls the local shell. Instagram manages its own appearance.
- Native notification controls, preview filtering and background suspension are currently unsupported.

## 🤝 Contributing

1. Fork the repository and create a branch with `git switch -c feature/your-feature`.
2. Make your changes, add tests and run the checks above.
3. Commit your changes and push the branch to your fork.
4. Open a pull request describing the change and how you tested it.

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and [CHANGELOG.md](CHANGELOG.md) for version history.

## 📄 License

InstaFlux is released under the [MIT License](LICENSE).

## 📞 Contact

For bugs or suggestions, [open an issue](https://github.com/developer-pranav/instaflux/issues) or email [Developer Pranav](mailto:developer.pranav3306@gmail.com). Please remove private messages, usernames and session data from screenshots and reports.

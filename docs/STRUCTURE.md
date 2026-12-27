# How Baaz is built

This is for whoever works on Baaz. The complete tour in Roman Urdu, with pictures and a comparison with IDM, is in `Baaz-Mukammal-Structure.pdf` next to this file; `node docs/pdf/build.mjs` prints it from `docs/pdf`.

## The parts

```
          ┌───────────────────────── one computer or phone ─────────────────────────┐
          │                                                                          │
 browser  │  extension ──── 127.0.0.1:47321 ───►  app/src-tauri  ◄──────►  app/src   │
          │  (Chrome, Firefox)  allowed only      the shell: windows,      the       │
          │                     after pairing     tray, notifications      screens   │
          │                                             │                            │
          │                                             ▼                            │
          │                                       crates/engine                      │
          │                                       parts, resume, queues, video       │
          └─────────────────────────────────────────────┬────────────────────────────┘
                                                        ▼
                                            the websites you download from

 GitHub    keeps the source, builds every version, hosts the finished files (Releases)
 Vercel    hosts the website, which links to those files
```

There is no server of our own anywhere. Baaz only talks to the websites you download from, to GitHub (video tools, "is there a newer version?"), and to the extension on the same computer.

| Where | What |
| --- | --- |
| `crates/engine` | Everything about downloading, without any window. Rust |
| `app/src` | The screens. React, Tailwind CSS, one store (`lib/store.ts`) |
| `app/src-tauri` | The shell around both: windows, tray, command line, browser link. Tauri 2 |
| `app/src-tauri/gen/android` | The Android project. `DevicePlugin.kt` (what needs the window), `Background.kt` (what must work without one), `WorkService.kt` (keeps the phone awake) and `Scripts.kt` (runs the code of video players in the phone's own script engine) are ours |
| `extension` | One source, three builds: Chrome, Firefox, and one that keeps the Chrome Web Store's rules |
| `website` | Next.js, moved by Framer Motion (`src/components/motion`). The only folder Vercel needs |
| `video` | The how-to video: `film/` draws it, `sound.mjs` composes it, `build.mjs` records it |
| `brand` | Logo, icons, and `product.json` with the product's name |
| `e2e` | Tests with the real app, a real Edge or Chrome and a small test website |
| `scripts` | `release.mjs` publishes a version, `android-key.mjs` makes the Android key |

## The engine

| File | Job |
| --- | --- |
| `engine.rs` | The list of downloads: what runs when, retries, speed and data limits, saving |
| `transfer.rs` | One file over many connections. A table of segments; whoever finishes takes half of the largest remaining one |
| `net.rs`, `ftp.rs`, `error.rs` | Requests, FTP dressed up as HTTP, proxies, sign-ins, and what each failure means |
| `media.rs`, `tools.rs` | Video qualities (yt-dlp), playlists, joining and converting (FFmpeg); fetching and checking those tools |
| `schedule.rs`, `limiter.rs`, `stats.rs` | Timetables, speed and data limits, the numbers on the dashboard |
| `grabber.rs`, `batch.rs`, `importers.rs` | Website grabber, link patterns such as `photo[01-20].jpg`, importing lists (also IDM's `.ef2`) |
| `plugin.py` | Our add-on for yt-dlp: it remembers YouTube's player, and on phones lets the fast engine of the phone run it |
| `naming.rs`, `checksum.rs`, `archive.rs` | File names, checksums, looking into a ZIP before downloading it |
| `store.rs` | Saving. Plain JSON files, written to a new file first and then renamed, so a power cut cannot damage them |

Two video sites have a second way in, the player that other websites embed: for YouTube when it takes an address that many phones share for a robot, and for Vimeo when it asks for an account. The browser's own login is only used when the user presses *Try with my login*. Films with copy protection (DRM) are refused.

A download that is not finished lies in its final folder under a name such as `film.mp4.k3f9.baaz`; the bytes and the table of segments are saved every few seconds. When everything is there and checked, it gets its real name.

### Where Baaz keeps its things

| System | Folder |
| --- | --- |
| Windows | `%LOCALAPPDATA%\app.baaz.dm` |
| Mac | `~/Library/Application Support/app.baaz.dm` |
| Linux | `~/.local/share/app.baaz.dm` |
| Android | the app's own private folder |

An empty folder named `baaz-data` beside the program makes Baaz keep everything there instead: a portable copy for a USB stick. `BAAZ_HOME` does the same for tests.

Website passwords are not in these files. They are in the password store of the system.

## The link with the browser

The app listens on `127.0.0.1`, on the first free port from 47321 to 47329. Other computers cannot reach it. A website cannot use it either: requests must come from an extension, and an extension must first be allowed by the user, who compares the same code in both windows. After that every request carries a secret key.

## Working on it

You need Node.js 22 or newer, Rust, and [what Tauri asks for on your system](https://tauri.app/start/prerequisites/). On Windows that is the C++ build tools; WebView2 is already part of Windows.

```sh
cd extension && npm ci && npm run build      # first, because the app carries the extension inside
cd ../app    && npm ci && npx tauri dev      # the app, reloads while you work
```

| To do this | Run |
| --- | --- |
| Only the screens, with invented downloads | `cd app && npm run dev`, then http://localhost:5173 |
| Test the engine | `cargo test -p baaz-engine` |
| Test the shell | `cargo test -p baaz --lib` |
| Everything together, with a real browser (Windows) | `cd app && npx tauri build --debug --no-bundle`, then `cd ../e2e && npm ci && node run.mjs ../target/debug/baaz.exe` (add `--chrome` for Chrome instead of Edge) |
| Are all sentences translated? | `cd app && npm run words` |
| Windows installer | `cd app && npx tauri build --bundles nsis` |
| Android app | `cd app && npx tauri android build --apk --split-per-abi --target aarch64 armv7` |
| The website | `cd website && npm ci && npm run dev` |
| Every link, title and picture of the website | `cd website && npm run build && npm start`, then `node scripts/check.mjs` |
| New demo screens on the website, after changing the app's screens | `cd website && npm run demo` |
| The how-to video | `cd video && npm ci && FFMPEG=ffmpeg node build.mjs` (`--sheet` draws small pictures only) |

A sentence on the screen is written in English inside `t("…")` and gets its Roman Urdu in `app/src/lib/ur.ts`. `npm run words` complains when one is missing.

## Publishing

### Once

1. **GitHub.** Make a public repository and push this folder. Public repositories build and store everything for free.
2. **Android key.** `node scripts/android-key.mjs`. It writes the key into `secrets/`, which Git ignores, and gives it to GitHub when you are signed in with `gh auth login`. **Copy that folder to a safe place.** Without the key the app on people's phones can never be updated again.
3. **Vercel.** "Add New Project", choose the repository, set **Root Directory** to `website`, and deploy. Nothing else has to be filled in: the website learns the repository's name from Vercel.
4. **The app should know the website.** On GitHub under Settings, Secrets and variables, Actions, Variables: `BAAZ_SITE` = `https://your-address.vercel.app`.

### Every version

Write what is new in `CHANGELOG.md` under a line such as `## 1.1.0`, commit, and run:

```sh
node scripts/release.mjs 1.1.0
```

It writes the version everywhere, commits, tags and pushes. GitHub then builds for Windows, Mac, Linux and Android and publishes the files; that takes about 20 minutes. The website shows the new version within half an hour, and installed copies offer it to their users.

To see whether everything builds without publishing, press "Run workflow" on the Actions page under "Release".

### Settings that are never required

| Where | Name | For |
| --- | --- | --- |
| GitHub, variable | `BAAZ_SITE` | Links from the app and the extension to the website |
| GitHub, secrets | `ANDROID_KEYSTORE`, `ANDROID_PASSWORD` | Signing the APK; without them a release has no APK |
| GitHub, secrets | `AMO_ISSUER`, `AMO_SECRET` | Key of a free account on addons.mozilla.org, so that Firefox keeps the extension |
| Vercel | `BAAZ_SITE` | Only with your own domain, if Vercel does not report it |
| Vercel | `BAAZ_REPO` | Only if the website is not deployed from the repository itself |
| Vercel | `GITHUB_TOKEN` | Only if many builds hit GitHub's limit for anonymous questions |
| Vercel | `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Proves to the search engines that the website is yours |

## What costs nothing, and where the limits are

| Service | Free | Limit worth knowing |
| --- | --- | --- |
| GitHub | Public repository, builds, releases | One release file up to 2 GB; downloads are not counted |
| Vercel Hobby | The website | 100 GB traffic a month, and not for commercial use. App downloads do not count, they come from GitHub |
| Mozilla | Signing the Firefox extension | None |
| Edge Add-ons | Publishing for Edge | Free account |
| Chrome Web Store | Not used | One payment of 5 USD, and no YouTube downloads allowed. That is why people load the extension themselves |
| Apple | Not used | 99 USD a year for the App Store and for signed Mac apps. That is why there is no iPhone app, and why a Mac asks once |

## When something does not work

- **A video site stopped working.** yt-dlp is repaired within days when a site changes. Baaz fetches the new version by itself, on the phone too; Settings, Video has a button that does it at once.
- **The release has no APK.** The Android key is missing on GitHub. Run `node scripts/android-key.mjs`, then "Re-run all jobs".
- **The website shows no download buttons.** There is no release yet, or the newest one is a draft.
- **`npx tauri android build` cannot find Java or the NDK.** Set `JAVA_HOME`, `ANDROID_HOME` and `NDK_HOME`.

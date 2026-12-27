<p align="center"><img src="brand/icon.png" width="128" alt="Baaz: a falcon diving like a download arrow"></p>

# Baaz

A free, open-source download manager for **Windows, Mac, Linux and Android**, with an extension for every big browser. Baaz (باز) is Urdu for falcon. It does the work of IDM on more devices, with a clearer screen, and without a price.

- **Fast.** One file comes in up to 32 parts at once, and parts that finish early help the slow ones.
- **Nothing is lost.** After a power cut or a broken connection a download continues exactly where it stopped.
- **Every video quality.** 144p to 4K and 8K, or only the sound as MP3. The size is shown before you choose. Subtitles and whole playlists too.
- **Your browser knows it.** The extension hands over downloads and puts a Download button on videos.
- **It works while you sleep.** Queues with a timetable, speed and data limits, and "switch the computer off when done".
- **Two languages.** English and Roman Urdu, light and dark.

No advertisements, no account, no tracking, no trial period.

## Get it

The finished programs are on the [Releases](../../releases/latest) page. File names never change, so links to the newest version always work:

| Your device | File |
| --- | --- |
| Windows 10, 11 | `Baaz-Windows-Setup.exe`, or `Baaz-Windows-Portable.exe` without installation |
| Mac, macOS 12 or newer | `Baaz-Mac.dmg` for Apple and Intel chips |
| Linux | `Baaz-Linux.AppImage`, `Baaz-Linux.deb`, `Baaz-Linux.rpm`, `Baaz-Linux-ARM.deb` |
| Android 7 or newer | `Baaz-Android.apk`, on old phones `Baaz-Android-32bit.apk` |
| Chrome, Edge, Brave, Opera | `Baaz-Extension-Chrome.zip` |
| Firefox | `Baaz-Extension-Firefox.xpi` when Mozilla has signed it, otherwise the `.zip` |

Baaz is not signed with a paid certificate. Windows therefore asks once ("More info", then "Run anyway"), and on a Mac you allow it once under Settings, Privacy & Security. `SHA256SUMS.txt` in every release lets you check that a file arrived unchanged.

## What is in this repository

| Folder | What it is |
| --- | --- |
| [`crates/engine`](crates/engine) | The download engine, written in Rust: parts, resume, queues, timetables, video, website grabber |
| [`app`](app) | The app for Windows, Mac, Linux and Android: [Tauri](https://tauri.app) around a React screen |
| [`extension`](extension) | The browser extension |
| [`website`](website) | The website, made with Next.js and Framer Motion for Vercel |
| [`video`](video) | The how-to video, drawn and composed by code |
| [`e2e`](e2e) | Tests that use the real app and a real browser together |

[`docs/STRUCTURE.md`](docs/STRUCTURE.md) explains how everything fits together, how to work on it, and how to publish a version.

## Try it from the source

You need [Node.js](https://nodejs.org) 22 or newer, [Rust](https://rustup.rs), and the [system parts Tauri asks for](https://tauri.app/start/prerequisites/).

```sh
cd extension && npm ci && npm run build
cd ../app && npm ci && npx tauri dev
```

The website: `cd website && npm ci && npm run dev`, then open http://localhost:3100.

## Good to know

- Only download what you are allowed to keep. Protected films (DRM, such as Netflix) are not supported and will not be.
- Baaz is not connected to Internet Download Manager or Tonec Inc.; those names belong to them.
- Videos are read with [yt-dlp](https://github.com/yt-dlp/yt-dlp), which runs the players of websites in [Deno](https://deno.com) (on a phone in the script engine of its browser), and joined with [FFmpeg](https://ffmpeg.org). The desktop app fetches the three from their official pages the first time you need them and checks them; the Android app has them inside.

## Licence

[GPL-3.0-or-later](LICENSE): use it, change it, share it. Whoever shares a changed version shares its source too.

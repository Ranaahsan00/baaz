// What the website says about Baaz, in one place. Everything here is true of
// the version in this repository; change it together with the app.

export const ABILITIES = [
  {
    title: "It keeps going",
    points: [
      "Continues after a lost connection, a restart or a power cut, from the very byte where it stopped",
      "Accepts a fresh link when the old one has expired, and carries on",
      "Tries again by itself when a server is busy",
      "Checks the finished file against its MD5, SHA-1 or SHA-256 checksum",
    ],
  },
  {
    title: "It works while you sleep",
    points: [
      "Queues with a start time, a stop time and days of the week",
      "Shuts the computer down or puts it to sleep when the queue is done",
      "A speed limit that leaves room for calls and games",
      "A data limit for internet packages: so many GB in so many hours",
    ],
  },
  {
    title: "It finds files",
    points: [
      "The site grabber follows a website and lists every file on it",
      "Numbered links such as photo[1-200].jpg in one go",
      "All links of a page from the right-click menu",
      "Looks inside a ZIP before you download it",
      "Opens FTP links, which browsers no longer do",
    ],
  },
  {
    title: "It stays tidy",
    points: [
      "Videos, music, documents and programs go to their own folders",
      "Your own categories, with file types and websites",
      "Asks the virus protection already on your computer to scan each file",
      "Keeps logins in the password store of your system",
    ],
  },
];

export type Mark = boolean | string;

export const COMPARISON: { name: string; baaz: Mark; idm: Mark; short?: boolean }[] = [
  { name: "Price", baaz: "Free, for ever", idm: "Paid after a 30-day trial", short: true },
  { name: "Windows", baaz: "10 and 11", idm: "7 to 11", short: true },
  { name: "Mac and Linux", baaz: true, idm: false, short: true },
  { name: "Android phones", baaz: true, idm: false, short: true },
  { name: "Source code open to everyone", baaz: true, idm: false, short: true },
  { name: "Files split into parts, fetched together", baaz: "Up to 32", idm: "Up to 32", short: true },
  { name: "Resume after a power cut", baaz: true, idm: true, short: true },
  { name: "Takes over downloads from the browser", baaz: true, idm: true, short: true },
  { name: "Choose the quality of a video", baaz: true, idm: true, short: true },
  { name: "Queues and a scheduler", baaz: true, idm: true, short: true },
  { name: "Site grabber", baaz: true, idm: true },
  { name: "Speed limit and data limit", baaz: true, idm: true },
  { name: "New link for an expired download", baaz: true, idm: true },
  { name: "Virus scan of finished files", baaz: true, idm: true },
  { name: "Share a link to it from any phone app", baaz: true, idm: false },
  { name: "Brings in your list from IDM (.ef2)", baaz: true, idm: true },
  { name: "Dark mode that follows the system", baaz: true, idm: "Skins" },
  { name: "FTP links", baaz: true, idm: true },
  { name: "Offline copy of a whole website", baaz: "Not yet", idm: true, short: true },
  { name: "Company logins (NTLM, Kerberos)", baaz: "Not yet", idm: true, short: true },
  { name: "Languages", baaz: "English, Roman Urdu", idm: "About 30" },
];

export const QUESTIONS: { q: string; a: string; home?: boolean }[] = [
  {
    q: "Is Baaz really free?",
    a: "Yes. There is no trial, no licence key, no account and no advertising. Baaz is free software under the GPL licence, so its source code is open and nobody can turn it into a paid product later.",
    home: true,
  },
  {
    q: "Will it make my internet faster?",
    a: "It uses the line you have, fully. Many servers limit how fast one connection may go, and Baaz opens up to 32 of them, so such downloads finish several times sooner. If a single connection already fills your line, no download manager can make it faster.",
    home: true,
  },
  {
    q: "How do I download a video in 1080p or 4K?",
    a: "Press the Download button that the extension shows on the video, or paste the link of the page into Baaz. You get a list of every quality the site offers with its size. High qualities often come as separate picture and sound; Baaz fetches both and joins them for you. MP3 is one tap away.",
    home: true,
  },
  {
    q: "Which browsers does it work with?",
    a: "Chrome, Edge, Brave, Opera, Vivaldi and other browsers built on Chromium 119 or newer, and Firefox 128 or newer. The extension takes over downloads, adds a button to videos and puts Baaz in the right-click menu.",
    home: true,
  },
  {
    q: "Windows says “Windows protected your PC”. Is the file safe?",
    a: "Windows shows this for every program whose author has not bought a signing certificate, which costs money each year. Press More info, then Run anyway. To be certain that the file is the one we released, compare its SHA-256 checksum with the list on the release page.",
    home: true,
  },
  {
    q: "Can I bring my list over from IDM?",
    a: "Yes. In IDM choose Tasks, Export, To IDM export file. In Baaz open Settings, Backup and about, Bring in a list, and pick that .ef2 file. Text files with links work too.",
    home: true,
  },
  {
    q: "Is there a version for the iPhone?",
    a: "No. Apple only lets apps through its own store, which costs 99 dollars a year, and it stops apps from downloading in the background the way Baaz needs. Android phones and tablets are supported fully.",
    home: true,
  },
  {
    q: "What can Baaz not download?",
    a: "Anything with copy protection (DRM), such as Netflix, Disney+ or Spotify. Files behind the company logins called NTLM and Kerberos do not work yet either.",
    home: true,
  },
  {
    q: "What does Baaz know about me?",
    a: "Nothing. It has no servers of its own, collects nothing and sends nothing. It talks to the websites you download from, and to GitHub to fetch the free video tools and look for a new version. You can turn the second part off.",
  },
  {
    q: "Why does it fetch video tools the first time?",
    a: "Reading the qualities of a video, running the site’s player code and joining picture with sound is done by three free programs: yt-dlp, Deno and FFmpeg. They are about 100 MB together, so the computer app fetches them only when you download your first video. The Android app brings them along.",
  },
  {
    q: "Is it legal to download videos?",
    a: "That depends on the video and on where you live. Your own videos, works under a free licence and anything whose owner agrees are fine. Many sites do not allow downloads in their terms. Baaz leaves that decision, and the responsibility for it, with you.",
  },
  {
    q: "How do I update Baaz?",
    a: "It tells you when a new version is out and opens the download page. Install the new version over the old one; your list and settings stay. The video tools keep themselves up to date.",
  },
];

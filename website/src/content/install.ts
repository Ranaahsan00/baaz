import type { Os } from "@/lib/site";

export interface Install {
  title: string;
  description: string;
  intro: string;
  needs: string;
  steps: { name: string; text: string }[];
  /** What the system says about programs from outside its own shop. */
  warning: { title: string; text: string; steps: string[] };
  extra?: { title: string; points: string[] };
  shot: { src: string; alt: string; phone?: boolean };
}

const DARK = { src: "/shots/home-dark.webp", alt: "The Baaz dashboard in its dark look, with speed, downloads in progress and statistics" };
const LIGHT = { src: "/shots/home.webp", alt: "The Baaz dashboard with the total speed, downloads in progress and a chart of the last days" };

export const INSTALL: Record<Os, Install> = {
  windows: {
    title: "Download Baaz for Windows 10 and 11, free",
    description: "Free download manager for Windows 10 and 11. Up to 32 connections per file, resume, scheduler, video quality up to 4K and a browser extension. No ads, no trial.",
    intro: "A small installer, about 4 MB. It puts Baaz in your user folder, so it does not ask for an administrator.",
    needs: "Windows 10 or 11, 64-bit. The WebView2 part of Windows is fetched for you if it is missing.",
    steps: [
      { name: "Download the installer", text: "Press the button above. The file is called Baaz-Windows-Setup.exe." },
      { name: "Open it", text: "Double-click the file and follow the two steps. Baaz starts by itself afterwards." },
      { name: "Connect your browser", text: "In Baaz open Settings, Browser. It takes about a minute, and from then on downloads arrive in Baaz by themselves." },
    ],
    warning: {
      title: "If Windows says it protected your PC",
      text: "Windows warns about every program whose author has not bought a signing certificate. We have not, because Baaz earns no money. The source code is open, and every release lists the checksum of its files.",
      steps: ["Press More info.", "Press Run anyway."],
    },
    extra: {
      title: "No installation wanted?",
      points: ["Take the portable file instead. It is the whole app in one file and runs from anywhere, also from a USB stick.", "Your list and settings are kept in your user folder in both cases, so you can change your mind later."],
    },
    shot: LIGHT,
  },
  mac: {
    title: "Download Baaz for Mac, free download manager",
    description: "Free, open-source download manager for macOS on Apple silicon and Intel. Resume, scheduler, site grabber and video quality up to 4K. An IDM alternative for Mac.",
    intro: "IDM never came to the Mac. Baaz did: one download for Apple and Intel chips.",
    needs: "macOS 12 or newer, on a Mac with an Apple or Intel chip.",
    steps: [
      { name: "Download the DMG", text: "Press the button above. The file is called Baaz-Mac.dmg." },
      { name: "Move Baaz to Applications", text: "Open the DMG and drag the falcon onto the Applications folder." },
      { name: "Open it the first time", text: "Open Baaz from Applications. macOS asks once more, see below." },
    ],
    warning: {
      title: "If macOS says it cannot check Baaz",
      text: "Apple charges 99 dollars a year for the signature that removes this message. You only need to allow Baaz once.",
      steps: ["Press Done in the message.", "Open System Settings, then Privacy & Security.", "Scroll down to the line about Baaz and press Open Anyway.", "Confirm with your password or fingerprint."],
    },
    shot: DARK,
  },
  linux: {
    title: "Download Baaz for Linux: AppImage, DEB, RPM",
    description: "Free, open-source download manager for Linux as AppImage, DEB and RPM, also for ARM. Segmented downloads, scheduler, site grabber and video qualities.",
    intro: "Take the package for your distribution, or the AppImage, which runs nearly everywhere.",
    needs: "A desktop with WebKitGTK 4.1: Ubuntu 22.04, Debian 12, Fedora 38, Mint 21 or anything newer.",
    steps: [
      { name: "Download the package", text: "DEB for Ubuntu, Debian and Mint, RPM for Fedora and openSUSE, AppImage for the rest." },
      { name: "Install it", text: "Open the DEB or RPM with your software centre, or run: sudo apt install ./Baaz-Linux.deb" },
      { name: "Or start the AppImage", text: "Allow it to run with chmod +x Baaz-Linux.AppImage, then double-click it." },
    ],
    warning: {
      title: "If the AppImage does not start",
      text: "Newer distributions leave out a small library that AppImages need.",
      steps: ["On Ubuntu 24.04 or newer run: sudo apt install libfuse2t64", "Or use the DEB, which needs nothing extra."],
    },
    shot: DARK,
  },
  android: {
    title: "Download the Baaz APK for Android, free",
    description: "Free download manager APK for Android 7 and newer. Fast downloads in the background, resume, and video quality from 144p to 4K or MP3. No ads.",
    intro: "One APK, about 60 MB because the video tools are inside.",
    needs: "Android 7 or newer. Nearly every phone since 2017 is 64-bit; the 32-bit file is for older ones.",
    steps: [
      { name: "Download the APK", text: "Press the button above on your phone. The browser may ask if you want to keep the file; you do." },
      { name: "Allow your browser to install it", text: "Android asks this once for every browser. Turn the switch on and go back." },
      { name: "Share a link to Baaz", text: "In YouTube, Chrome or any other app press Share and choose Baaz. Pick a quality, and that is all." },
    ],
    warning: {
      title: "If Play Protect asks about Baaz",
      text: "It has not seen this app in the Play Store. Baaz cannot be there: Google does not allow apps that save YouTube videos.",
      steps: ["Press More details.", "Press Install anyway."],
    },
    extra: {
      title: "Good to know",
      points: ["Files go to Download/Baaz, where the gallery and every other app find them.", "Downloads continue while the screen is off. The notification shows how far they are and has a Pause button.", "Some phones stop background apps to save the battery. If that happens, open the app’s battery settings and choose Unrestricted."],
    },
    shot: { src: "/shots/phone-home.webp", alt: "Baaz on an Android phone", phone: true },
  },
};

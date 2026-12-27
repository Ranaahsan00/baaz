import { PageEnd, PageHead } from "@/components/Page";
import { page } from "@/lib/seo";

export const metadata = page({
  title: "Privacy: Baaz collects nothing",
  description: "Baaz has no servers, no accounts, no tracking and no advertising. This page lists every place the app, the extension and this website talk to.",
  path: "/privacy",
});

export default function Privacy() {
  return (
    <>
      <PageHead pose="shy" title="We do not know you, and that is the plan." trail={[{ name: "Privacy", path: "/privacy" }]}>
        <p>Baaz has no servers, no accounts and no statistics about its users. Here is everything it does with data. Last changed on 26 December 2026.</p>
      </PageHead>
      <div className="wrap prose pt-12 lg:pt-16">
        <h2>The app</h2>
        <p>Your downloads, settings and statistics are files on your own device. Nobody else receives them. Passwords that you save for websites are kept in the password store of your computer (Windows Credential Manager, macOS Keychain or the Linux Secret Service), and on Android in the private storage of the app.</p>
        <p>The app connects to:</p>
        <ul>
          <li>the websites you download from. They see your internet address, as with any browser;</li>
          <li>GitHub, to look for a new version of Baaz (you can turn this off) and to fetch and update the free video tools yt-dlp, Deno and FFmpeg;</li>
          <li>a proxy, if you enter one.</li>
        </ul>
        <h2>The browser extension</h2>
        <p>The extension talks only to the Baaz app on the same computer, after you have allowed it there. When you download something, it passes along the link, the page it came from and the cookies of that website, so that files behind a login arrive. None of this leaves your computer except to the website itself. It keeps no history.</p>
        <h2>Permissions on Android</h2>
        <ul>
          <li>Notifications: to show how far a download is, and when it is finished.</li>
          <li>Work in the background: to continue while the screen is off.</li>
          <li>Storage, on Android 10 and older only: to save files in your Downloads folder.</li>
          <li>Install packages: to open an APK that you have downloaded. Android still asks you each time.</li>
        </ul>
        <h2>This website</h2>
        <p>This website sets no cookies and uses no analytics. It is hosted by Vercel, which keeps short-lived technical logs with internet addresses to run the service, and the files come from GitHub. The live demo runs entirely in your browser.</p>
        <h2>Changes and questions</h2>
        <p>If this page ever changes, the history of the change is public in the source code. Questions are welcome in the project’s issue list on GitHub.</p>
      </div>
      <PageEnd />
    </>
  );
}

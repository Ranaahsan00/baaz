// The extension speaks the language chosen in the app.

const ur: Record<string, string> = {
  "Download": "Download",
  "Download with Baaz": "Baaz se download karein",
  "Download this video with Baaz…": "Yeh video Baaz se download karein…",
  "Download all links with Baaz…": "Sab links Baaz se download karein…",
  "Download selected links with Baaz…": "Chune hue links Baaz se download karein…",
  "Looking for qualities…": "Qualities dhoond rahe hain…",
  "Getting the video tools, only once: {n}%": "Video tools aa rahe hain, sirf pehli dafa: {n}%",
  "Video": "Video",
  "Only sound": "Sirf awaz",
  "Original file": "Asli file",
  "Sent to Baaz": "Baaz ko bhej diya",
  "Close": "Band karein",
  "Hide this button on {site}": "{site} par yeh button na dikhayein",
  "Try again": "Dobara koshish karein",
  "Try with my login": "Mere login ke saath koshish karein",
  "Uses your login on this site for this one video.": "Sirf is video ke liye is site par aap ka login istemal hoga.",
  "Baaz is not open.": "Baaz khula hua nahin hai.",
  "Open Baaz": "Baaz kholein",
  "This browser is not connected to Baaz yet.": "Yeh browser abhi Baaz se jura hua nahin.",
  "Connect": "Jorein",
  "Baaz could not take this one.": "Baaz yeh nahin le saka.",
  "No downloadable video was found on this page": "Is page par download hone wali koi video nahin mili",
  "This video is copy-protected (DRM) and cannot be downloaded": "Is video par copy protection (DRM) hai, download nahin ho sakti",
  "This website shows the video only to people who are signed in.": "Yeh website video sirf login walon ko dikhati hai.",
  "The site is turning this connection away for now. Try again later, or switch between Wi-Fi and mobile data.": "Site abhi is connection ko mana kar rahi hai. Kuch der baad koshish karein, ya Wi-Fi aur mobile data badal kar dekhein.",
  "The app is not open, or not installed yet.": "App khuli hui nahin, ya abhi install nahin hui.",
  "Take downloads from this browser": "Is browser ke downloads lein",
  "On {site}": "{site} par",
  "Leave the next download to the browser": "Agla download browser par chhorein",
  "Or hold Alt while you click a link": "Ya link par click karte waqt Alt dabaye rakhein",
  "Found on this page": "Is page par mila",
  "Nothing playing here yet. Start the video and look again.": "Abhi yahan kuch nahin chal raha. Video chala kar dobara dekhein.",
  "Video on this page": "Is page ki video",
  "Stream": "Stream",
  "Downloading now": "Abhi download ho rahe hain",
  "All links on this page…": "Is page ke sab links…",
  "Get": "Lein",
  "Qualities": "Qualities",
  "No links on this page.": "Is page par koi link nahin.",
  "Connect this browser to Baaz": "Is browser ko Baaz se jorein",
  "Your downloads then go to Baaz by themselves: faster, and safe to pause.": "Phir aap ke downloads khud Baaz mein jayenge: tez, aur jab chahein rok lein.",
  "Open the Baaz app": "Baaz app kholein",
  "Baaz is open and ready.": "Baaz khula hai aur tayyar hai.",
  "Looking for Baaz on this computer…": "Is computer par Baaz dhoond rahe hain…",
  "Do you not have it yet? Get it for free, then come back here.": "Abhi nahin hai? Muft le lein, phir yahan wapas aayein.",
  "Get Baaz": "Baaz lein",
  "Connect the two": "Dono ko jorein",
  "Baaz now asks whether to allow this browser. Check that it shows this number:": "Baaz ab pooch raha hai ke is browser ko ijazat deni hai ya nahin. Dekh lein ke wahan yahi number ho:",
  "Baaz said no. You can try again.": "Baaz ne mana kar diya. Dobara koshish kar sakte hain.",
  "Connected. You are ready.": "Jur gaya. Sab tayyar hai.",
  "Let it see the pages": "Pages dekhne ki ijazat dein",
  "Firefox asks once. Baaz needs this to catch downloads and to find videos.": "Firefox ek dafa poochta hai. Downloads pakarne aur videos dhoondne ke liye yeh zaroori hai.",
  "Allow": "Ijazat dein",
  "Try it": "Aazma kar dekhein",
  "Click any download on the web, or move the mouse over a video and press Download.": "Web par koi bhi download click karein, ya video par mouse le ja kar Download dabayein.",
  "Tip: press the puzzle icon in the browser and pin Baaz, so it is always one click away.": "Mashwara: browser mein puzzle wala icon dabayein aur Baaz ko pin kar lein, taake hamesha saamne rahe.",
};

let lang = "en";
export const setLanguage = (l: string) => { lang = l; };
export const language = () => lang;

export function t(text: string, vars?: Record<string, string | number>): string {
  let s = lang === "ur" ? (ur[text] ?? text) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

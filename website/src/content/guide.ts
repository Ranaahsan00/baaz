export interface Section {
  id: string;
  title: string;
  steps: string[];
  tip?: string;
  shot?: { src: string; alt: string };
}

export const GUIDE: Section[] = [
  {
    id: "first",
    title: "Your first download",
    steps: [
      "Copy the link of a file in your browser: right-click it and choose Copy link.",
      "Open Baaz and press Paste at the top. Baaz looks at the file and shows its name, size and folder.",
      "Change the name or folder if you like, then press Download.",
      "When it is done, double-click the file in the list to open it.",
    ],
    tip: "Links can also be dragged onto the Baaz window, or onto the small floating window if you switch that on in Settings.",
    shot: { src: "/shots/downloads.webp", alt: "The list of downloads in Baaz with progress, speed and time left" },
  },
  {
    id: "video",
    title: "A video in the quality you want",
    steps: [
      "Copy the address of the page with the video, for example from YouTube, Vimeo or Facebook.",
      "In Baaz open Video, paste it and press Show qualities.",
      "Choose Video or Only sound, then the quality. The size stands next to each one.",
      "Add subtitles or take the whole playlist if you want, and press Download.",
    ],
    tip: "The first time, Baaz fetches three free video tools, about 100 MB. After that the list appears within seconds.",
    shot: { src: "/shots/video.webp", alt: "Choosing the quality of a video in Baaz, from 4K down to MP3" },
  },
  {
    id: "browser",
    title: "Let the browser hand over downloads",
    steps: [
      "In Baaz open Settings, Browser, and press Save extension folder.",
      "In Chrome, Edge, Brave or Opera open the page chrome://extensions and turn on Developer mode at the top right.",
      "Press Load unpacked and choose the folder you just saved.",
      "Click the falcon in the browser and press Connect. Allow it in Baaz.",
    ],
    tip: "From now on downloads open in Baaz, and videos show a small Download button. To leave a single file to the browser, hold Alt while you click it. If a whole site should keep its downloads, add it under Never on these websites.",
  },
  {
    id: "phone",
    title: "On the phone",
    steps: [
      "Open the video or page in any app and press Share.",
      "Choose Baaz from the list. Swipe to the end of the row and press More if you do not see it.",
      "Pick a quality or press Download. You can switch the screen off.",
    ],
    tip: "Copied a link instead? Open Baaz and press Paste. Under Settings, General you can switch on Notice copied links, and Baaz asks by itself.",
  },
  {
    id: "many",
    title: "Many files at once",
    steps: [
      "Numbered files: write the changing part in brackets, like photo[1-200].jpg or part[01-12].rar.",
      "A list: paste several links, one on each line, or bring in a text file under Settings, Backup and about.",
      "Every link on a page: right-click the page in the browser and choose Download all links with Baaz.",
      "A whole website: open Site grabber, enter the address, choose the file types and how many clicks to follow.",
    ],
    shot: { src: "/shots/grabber.webp", alt: "The site grabber listing the files it found on a website" },
  },
  {
    id: "night",
    title: "Downloads at night",
    steps: [
      "Open Queues and choose the Night queue, or make your own.",
      "Turn on Run by the clock and set the start, the stop and the days.",
      "Choose what happens at the end: nothing, close Baaz, sleep, or shut the computer down.",
      "Send files to the queue from their menu: Move to Night queue.",
    ],
    tip: "Leave Baaz open in the background. It sits next to the clock and starts the queue by itself.",
    shot: { src: "/shots/queues.webp", alt: "A queue in Baaz that starts at night and shuts the computer down" },
  },
  {
    id: "limits",
    title: "Speed and data limits",
    steps: [
      "The switch for the speed limit is always in view at the bottom left. Click its name to change the number.",
      "Under Settings, Speed and data you can also limit the amount: for example 2 GB within 24 hours.",
      "Downloads stop at the limit and go on by themselves when there is data again.",
    ],
  },
  {
    id: "trouble",
    title: "When something does not work",
    steps: [
      "“The link may have expired”: open the page again, copy the new link, then choose Use a new link in the menu of the download. The part you already have is kept.",
      "“Needs a login”: use the browser extension, which passes your login along, or enter it under More options.",
      "“Only to people who are signed in”: open the video in your browser, press the button Baaz puts on it, then Try with my login.",
      "“The video could not be read”: press Look for updates under Settings, Video. Sites change often, and the video tools follow within days.",
      "“Cannot be resumed after a pause”: the server does not allow it. Let such files finish in one go.",
    ],
  },
];

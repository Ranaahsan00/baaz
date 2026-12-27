// The heavy half of Framer Motion. It is only ever fetched through engine() in
// index.tsx, after the page is on the screen, so it costs the first view nothing.
export { animate, domLayout } from "motion/react";

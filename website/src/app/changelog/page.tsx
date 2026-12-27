import { PageEnd, PageHead } from "@/components/Page";
import { page } from "@/lib/seo";
import { published, SOURCE } from "@/lib/site";

export const metadata = page({
  title: "What is new in Baaz: all versions",
  description: "Every release of the Baaz download manager with its changes, straight from GitHub.",
  path: "/changelog",
});

/** Release notes are plain Markdown; headings, lists and lines are all we use. */
function Notes({ text }: { text: string }) {
  const clean = (s: string) => s.replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  const blocks: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length}>{list.map((x, i) => <li key={i}>{x}</li>)}</ul>);
    list = [];
  };
  for (const line of text.split(/\r?\n/)) {
    const item = /^\s*[-*]\s+(.*)/.exec(line);
    if (item) { list.push(clean(item[1]!)); continue; }
    flush();
    const head = /^#+\s+(.*)/.exec(line);
    if (head) blocks.push(<h3 key={blocks.length}>{clean(head[1]!)}</h3>);
    else if (line.trim() && !line.startsWith("<")) blocks.push(<p key={blocks.length}>{clean(line)}</p>);
  }
  flush();
  return <div className="prose">{blocks}</div>;
}

export default async function Changelog() {
  const { list } = await published();
  return (
    <>
      <PageHead pose="hatch" title="What is new." trail={[{ name: "What is new", path: "/changelog" }]} />
      <div className="wrap max-w-[960px] pt-16 lg:pt-20">
        {list.length === 0 && <p className="lead">The first version is on its way.{SOURCE && <> Follow it <a className="font-semibold text-ember underline underline-offset-4" href={SOURCE}>on GitHub</a>.</>}</p>}
        {list.map((r) => (
          <article key={r.version} className="border-t border-line py-10">
            <h2 className="nums text-[2rem] font-bold tracking-tight">Baaz {r.version}</h2>
            <p className="nums text-ink-2"><time dateTime={r.date}>{new Date(r.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</time></p>
            <Notes text={r.notes} />
          </article>
        ))}
      </div>
      <PageEnd />
    </>
  );
}

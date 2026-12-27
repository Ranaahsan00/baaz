import Link from "next/link";
import { PageEnd, PageHead } from "@/components/Page";
import { Questions } from "@/components/Questions";
import { QUESTIONS } from "@/content/facts";
import { faq, page } from "@/lib/seo";
import { SOURCE } from "@/lib/site";

export const metadata = page({
  title: "Questions about Baaz: price, speed, safety, videos, IDM",
  description: "Is Baaz free? Does it make the internet faster? Is the EXE safe? How do I get a video in 4K? Is there an iPhone version? Short, honest answers.",
  path: "/faq",
});

export default function Faq() {
  return (
    <>
      <PageHead pose="wonder" title="Questions and answers." trail={[{ name: "Questions", path: "/faq" }]} extra={[faq(QUESTIONS)]} />
      <div className="wrap max-w-[960px] pt-16 lg:pt-20">
        <Questions list={QUESTIONS} open as="h2" />
        <p className="mt-10 text-ink-2">
          Not answered? The <Link href="/guide" className="font-semibold text-ember underline underline-offset-4">guide</Link> explains every part of the app
          {SOURCE && <>, and you can <a href={`${SOURCE}/issues`} className="font-semibold text-ember underline underline-offset-4">ask on GitHub</a></>}.
        </p>
      </div>
      <PageEnd />
    </>
  );
}

import { ArrowDown, ClipboardPaste, Link } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/bridge";
import { t } from "../lib/i18n";
import { takeText } from "../lib/store";
import { Button } from "../ui";

export function PasteBar() {
  const [text, setText] = useState("");
  const submit = async () => {
    const link = text.trim() || (await api.clipboard()).trim();
    takeText(link);
    setText("");
  };
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); void submit(); }}
      className="flex items-center gap-2 rounded-[18px] border border-line-strong bg-surface p-2 pl-4 shadow-card transition-[border,box-shadow] focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/20"
    >
      <Link size={19} className="shrink-0 text-ink-3" />
      <input
        value={text} onChange={(e) => setText(e.target.value)} aria-label={t("Link to a file or video")} type="text" inputMode="url"
        autoComplete="off" spellCheck={false} placeholder={t("Paste a file or video link")}
        className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-ink-3"
      />
      <Button type="submit" kind="primary" size="l" icon={text.trim() ? ArrowDown : ClipboardPaste} className="rounded-xl max-md:h-11 max-md:px-4">
        {text.trim() ? t("Download") : t("Paste")}
      </Button>
    </form>
  );
}

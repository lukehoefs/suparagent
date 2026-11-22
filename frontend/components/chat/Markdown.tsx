"use client";

import { Check, Copy } from "lucide-react";
import { createContext, Fragment, memo, useContext, useState, type ReactNode } from "react";
import { copyToClipboard } from "@/lib/clipboard";
import { api, ApiError } from "@/lib/api";
import { parseMarkdown, workspaceRelativePath, type Block, type Inline } from "@/lib/markdown";
import { useT } from "@/lib/use-i18n";
import styles from "./Markdown.module.css";

const WorkspaceDownloadContext = createContext<{ threadId: number | null; workspacePath: string | null }>({
  threadId: null,
  workspacePath: null,
});

function WorkspaceFileDownload({ path, children }: { path: string; children: ReactNode }) {
  const t = useT();
  const { threadId, workspacePath } = useContext(WorkspaceDownloadContext);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const relative = workspaceRelativePath(path, workspacePath);

  if (threadId === null || relative === null) return <Fragment>{children}</Fragment>;

  const download = async () => {
    setDownloading(true);
    setError(null);
    try {
      const url = await api.workspaceDownloadUrl(threadId, relative);
      const link = document.createElement("a");
      link.href = url;
      link.download = relative.split("/").at(-1) || "download";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("transcript.file.downloadFailed"));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void download()}
        disabled={downloading}
        aria-busy={downloading}
        className="cursor-pointer text-accent-text underline underline-offset-2 hover:opacity-80 disabled:cursor-wait disabled:text-faint"
      >
        {children}
        {downloading && <span className="ml-1 text-xs no-underline">{t("transcript.file.downloading")}</span>}
      </button>
      {error && <span role="alert" className="ml-1 text-xs text-danger">{error}</span>}
    </>
  );
}

function renderInline(nodes: Inline[]): ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case "text":
        return <Fragment key={i}>{node.text}</Fragment>;
      case "code":
        return (
          <code key={i} className="rounded-inner bg-code px-1 py-0.5 font-mono text-[0.85em]">
            {node.text}
          </code>
        );
      case "strong":
        return <strong key={i}>{renderInline(node.children)}</strong>;
      case "em":
        return <em key={i}>{renderInline(node.children)}</em>;
      case "del":
        return <del key={i}>{renderInline(node.children)}</del>;
      case "link":
        return (
          <a
            key={i}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-accent-text underline underline-offset-2 hover:opacity-80"
          >
            {renderInline(node.children)}
          </a>
        );
      case "workspace-file":
        return (
          <WorkspaceFileDownload key={i} path={node.path}>
            {renderInline(node.children)}
          </WorkspaceFileDownload>
        );
    }
  });
}

// A fenced block: its language (or "Text") and a copy button over the code, full column width.
// `tail` is the streaming caret when the answer is still being typed and this is its last block.
function CodeBlock({ lang, text, closed, tail }: { lang: string; text: string; closed: boolean; tail?: ReactNode }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-field border border-line">
      <div className="flex min-h-8 items-center justify-between gap-2 bg-inset py-0.5 pl-3 pr-1 text-xs text-muted">
        <span className="min-w-0 truncate font-mono">{lang || t("transcript.code.plain")}</span>
        <button
          type="button"
          onClick={copy}
          disabled={!closed && text === ""}
          aria-label={copied ? t("chat.copied") : t("transcript.code.copyLabel")}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-inner px-2 transition-colors duration-(--dur-fast) hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:text-faint touch:h-11 touch:px-3"
        >
          {copied ? <Check size={13} strokeWidth={2.2} aria-hidden="true" className="text-success" /> : <Copy size={13} strokeWidth={1.75} aria-hidden="true" />}
          <span aria-hidden="true">{copied ? t("chat.copied") : t("transcript.code.copy")}</span>
        </button>
      </div>
      <pre className="overflow-x-auto bg-code p-3 font-mono text-xs leading-relaxed text-ink">
        <code>{text}{tail}</code>
      </pre>
    </div>
  );
}

// Levels 1 and 2 take the heading steps; deeper ones keep the prose size around them (16 px in the
// chat, 14 in a room), in semibold, so a heading is never smaller than the text under it.
const HEADING_SIZE = ["", "text-h2", "text-h3", "", "", "", ""];

// Prose blocks keep a readable line (max-w-measure, 68ch); tables and code use the full column.
const MEASURE = "max-w-measure";

// The last line of a list, a quote or a nested list, where a streaming caret goes.
function renderBlocks(blocks: Block[], tail?: ReactNode): ReactNode {
  return blocks.map((block, i) => renderBlock(block, i, i === blocks.length - 1 ? tail : undefined));
}

function renderBlock(block: Block, key: number, tail?: ReactNode): ReactNode {
  switch (block.type) {
    case "paragraph":
      return (
        <p key={key} className={`my-2 whitespace-pre-wrap break-words first:mt-0 last:mb-0 ${MEASURE}`}>
          {renderInline(block.children)}
          {tail}
        </p>
      );
    case "heading":
      return (
        // A heading that opens the answer sits at the transcript's own gap (first:mt-0), as paragraphs do.
        <p key={key} role="heading" aria-level={block.level} className={`mt-4 mb-1 font-semibold first:mt-0 ${MEASURE} ${HEADING_SIZE[block.level]}`}>
          {renderInline(block.children)}
          {tail}
        </p>
      );
    case "code":
      return <CodeBlock key={key} lang={block.lang} text={block.text} closed={block.closed} tail={tail} />;
    case "quote":
      return (
        <blockquote key={key} className={`my-2 border-l-2 border-line pl-3 text-muted ${MEASURE}`}>
          {renderBlocks(block.blocks, tail)}
        </blockquote>
      );
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      const last = block.items.length - 1;
      return (
        <Tag
          key={key}
          start={block.ordered ? block.start : undefined}
          className={`my-2 space-y-1 pl-5 ${MEASURE} ${block.ordered ? "list-decimal" : "list-disc"}`}
        >
          {block.items.map((item, i) => {
            const sub = block.sub[i]?.length ? block.sub[i] : null;
            const end = i === last ? tail : undefined;
            return (
              <li key={i} className="break-words">
                {renderInline(item)}
                {!sub && end}
                {sub ? <div className="[&_ol]:my-1 [&_ul]:my-1">{renderBlocks(sub, end)}</div> : null}
              </li>
            );
          })}
        </Tag>
      );
    }
    case "table":
      return (
        <Fragment key={key}>
          <div className="my-2 overflow-x-auto rounded-field border border-line">
            <table className="min-w-full border-collapse text-xs">
              <thead>
                <tr>
                  {block.header.map((cell, i) => (
                    <th
                      key={i}
                      style={{ textAlign: (block.align[i] ?? undefined) as "left" | "right" | "center" | undefined }}
                      className="border-b border-line px-3 py-2 text-left text-small font-medium text-muted"
                    >
                      {renderInline(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, i) => (
                      <td
                        key={i}
                        style={{ textAlign: (block.align[i] ?? undefined) as "left" | "right" | "center" | undefined }}
                        className="border-b border-line px-3 py-2 [tr:last-child_&]:border-b-0"
                      >
                        {renderInline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {tail && <p className="leading-none">{tail}</p>}
        </Fragment>
      );
    case "rule":
      return (
        <Fragment key={key}>
          <hr className="my-3 border-line" />
          {tail && <p className="leading-none">{tail}</p>}
        </Fragment>
      );
  }
}

// An assistant answer as formatted text. It never renders raw HTML: the text is
// parsed to plain data first (see lib/markdown.ts), so it is safe on half-written
// answers while they stream. `live`: the answer is still being typed, and a caret
// sits at the end of its last line.
export const Markdown = memo(function Markdown({
  text,
  threadId = null,
  workspacePath = null,
  live = false,
}: {
  text: string;
  threadId?: number | null;
  workspacePath?: string | null;
  live?: boolean;
}) {
  const caret = live ? <span aria-hidden="true" className={styles.caret} /> : undefined;
  const blocks = parseMarkdown(text);
  return (
    <WorkspaceDownloadContext.Provider value={{ threadId, workspacePath }}>
      <div className="text-ink">
        {renderBlocks(blocks, caret)}
        {caret && blocks.length === 0 && caret}
      </div>
    </WorkspaceDownloadContext.Provider>
  );
});

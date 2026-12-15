"use client";

import { useCallback, useRef } from "react";
import type { Editor } from "@tiptap/react";
import RichTextEditor from "@/components/ui/RichTextEditor";
import type { OfferField } from "@/lib/offersApi";

interface Props {
  value: string;
  onChange: (html: string) => void;
  fields: OfferField[];
}

/** The letter: rich text, with fields like {{salary}} that are filled in for each candidate. */
export default function LetterEditor({ value, onChange, fields }: Props) {
  const editorRef = useRef<Editor | null>(null);
  const onEditor = useCallback((e: Editor) => {
    editorRef.current = e;
  }, []);

  const insert = (name: string) => {
    const token = `{{${name}}}`;
    const ed = editorRef.current;
    if (ed) ed.chain().focus().insertContent(token).run();
    else onChange(`${value}<p>${token}</p>`);
  };

  return (
    <div className="space-y-2">
      <div>
        <p className="text-xs text-gray-500">
          Click a field to add it where your cursor is. Each one is filled in from the offer when it&apos;s sent.
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {fields.map((f) => (
            <button
              key={f.name}
              type="button"
              title={f.label}
              onClick={() => insert(f.name)}
              className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-200"
            >
              {`{{${f.name}}}`}
            </button>
          ))}
        </div>
      </div>
      <RichTextEditor value={value} onChange={onChange} onEditor={onEditor} noImages placeholder="Write the letter..." />
    </div>
  );
}

/** The letter as the candidate sees it (HTML cleaned by the server). */
export function LetterPaper({ html, className = "" }: { html: string; className?: string }) {
  return (
    <div
      className={`prose prose-sm max-w-none rounded-lg border border-gray-200 bg-white p-6 text-gray-800 shadow-sm dark:border-gray-700 ${className}`}
      // The server cleans letters to a small allowlist of tags before storing or rendering them.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** The letter with the candidate's acceptance under it (for printing an accepted offer). */
export function withSignature(html: string, acceptedName?: string | null, at?: string | null): string {
  if (!acceptedName) return html;
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const when = at ? new Date(at.endsWith("Z") ? at : `${at}Z`).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" }) : "";
  return `${html}<hr><p><strong>Accepted</strong> by ${esc(acceptedName)}${when ? `, ${esc(when)}` : ""} (signed online via PreviewCV)</p>`;
}

/** Opens the browser's print dialog for a letter (print or save as PDF). */
export function printLetter(html: string, title: string) {
  const w = window.open("", "_blank", "width=820,height=1000");
  if (!w) return;
  const safeTitle = title.replace(/[<>&"]/g, "");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title>
<style>body{font-family:Georgia,'Times New Roman',serif;color:#111;max-width:720px;margin:40px auto;padding:0 24px;line-height:1.55;font-size:15px}
h1,h2,h3,h4{font-family:Arial,Helvetica,sans-serif}ul{padding-left:22px}@page{margin:18mm}</style></head>
<body>${html}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}

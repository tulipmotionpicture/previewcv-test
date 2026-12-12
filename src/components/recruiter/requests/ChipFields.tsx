"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { SkillSearch } from "@/components/masters";
import { BTN_SECONDARY, INPUT } from "../ats/atsUi";

/** Adds a value unless it's already there (any case) or the list is full. */
function addTo(list: string[], raw: string, max: number): string[] {
  const v = raw.trim().slice(0, 80);
  if (!v || list.length >= max || list.some((x) => x.toLowerCase() === v.toLowerCase())) return list;
  return [...list, v];
}

/** Chips like the Create job form's (blue, with a remove button). */
export function Chips({ items, onRemove }: { items: string[]; onRemove: (item: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {items.map((s) => (
        <span key={s}
          className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
          {s}
          <button type="button" aria-label={`Remove ${s}`} onClick={() => onRemove(s)}
            className="hover:text-blue-900 dark:hover:text-blue-200">
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}

interface ListProps {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  max?: number;
}

/** Skills from the skills list, or your own when nothing matches (press Enter). */
export function SkillsField({ value, onChange, placeholder, max = 60 }: ListProps) {
  const [text, setText] = useState("");
  const add = (s: string) => {
    onChange(addTo(value, s, max));
    setText("");
  };
  return (
    <div>
      <SkillSearch
        skill={text}
        onChange={(s) => {
          if (!s) setText("");
          else if (s.id > 0) add(s.skillName);
          else setText(s.skillName);
        }}
        placeholder={placeholder}
        renderInput={({ value: v, onChange: typed, onFocus, onBlur, onKeyDown }) => (
          <input className={`${INPUT} w-full`} value={v} placeholder={placeholder}
            onChange={typed} onFocus={onFocus} onBlur={onBlur}
            onKeyDown={(e) => {
              onKeyDown(e);
              if (e.key === "Enter" && !e.defaultPrevented) {
                e.preventDefault();
                add(text);
              } else if (e.key === "Backspace" && !text && value.length) {
                onChange(value.slice(0, -1));
              }
            }} />
        )}
      />
      <Chips items={value} onRemove={(s) => onChange(value.filter((x) => x !== s))} />
    </div>
  );
}

/** Free-text categories/keywords, added with Enter or the Add button (as on the Create job form). */
export function CategoriesField({ value, onChange, placeholder, max = 30 }: ListProps) {
  const [text, setText] = useState("");
  const add = () => {
    onChange(addTo(value, text, max));
    setText("");
  };
  return (
    <div>
      <div className="flex gap-2">
        <input className={`${INPUT} w-full`} value={text} placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }} />
        <button type="button" className={BTN_SECONDARY} onClick={add}>Add</button>
      </div>
      <Chips items={value} onRemove={(s) => onChange(value.filter((x) => x !== s))} />
    </div>
  );
}

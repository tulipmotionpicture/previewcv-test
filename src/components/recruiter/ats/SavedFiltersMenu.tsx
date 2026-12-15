"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, ChevronDown, Trash2, Users } from "lucide-react";
import type { SavedFilter } from "@/types/ats";
import { atsApi } from "@/lib/atsApi";
import { useToast } from "@/context/ToastContext";
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, errorMessage } from "./atsUi";

interface Props {
  /** The filters currently on screen, to save. */
  current: SavedFilter["filters"];
  hasFilters: boolean;
  onApply: (filters: SavedFilter["filters"]) => void;
}

/** Pick a saved filter, or save the current one (privately or for the team). */
export default function SavedFiltersMenu({ current, hasFilters, onApply }: Props) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<SavedFilter[]>([]);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = () => atsApi.savedFilters().then(setItems).catch(() => {});
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const save = async () => {
    if (!name.trim()) return;
    try {
      await atsApi.saveFilter({ name: name.trim(), filters: current, is_shared: shared });
      toast.success("Filter saved");
      setSaving(false);
      setName("");
      setShared(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the filter"));
    }
  };

  return (
    <div className="relative" ref={box}>
      <button className={BTN_SECONDARY} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Bookmark className="h-4 w-4" /> Saved filters <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="absolute right-0 z-[55] mt-1 w-72 rounded-xl border border-[#E1E8F1] bg-white p-2 shadow-lg dark:border-gray-700 dark:bg-[#282727]">
          {items.length === 0 && !saving && (
            <p className="px-2 py-3 text-sm text-gray-500 dark:text-gray-400">
              No saved filters yet. Set up the filters you use often, then save them here.
            </p>
          )}
          <ul className="max-h-64 overflow-y-auto">
            {items.map((f) => (
              <li key={f.id} className="group flex items-center gap-1 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                <button
                  className="flex min-w-0 flex-1 items-center gap-2 px-2 py-2 text-left text-sm text-gray-800 dark:text-gray-100"
                  onClick={() => {
                    onApply(f.filters);
                    setOpen(false);
                  }}
                >
                  <span className="truncate">{f.name}</span>
                  {f.is_shared && <Users className="h-3.5 w-3.5 shrink-0 text-gray-400" aria-label="Shared with the team" />}
                </button>
                {f.can_edit && (
                  <button
                    aria-label={`Delete ${f.name}`}
                    className="mr-1 rounded p-1 text-gray-400 opacity-0 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
                    onClick={async () => {
                      if (!window.confirm(`Delete the saved filter “${f.name}”?`)) return;
                      try {
                        await atsApi.deleteFilter(f.id);
                        load();
                      } catch (e) {
                        toast.error(errorMessage(e, "Couldn't delete it"));
                      }
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-1 border-t border-gray-100 pt-2 dark:border-gray-700">
            {saving ? (
              <div className="space-y-2 px-1">
                <input
                  autoFocus
                  className={`${INPUT} w-full`}
                  placeholder="Name, e.g. Python · Bengaluru · 30 days"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && save()}
                />
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
                  <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
                  Share with the team
                </label>
                <div className="flex justify-end gap-2">
                  <button className={BTN_SECONDARY} onClick={() => setSaving(false)}>
                    Cancel
                  </button>
                  <button className={BTN_PRIMARY} disabled={!name.trim()} onClick={save}>
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <button
                className="w-full rounded-lg px-2 py-2 text-left text-sm font-medium text-primary-blue hover:bg-gray-50 disabled:text-gray-400 dark:hover:bg-gray-700/50"
                disabled={!hasFilters}
                title={hasFilters ? undefined : "Set some filters first"}
                onClick={() => setSaving(true)}
              >
                Save current filters…
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

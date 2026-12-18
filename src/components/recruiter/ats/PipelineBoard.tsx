"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AtsCard, AtsStage } from "@/types/ats";
import { ChevronRight, Maximize2, Minus, Plus } from "lucide-react";
import { isClosedStatus, shortDate, stageColor } from "./atsUi";
import { RecommendationBadge, ScoreRing, SkillsSummary, TierBadge } from "./ScoreParts";
import CandidateFacts from "./CandidateFacts";

interface Props {
  stages: AtsStage[];
  columns: Record<number, AtsCard[]>;
  loading: boolean;
  selected: Set<number>;
  onToggle: (id: number) => void;
  onOpen: (id: number) => void;
  onDrop: (card: AtsCard, stage: AtsStage) => void;
  canMoveTo: (card: AtsCard, stage: AtsStage) => boolean;
  onLoadMore: (stageId: number) => void;
}

// Board zoom: fixed steps, or "fit" to show every stage across the width.
const ZOOMS = [0.4, 0.5, 0.6, 0.75, 0.9, 1];
const MIN_ZOOM = ZOOMS[0];
// Below this, cards shrink to one line so names stay readable.
const COMPACT_BELOW = 0.75;
const GAP = 12;
const ZOOM_KEY = "ats.board.zoom";
const COLLAPSE_KEY = "ats.board.collapseEmpty";

type ZoomPref = number | "fit";

function readPref<T>(key: string, fallback: T, parse: (v: string) => T | undefined): T {
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? fallback : parse(v) ?? fallback;
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
}

/**
 * Kanban board: one column per stage. Cards drag between columns (mouse), and
 * every card also has a "Move to" menu so keyboard and touch users can move it.
 * The board zooms out (or fits every stage in view); below 75% cards shrink to
 * one line, and empty stages can fold into thin strips.
 */
export default function PipelineBoard({
  stages, columns, loading, selected, onToggle, onOpen, onDrop, canMoveTo, onLoadMore,
}: Props) {
  const [dragging, setDragging] = useState<AtsCard | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [zoomPref, setZoomPref] = useState<ZoomPref>(1);
  const [collapseEmpty, setCollapseEmpty] = useState(false);
  const outer = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  // The board (and so ``outer``) exists once the first load is done.
  const shown = !(loading && stages.length === 0);

  // Remembered per browser.
  useEffect(() => {
    setZoomPref(readPref<ZoomPref>(ZOOM_KEY, 1, (v) => (v === "fit" ? "fit" : Number(v) >= MIN_ZOOM && Number(v) <= 1 ? Number(v) : undefined)));
    setCollapseEmpty(readPref(COLLAPSE_KEY, false, (v) => v === "1"));
  }, []);

  // The board's width, and the height left below it on the page (columns fill it).
  const measure = useCallback(() => {
    const el = outer.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const width = el.clientWidth;
    const height = Math.max(320, window.innerHeight - top - 24);
    setBox((b) => (Math.abs(b.width - width) > 1 || Math.abs(b.height - height) > 1 ? { width, height } : b));
  }, []);
  useLayoutEffect(() => {
    measure();
  });
  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, shown]);

  const open = stages.filter((s) => !isClosedStatus(s.maps_to_status));
  const closed = stages.filter((s) => isClosedStatus(s.maps_to_status));
  const isFolded = (s: AtsStage) => collapseEmpty && (s.count ?? (columns[s.id] || []).length) === 0;

  // Width of all the columns at 100%, with full or one-line cards.
  const naturalWidth = (compactCards: boolean) => {
    const w = (s: AtsStage, closedCol: boolean) =>
      isFolded(s) ? 44 : compactCards ? (closedCol ? 180 : 208) : closedCol ? 240 : 272;
    const widths = [...open.map((s) => w(s, false)), ...closed.map((s) => w(s, true))];
    const items = widths.length + (closed.length > 0 ? 1 : 0);
    return widths.reduce((a, b) => a + b, 0) + (closed.length > 0 ? 1 : 0) + GAP * Math.max(0, items - 1);
  };
  const fitZoom = () => {
    if (!box.width) return 1;
    const full = box.width / naturalWidth(false);
    if (full >= COMPACT_BELOW) return Math.min(1, full);
    return Math.max(MIN_ZOOM, Math.min(COMPACT_BELOW - 0.01, box.width / naturalWidth(true)));
  };
  const zoom = zoomPref === "fit" ? fitZoom() : zoomPref;
  const compactCards = zoom < COMPACT_BELOW;
  // Zoomed out, text keeps its on-screen size: only the layout shrinks.
  const px = (size: number) => (compactCards ? { fontSize: `${size / zoom}px`, lineHeight: 1.25 } : undefined);

  const setZoom = (z: ZoomPref) => {
    setZoomPref(z);
    writePref(ZOOM_KEY, String(z));
  };

  // --- Shortcuts: hold Ctrl (Cmd on a Mac) or Space, then scroll to zoom or drag to move.
  // A trackpad pinch arrives as Ctrl + scroll, so it zooms too.
  const zoomNow = useRef(zoom);
  zoomNow.current = zoom;
  const anchor = useRef<{ x: number; contentX: number } | null>(null);
  // The wheel's zoom before rounding, so many small steps (a slow trackpad pinch) add up.
  const zoomTarget = useRef<number | null>(null);
  const spaceHeld = useRef(false);
  const hovering = useRef(false);
  const panMoved = useRef(false);
  const [panReady, setPanReady] = useState(false);
  const [panning, setPanning] = useState(false);

  /** Zoom to ``next``, keeping the point under the pointer where it is. */
  const zoomAt = useRef((next: number, clientX: number) => {});
  zoomAt.current = (next: number, clientX: number) => {
    const el = outer.current;
    const old = zoomNow.current;
    const z = Math.min(1, Math.max(MIN_ZOOM, Math.round(next * 100) / 100));
    if (z === old) return;
    if (el) {
      const x = clientX - el.getBoundingClientRect().left;
      anchor.current = { x, contentX: (el.scrollLeft + x) / old };
    }
    setZoom(z);
  };
  useLayoutEffect(() => {
    if (zoomTarget.current !== null && Math.abs(zoomTarget.current - zoom) > 0.02) zoomTarget.current = null;
    const el = outer.current;
    if (el && anchor.current) {
      el.scrollLeft = anchor.current.contentX * zoom - anchor.current.x;
      anchor.current = null;
    }
  }, [zoom]);

  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || spaceHeld.current)) return;
      e.preventDefault(); // not the page's own zoom or scroll
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1; // lines or pages (Firefox)
      const base = zoomTarget.current ?? zoomNow.current;
      const next = Math.min(1, Math.max(MIN_ZOOM, base * Math.exp(-e.deltaY * unit * 0.0015)));
      zoomTarget.current = next;
      zoomAt.current(next, e.clientX);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [shown]);

  useEffect(() => {
    // Space keeps its own job on fields, buttons and links, and while a dialog is open.
    const typing = (t: EventTarget | null) =>
      (t instanceof HTMLElement &&
        (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(t.tagName) ||
          t.getAttribute("role") === "button")) ||
      !!document.querySelector('[aria-modal="true"]');
    const sync = (e: KeyboardEvent) => setPanReady(hovering.current && (e.ctrlKey || e.metaKey || spaceHeld.current));
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && hovering.current && !typing(e.target)) {
        e.preventDefault(); // don't scroll the page or press a focused button
        spaceHeld.current = true;
      }
      sync(e);
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeld.current = false;
      sync(e);
    };
    const reset = () => {
      spaceHeld.current = false;
      setPanReady(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, []);

  /** Drag the board around while the shortcut is held (instead of dragging a card). */
  const startPan = (e: React.MouseEvent) => {
    const el = outer.current;
    if (!el || e.button !== 0 || !(e.ctrlKey || e.metaKey || spaceHeld.current)) return;
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: window.scrollY };
    panMoved.current = false;
    setPanning(true);
    const move = (m: MouseEvent) => {
      const dx = m.clientX - start.x;
      const dy = m.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) panMoved.current = true;
      el.scrollLeft = start.left - dx;
      window.scrollTo({ top: start.top - dy });
    };
    const end = () => {
      setPanning(false);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", end);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
  };
  const step = (dir: 1 | -1) => {
    const next = dir > 0 ? ZOOMS.find((z) => z > zoom + 0.001) : [...ZOOMS].reverse().find((z) => z < zoom - 0.001);
    if (next) setZoom(next);
  };

  const column = (stage: AtsStage, closedCol: boolean) => {
    const cards = columns[stage.id] || [];
    const count = stage.count ?? cards.length;
    const allowed = dragging ? canMoveTo(dragging, stage) && dragging.stage_id !== stage.id : false;
    const height = box.height ? box.height / zoom : undefined;
    const drop = {
      onDragOver: (e: React.DragEvent) => {
        if (!dragging) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = allowed ? "move" : "none";
        setOver(stage.id);
      },
      onDragLeave: () => setOver((o) => (o === stage.id ? null : o)),
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setOver(null);
        if (dragging) onDrop(dragging, stage);
        setDragging(null);
      },
    };
    const ring = over === stage.id ? (allowed ? "ring-2 ring-primary-blue/50" : "ring-2 ring-red-300") : "";
    if (isFolded(stage)) {
      // A thin strip that still takes a dropped card.
      return (
        <section
          key={stage.id}
          aria-label={`${stage.name}, no candidates`}
          title={`${stage.name}: no candidates`}
          style={{ height }}
          {...drop}
          className={`flex w-[44px] shrink-0 flex-col items-center gap-2 rounded-2xl py-3 transition-colors ${stageColor(stage.color).column} ${ring}`}
        >
          <span className={`h-2 w-2 shrink-0 rounded-full ${stageColor(stage.color).dot}`} aria-hidden />
          <span style={px(12)} className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">0</span>
          <h3 style={px(13)} className="whitespace-nowrap text-sm font-semibold text-gray-700 [writing-mode:vertical-rl] dark:text-gray-200">{stage.name}</h3>
        </section>
      );
    }
    return (
      <section
        key={stage.id}
        aria-label={`${stage.name}, ${count} candidates`}
        style={{ height }}
        {...drop}
        className={`flex flex-col rounded-2xl ${stageColor(stage.color).column} ${
          compactCards ? (closedCol ? "w-[180px]" : "w-[208px]") : closedCol ? "w-[240px]" : "w-[272px]"
        } shrink-0 transition-colors ${ring}`}
      >
        <header className="flex items-center gap-2 px-3.5 pb-2 pt-3">
          <span className={`h-2 w-2 shrink-0 rounded-full ${stageColor(stage.color).dot}`} aria-hidden />
          <h3 style={px(12.5)} title={stage.name} className="truncate text-sm font-semibold text-gray-800 dark:text-gray-100">
            {stage.name}
          </h3>
          <span style={px(12)} className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">{count}</span>
        </header>
        <div className={`flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2 ${compactCards ? "gap-1.5" : "gap-2"} ${height ? "" : "max-h-[calc(100vh-330px)] min-h-[120px]"}`}>
          {cards.map((card) => (
            <Card
              compact={compactCards}
              zoom={zoom}
              key={card.id}
              card={card}
              stages={stages}
              selected={selected.has(card.id)}
              onToggle={() => onToggle(card.id)}
              onOpen={() => onOpen(card.id)}
              onMove={(s) => onDrop(card, s)}
              canMoveTo={(s) => canMoveTo(card, s)}
              onDragStart={() => setDragging(card)}
              onDragEnd={() => {
                setDragging(null);
                setOver(null);
              }}
            />
          ))}
          {!loading && cards.length === 0 && (
            <p style={px(11)} className="px-2 py-6 text-center text-xs text-gray-400">No candidates</p>
          )}
          {cards.length < count && (
            <button
              style={px(12)}
              onClick={() => onLoadMore(stage.id)}
              className="rounded-lg py-2 text-xs font-medium text-primary-blue hover:bg-white dark:hover:bg-gray-800"
            >
              Show more ({count - cards.length})
            </button>
          )}
        </div>
      </section>
    );
  };

  if (loading && stages.length === 0) {
    return (
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-64 w-[272px] shrink-0 animate-pulse rounded-xl bg-gray-100 dark:bg-gray-800" />
        ))}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-end gap-3 text-sm">
        <label className="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
          <input
            type="checkbox"
            checked={collapseEmpty}
            onChange={(e) => {
              setCollapseEmpty(e.target.checked);
              writePref(COLLAPSE_KEY, e.target.checked ? "1" : "0");
            }}
          />
          Fold empty stages
        </label>
        <span className="hidden text-xs text-gray-400 lg:inline">Hold Ctrl (Cmd on Mac) or Space: scroll to zoom, drag to move</span>
        <div className="flex items-center overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-[#282727]" role="group" aria-label="Board zoom">
          <button aria-label="Zoom out" disabled={zoom <= MIN_ZOOM + 0.001} onClick={() => step(-1)} className="px-2 py-1.5 text-gray-600 hover:bg-gray-50 disabled:opacity-30 dark:text-gray-300 dark:hover:bg-gray-700">
            <Minus className="h-4 w-4" />
          </button>
          <button
            title="Back to 100%"
            onClick={() => setZoom(1)}
            className="w-14 border-x border-gray-200 py-1.5 text-center text-xs font-medium tabular-nums text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button aria-label="Zoom in" disabled={zoom >= 1} onClick={() => step(1)} className="px-2 py-1.5 text-gray-600 hover:bg-gray-50 disabled:opacity-30 dark:text-gray-300 dark:hover:bg-gray-700">
            <Plus className="h-4 w-4" />
          </button>
          <button
            onClick={() => setZoom("fit")}
            aria-pressed={zoomPref === "fit"}
            className={`flex items-center gap-1 border-l border-gray-200 px-2.5 py-1.5 text-xs font-medium dark:border-gray-700 ${
              zoomPref === "fit" ? "bg-blue-50 text-primary-blue dark:bg-blue-900/30" : "text-gray-700 hover:bg-gray-50 dark:text-gray-200 dark:hover:bg-gray-700"
            }`}
          >
            <Maximize2 className="h-3.5 w-3.5" /> Fit all stages
          </button>
        </div>
      </div>
      <div
        ref={outer}
        onMouseEnter={(e) => {
          hovering.current = true;
          setPanReady(e.ctrlKey || e.metaKey || spaceHeld.current);
        }}
        onMouseLeave={() => {
          hovering.current = false;
          if (!panning) setPanReady(false);
        }}
        onMouseDownCapture={startPan}
        onDragStartCapture={(e) => {
          if (panReady || panning) e.preventDefault(); // the shortcut moves the board, not the card
        }}
        onClickCapture={(e) => {
          if (panMoved.current) {
            e.preventDefault(); // the end of a drag isn't a click on a card
            e.stopPropagation();
            panMoved.current = false;
          }
        }}
        onContextMenu={(e) => {
          if (panReady || panning) e.preventDefault(); // Ctrl + click on a Mac
        }}
        className={`overflow-x-auto pb-3 ${loading ? "opacity-70" : ""} ${
          panning ? "cursor-grabbing select-none [&_*]:!cursor-grabbing" : panReady ? "cursor-grab [&_*]:!cursor-grab" : ""
        }`}
      >
        <div className="flex gap-3" style={{ zoom }}>
          {open.map((s) => column(s, false))}
          {closed.length > 0 && <div className="w-px shrink-0 self-stretch bg-gray-200 dark:bg-gray-700" aria-hidden />}
          {closed.map((s) => column(s, true))}
        </div>
      </div>
    </div>
  );
}

function Card({
  card, stages, selected, onToggle, onOpen, onMove, canMoveTo, onDragStart, onDragEnd, compact = false, zoom = 1,
}: {
  compact?: boolean;
  zoom?: number;
  card: AtsCard;
  stages: AtsStage[];
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onMove: (s: AtsStage) => void;
  canMoveTo: (s: AtsStage) => boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const name = card.applicant.full_name || "Unnamed candidate";
  const targets = stages.filter((s) => s.id !== card.stage_id && canMoveTo(s));
  // First-round triage: one click to shortlist or reject while still being screened.
  const screening = card.status === "applied" || card.status === "under_review";
  const shortlist = screening ? targets.find((s) => s.maps_to_status === "shortlisted") : undefined;
  const reject = screening ? targets.find((s) => s.maps_to_status === "rejected") : undefined;
  if (compact) {
    // Zoomed out: one line per candidate. Sizes are divided by the zoom so they stay
    // the same on screen.
    const k = 1 / zoom;
    return (
      <article
        draggable
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(card.id));
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        style={{ padding: `${6 * k}px ${6 * k}px`, gap: `${6 * k}px` }}
        className={`flex cursor-grab items-center rounded-lg border bg-white shadow-sm active:cursor-grabbing dark:bg-[#282727] ${
          selected ? "border-primary-blue ring-1 ring-primary-blue" : "border-gray-200 hover:border-gray-300 dark:border-gray-700"
        }`}
      >
        <input
          type="checkbox"
          aria-label={`Select ${name}`}
          checked={selected}
          onChange={onToggle}
          style={{ width: 13 * k, height: 13 * k }}
          className="shrink-0 cursor-pointer rounded border-gray-300"
        />
        <button onClick={onOpen} title={`Open ${name}`} style={{ gap: `${6 * k}px` }} className="flex min-w-0 flex-1 items-center text-left">
          {card.relevance_score != null && !card.insufficient_data && (
            <span
              style={{ fontSize: `${11 * k}px`, minWidth: 24 * k, padding: `${1 * k}px ${4 * k}px` }}
              className="shrink-0 rounded-full bg-blue-50 text-center font-semibold tabular-nums text-primary-blue dark:bg-blue-900/40"
            >
              {Math.round(card.relevance_score)}
            </span>
          )}
          <span style={{ fontSize: `${13 * k}px`, lineHeight: 1.25 }} className="line-clamp-2 break-words font-semibold text-gray-900 dark:text-gray-100">
            {name}
          </span>
          {!card.viewed && <span className="h-2 w-2 shrink-0 rounded-full bg-primary-blue" title="Not opened yet" />}
        </button>
        {targets.length > 0 && (
          // Touch and keyboard can't drag: the same Move menu as the full card.
          <select
            aria-label={`Move ${name} to`}
            value=""
            onChange={(e) => {
              const st = stages.find((x) => x.id === Number(e.target.value));
              if (st) onMove(st);
            }}
            style={{ fontSize: `${11 * k}px`, width: 22 * k }}
            title="Move to…"
            className="shrink-0 cursor-pointer appearance-none rounded border border-gray-200 bg-transparent text-center text-gray-500 dark:border-gray-600"
          >
            <option value="">⋯</option>
            {targets.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        )}
      </article>
    );
  }
  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(card.id));
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`group cursor-grab rounded-lg border bg-white dark:bg-[#282727] p-3 shadow-sm active:cursor-grabbing ${
        selected ? "border-primary-blue ring-1 ring-primary-blue" : "border-gray-200 dark:border-gray-700 hover:border-gray-300"
      }`}
    >
      {/* Name row: a tinted band that opens the candidate's details. */}
      <div className="group/open -mx-1.5 -mt-1.5 flex items-center gap-2.5 rounded-md bg-[#F3F6FA] px-2 py-1.5 transition-colors hover:bg-[#E6EDF7] dark:bg-white/5 dark:hover:bg-white/10">
        <input
          type="checkbox"
          aria-label={`Select ${name}`}
          checked={selected}
          onChange={onToggle}
          className="h-4 w-4 shrink-0 cursor-pointer rounded border-gray-300"
        />
        <button
          onClick={onOpen}
          title="Open details"
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue/50 rounded"
        >
          <ScoreRing s={card} size={36} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{name}</span>
              {!card.viewed && <span className="h-2 w-2 shrink-0 rounded-full bg-primary-blue" title="Not opened yet" />}
            </span>
            <span className="block truncate text-xs text-[#60768D] dark:text-gray-400">
              {card.applicant.current_title || [card.applicant.city, card.applicant.country].filter(Boolean).join(", ") || card.applicant.email}
            </span>
          </span>
          <ChevronRight
            className="ml-auto h-4 w-4 shrink-0 text-gray-400 transition-transform group-hover/open:translate-x-0.5 group-hover/open:text-primary-blue"
            aria-hidden
          />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <TierBadge tier={card.relevance_tier} insufficient={card.insufficient_data} />
        <SkillsSummary s={card} compact />
      </div>
      <CandidateFacts f={{ ...card.applicant, rejection: card.rejection_reason?.label, screening: card.screening_status }} />
      {(card.team_recommendation?.status || card.tags.length > 0) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <RecommendationBadge rec={card.team_recommendation} />
          {card.tags.slice(0, 3).map((t) => (
            <span key={t.id} className="rounded-md bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 text-[11px] text-gray-600 dark:text-gray-300">
              {t.name}
            </span>
          ))}
        </div>
      )}
      {(shortlist || reject) && (
        // One quiet split control; colour only shows on hover, so the board stays calm.
        <div className="mt-2.5 flex divide-x divide-gray-200 overflow-hidden rounded-md border border-gray-200 dark:divide-gray-700 dark:border-gray-700">
          {shortlist && (
            <button
              onClick={() => onMove(shortlist)}
              className="flex-1 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-emerald-50 hover:text-emerald-700 dark:text-gray-200 dark:hover:bg-emerald-900/30 dark:hover:text-emerald-300"
            >
              Shortlist
            </button>
          )}
          {reject && (
            <button
              onClick={() => onMove(reject)}
              className="flex-1 py-1.5 text-xs font-medium text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-gray-400 dark:hover:bg-red-900/30 dark:hover:text-red-300"
            >
              Reject
            </button>
          )}
        </div>
      )}
      <div className="mt-2 flex items-center justify-between text-[11px] text-gray-400">
        <span>
          {shortDate(card.applied_at)}
          {card.assigned_member ? ` · ${card.assigned_member.name}` : ""}
        </span>
        {targets.length > 0 && (
          <select
            aria-label={`Move ${name} to`}
            value=""
            onChange={(e) => {
              const s = stages.find((x) => x.id === Number(e.target.value));
              if (s) onMove(s);
            }}
            className="max-w-[110px] rounded border border-transparent bg-transparent text-[11px] text-gray-500 hover:border-gray-200 focus:border-gray-300 dark:hover:border-gray-600"
          >
            <option value="">Move to…</option>
            {targets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </article>
  );
}

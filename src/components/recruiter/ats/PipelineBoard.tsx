"use client";

import { useState } from "react";
import type { AtsCard, AtsStage } from "@/types/ats";
import { ChevronRight } from "lucide-react";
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

/**
 * Kanban board: one column per stage. Cards drag between columns (mouse), and
 * every card also has a "Move to" menu so keyboard and touch users can move it.
 */
export default function PipelineBoard({
  stages, columns, loading, selected, onToggle, onOpen, onDrop, canMoveTo, onLoadMore,
}: Props) {
  const [dragging, setDragging] = useState<AtsCard | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const open = stages.filter((s) => !isClosedStatus(s.maps_to_status));
  const closed = stages.filter((s) => isClosedStatus(s.maps_to_status));

  const column = (stage: AtsStage, compact: boolean) => {
    const cards = columns[stage.id] || [];
    const count = stage.count ?? cards.length;
    const allowed = dragging ? canMoveTo(dragging, stage) && dragging.stage_id !== stage.id : false;
    return (
      <section
        key={stage.id}
        aria-label={`${stage.name}, ${count} candidates`}
        onDragOver={(e) => {
          if (!dragging) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = allowed ? "move" : "none";
          setOver(stage.id);
        }}
        onDragLeave={() => setOver((o) => (o === stage.id ? null : o))}
        onDrop={(e) => {
          e.preventDefault();
          setOver(null);
          if (dragging) onDrop(dragging, stage);
          setDragging(null);
        }}
        className={`flex flex-col rounded-2xl ${stageColor(stage.color).column} ${
          compact ? "w-[240px]" : "w-[272px]"
        } shrink-0 transition-colors ${
          over === stage.id ? (allowed ? "ring-2 ring-primary-blue/50" : "ring-2 ring-red-300") : ""
        }`}
      >
        <header className="flex items-center gap-2 px-3.5 pb-2 pt-3">
          <span className={`h-2 w-2 shrink-0 rounded-full ${stageColor(stage.color).dot}`} aria-hidden />
          <h3 className="truncate text-sm font-semibold text-gray-800 dark:text-gray-100">{stage.name}</h3>
          <span className="text-xs font-medium tabular-nums text-gray-500 dark:text-gray-400">{count}</span>
        </header>
        <div className="flex max-h-[calc(100vh-330px)] min-h-[120px] flex-col gap-2 overflow-y-auto px-2 pb-2">
          {cards.map((card) => (
            <Card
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
            <p className="px-2 py-6 text-center text-xs text-gray-400">No candidates</p>
          )}
          {cards.length < count && (
            <button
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
    <div className={`flex gap-3 overflow-x-auto pb-3 ${loading ? "opacity-70" : ""}`}>
      {open.map((s) => column(s, false))}
      {closed.length > 0 && <div className="w-px shrink-0 self-stretch bg-gray-200 dark:bg-gray-700" aria-hidden />}
      {closed.map((s) => column(s, true))}
    </div>
  );
}

function Card({
  card, stages, selected, onToggle, onOpen, onMove, canMoveTo, onDragStart, onDragEnd,
}: {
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

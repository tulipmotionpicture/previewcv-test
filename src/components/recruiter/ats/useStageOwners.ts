import { useEffect, useState } from "react";
import type { AtsPerson, AtsStage, StageOwner } from "@/types/ats";
import type { TeamPerson } from "@/types/team";
import { atsApi } from "@/lib/atsApi";
import { teamApi } from "@/lib/teamApi";
import { useRecruiterAuth } from "@/context/RecruiterAuthContext";

/** The owner setting of the stage someone is being moved to, and the people who could own them.
 * Null while loading, without team accounts, or where a stage takes no owner. */
export function useStageOwner(jobId: number | null | undefined, stage: AtsStage | undefined) {
  const { teamsEnabled, can } = useRecruiterAuth();
  const [stages, setStages] = useState<StageOwner[]>([]);
  const [people, setPeople] = useState<TeamPerson[]>([]);
  const canPick = can("applicants.screen");
  const wanted = teamsEnabled && !!jobId && !!stage;

  useEffect(() => {
    if (!wanted || !jobId) return;
    let live = true;
    atsApi.stageOwners(jobId).then((r) => live && setStages(r.stages)).catch(() => live && setStages([]));
    if (canPick) teamApi.directory().then((d) => live && setPeople(d.filter((p) => p.member_id))).catch(() => {});
    return () => {
      live = false;
    };
  }, [wanted, jobId, canPick]);

  const setting = stages.find((s) => s.stage_id === stage?.id);
  return { setting: setting?.can_set ? setting : null, people, canPick };
}

/** Who the stage's own setting would make the owner (null: they keep the one they have). */
export function ownerFromStage(setting: StageOwner | null, current: AtsPerson | null): { id: number; name: string } | null {
  if (!setting || setting.mode === "keep" || !setting.next) return null;
  const stays = current && setting.people.find((p) => p.member_id === current.id && p.ready);
  if (stays) return null;
  return { id: setting.next.member_id, name: setting.next.name };
}

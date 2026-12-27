import type { PreparationStage, WeddingAchievementId, WeddingAchievementUnlock } from "./types";
import type { UserData } from "./user-storage";

export interface WeddingAchievement {
  id: WeddingAchievementId;
  title: string;
  description: string;
  checkpoint: string;
  reason: string;
}

export const WEDDING_ACHIEVEMENTS: WeddingAchievement[] = [
  {
    id: "first-step-completed",
    title: "First Step Completed",
    description: "Langkah pertama menuju hari istimewa telah berhasil diselesaikan.",
    checkpoint: "RT/RW",
    reason: "Semua tugas pada checkpoint RT/RW telah diselesaikan.",
  },
  {
    id: "administrative-journey",
    title: "Administrative Journey",
    description: "Perjalanan administrasi pernikahan berhasil diselesaikan.",
    checkpoint: "RT/RW · Kelurahan · Puskesmas · KUA",
    reason: "Semua tugas pada checkpoint RT/RW, Kelurahan, Puskesmas, dan KUA telah diselesaikan.",
  },
  {
    id: "ready-for-the-big-day",
    title: "Ready for the Big Day",
    description: "Persiapan menuju momen istimewa semakin lengkap.",
    checkpoint: "Akad · Resepsi",
    reason: "Semua tugas persiapan di checkpoint Akad dan Resepsi telah diselesaikan. Ini mencerminkan checklist aplikasi, bukan persetujuan resmi KUA.",
  },
  {
    id: "the-perfect-journey",
    title: "The Perfect Journey",
    description: "Seluruh perjalanan persiapan dalam Wedding Journey telah diselesaikan.",
    checkpoint: "Seluruh checkpoint",
    reason: "Semua tugas persiapan di setiap checkpoint Wedding Treasure Map telah diselesaikan.",
  },
];

function stageMatches(stage: PreparationStage, checkpoint: string): boolean {
  const name = stage.name.toLowerCase().replace(/\s+/g, "");
  if (checkpoint === "rt/rw") return /rt\/rw|rt-rw/.test(name);
  return name.includes(checkpoint);
}

export function stagesForAchievement(
  achievementId: WeddingAchievementId,
  stages: PreparationStage[]
): PreparationStage[] {
  switch (achievementId) {
    case "first-step-completed":
      return stages.filter((stage) => stageMatches(stage, "rt/rw"));
    case "administrative-journey":
      return stages.filter((stage) =>
        ["rt/rw", "kelurahan", "puskesmas", "kua"].some((checkpoint) => stageMatches(stage, checkpoint))
      );
    case "ready-for-the-big-day":
      return stages.filter((stage) => stageMatches(stage, "akad") || stageMatches(stage, "resepsi"));
    case "the-perfect-journey":
      return stages;
  }
}

function isCheckpointComplete(stages: PreparationStage[], checkpoint: string): boolean {
  const matching = stages.filter((stage) => stageMatches(stage, checkpoint));
  return matching.length > 0 && matching.every(
    (stage) => stage.items.length > 0 && stage.items.every((item) => item.status === "selesai")
  );
}

export function isAchievementCurrentlyComplete(
  achievementId: WeddingAchievementId,
  stages: PreparationStage[]
): boolean {
  switch (achievementId) {
    case "first-step-completed":
      return isCheckpointComplete(stages, "rt/rw");
    case "administrative-journey":
      return ["rt/rw", "kelurahan", "puskesmas", "kua"].every((checkpoint) =>
        isCheckpointComplete(stages, checkpoint)
      );
    case "ready-for-the-big-day":
      return ["akad", "resepsi"].every((checkpoint) => isCheckpointComplete(stages, checkpoint));
    case "the-perfect-journey": {
      const tasks = stages.flatMap((stage) => stage.items);
      return stages.length > 0 && tasks.length > 0 && tasks.every((item) => item.status === "selesai");
    }
  }
}

export function syncAchievementUnlocks(data: UserData, now = new Date()): UserData {
  const workspace = data.workspace;
  if (!workspace) return data;

  const storedUnlocks = data.achievementUnlocks ?? [];
  const uniqueUnlocks = new Map<string, WeddingAchievementUnlock>();
  for (const unlock of storedUnlocks) {
    const key = `${unlock.workspaceId}:${unlock.achievementId}`;
    if (!uniqueUnlocks.has(key)) uniqueUnlocks.set(key, unlock);
  }
  const unlocks = [...uniqueUnlocks.values()];
  const currentWorkspaceUnlocks = new Set(
    unlocks.filter((unlock) => unlock.workspaceId === workspace.id).map((unlock) => unlock.achievementId)
  );
  const newlyUnlocked = WEDDING_ACHIEVEMENTS
    .filter(
      (achievement) =>
        !currentWorkspaceUnlocks.has(achievement.id) &&
        isAchievementCurrentlyComplete(
          achievement.id,
          data.stages.filter((stage) => stage.workspaceId === workspace.id)
        )
    )
    .map(
      (achievement): WeddingAchievementUnlock => ({
        achievementId: achievement.id,
        workspaceId: workspace.id,
        unlockedAt: now.toISOString(),
      })
    );

  if (newlyUnlocked.length === 0) {
    return unlocks.length === storedUnlocks.length ? data : { ...data, achievementUnlocks: unlocks };
  }
  return { ...data, achievementUnlocks: [...unlocks, ...newlyUnlocked] };
}

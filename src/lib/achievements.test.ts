import { describe, expect, it } from "vitest";
import { updatePreparationStatus, createWorkspace } from "./store-actions";
import { emptyUserData, type UserData } from "./user-storage";
import { isAchievementCurrentlyComplete, syncAchievementUnlocks } from "./achievements";
import type { WeddingAchievementId } from "./types";

const USER_ID = "11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const now = new Date("2026-10-12T03:00:00.000Z");
const context = { actorName: "Akun Uji", now };

function project(): UserData {
  return createWorkspace(emptyUserData(), USER_ID, {
    name: "Proyek Uji",
    targetBudget: 0,
    weddingType: "Akad & Resepsi",
  });
}

function completeStage(data: UserData, name: string): UserData {
  const stage = data.stages.find((entry) => entry.name === name);
  if (!stage) throw new Error(`Checkpoint tidak ditemukan: ${name}`);
  return stage.items.reduce(
    (current, item) => updatePreparationStatus(current, stage.id, item.id, "selesai", context),
    data
  );
}

function unlocked(data: UserData): WeddingAchievementId[] {
  return (data.achievementUnlocks ?? []).map((record) => record.achievementId);
}

describe("Wedding Journey achievements", () => {
  it("unlocks milestones from the existing checkpoint tasks", () => {
    let data = project();
    data = completeStage(data, "RT/RW");
    expect(unlocked(data)).toEqual(["first-step-completed"]);

    for (const checkpoint of ["Kelurahan", "Puskesmas", "KUA"]) data = completeStage(data, checkpoint);
    expect(unlocked(data)).toContain("administrative-journey");

    data = completeStage(data, "Akad");
    expect(unlocked(data)).not.toContain("ready-for-the-big-day");
    data = completeStage(data, "Resepsi");
    expect(unlocked(data)).toEqual([
      "first-step-completed",
      "administrative-journey",
      "ready-for-the-big-day",
      "the-perfect-journey",
    ]);
    expect(data.achievementUnlocks?.every((record) => record.unlockedAt === now.toISOString())).toBe(true);
  });

  it("does not unlock a checkpoint milestone while any required task is incomplete", () => {
    const data = project();
    const rtRw = data.stages.find((stage) => stage.name === "RT/RW")!;
    const partial = updatePreparationStatus(data, rtRw.id, rtRw.items[0].id, "selesai", context);
    expect(isAchievementCurrentlyComplete("first-step-completed", partial.stages)).toBe(false);
    expect(unlocked(partial)).toEqual([]);
  });

  it("keeps the original unlock date when a task is reopened and avoids duplicate records", () => {
    const completed = completeStage(project(), "RT/RW");
    const record = completed.achievementUnlocks?.[0];
    const rtRw = completed.stages.find((stage) => stage.name === "RT/RW")!;
    const reopened = updatePreparationStatus(completed, rtRw.id, rtRw.items[0].id, "belum", {
      actorName: "Akun Uji",
      now: new Date("2027-01-01T00:00:00.000Z"),
    });

    expect(reopened.achievementUnlocks).toEqual([record]);
    expect(isAchievementCurrentlyComplete("first-step-completed", reopened.stages)).toBe(false);
    expect(syncAchievementUnlocks(reopened, new Date("2027-02-01T00:00:00.000Z")).achievementUnlocks).toEqual([record]);
    expect(
      syncAchievementUnlocks(
        { ...reopened, achievementUnlocks: [record!, record!] },
        new Date("2027-02-01T00:00:00.000Z")
      ).achievementUnlocks
    ).toEqual([record]);
  });

  it("does not derive achievements from another workspace's checklist", () => {
    const data = project();
    const foreignStages = data.stages.map((stage) => ({
      ...stage,
      workspaceId: "another-workspace",
      items: stage.items.map((item) => ({ ...item, status: "selesai" as const })),
    }));
    const foreignData = { ...data, stages: foreignStages };
    expect(syncAchievementUnlocks(foreignData, now).achievementUnlocks).toEqual([]);
  });
});

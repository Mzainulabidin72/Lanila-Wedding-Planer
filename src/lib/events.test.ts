import { describe, expect, it } from "vitest";
import { emptyEventPlan, eventCompletionStatus, eventMissingFields, normalizeEventPlan } from "./events";

describe("event plan", () => {
  it("starts empty and identifies missing ceremony details", () => {
    const plan = emptyEventPlan();
    expect(eventCompletionStatus("akad", plan)).toBe("Belum Diatur");
    expect(eventMissingFields("akad", plan)).toContain("tanggal");
  });

  it("distinguishes partial, in-progress, and complete event details", () => {
    const plan = emptyEventPlan();
    plan.akad.venue = "Gedung";
    expect(eventCompletionStatus("akad", plan)).toBe("Belum Lengkap");

    plan.akad.date = "2027-06-01";
    plan.akad.startTime = "09:00";
    plan.akad.address = "Jl. Contoh";
    expect(eventCompletionStatus("akad", plan)).toBe("Sedang Dilengkapi");
    plan.akad.officiant = "Penghulu";
    plan.akad.guardian = "Wali";
    plan.akad.firstWitness = "Saksi 1";
    plan.akad.secondWitness = "Saksi 2";
    expect(eventCompletionStatus("akad", plan)).toBe("Lengkap");
  });

  it("counts reception services toward completion without requiring optional contacts", () => {
    const plan = emptyEventPlan();
    plan.resepsi.date = "2027-06-01";
    plan.resepsi.startTime = "12:00";
    plan.resepsi.venue = "Gedung";
    plan.resepsi.address = "Jl. Contoh";
    expect(eventCompletionStatus("resepsi", plan)).toBe("Sedang Dilengkapi");
    for (const service of Object.values(plan.resepsi.services)) service.name = "Vendor";
    expect(eventCompletionStatus("resepsi", plan)).toBe("Lengkap");
  });

  it("normalizes older data without an event plan and keeps schedule entries scoped by event", () => {
    const plan = normalizeEventPlan({
      schedule: [{ id: "run-1", eventKind: "resepsi", activity: "Ramah tamah", startTime: "12:00" }],
    });
    expect(plan.akad.venue).toBe("");
    expect(plan.resepsi.services.catering.name).toBe("");
    expect(plan.schedule).toHaveLength(1);
    expect(plan.schedule[0].eventKind).toBe("resepsi");
  });
});

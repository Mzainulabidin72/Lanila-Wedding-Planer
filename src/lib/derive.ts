import {
  BudgetItem,
  EventPlan,
  Guest,
  PreparationStage,
  SeserahanItem,
  Vendor,
  WeddingTask,
} from "./types";

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(
    value
  );
}

export function formatDate(iso?: string): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function getCountdown(weddingDateIso?: string) {
  const target = weddingDateIso ? new Date(weddingDateIso).getTime() : Number.NaN;
  if (Number.isNaN(target)) {
    // Tanggal belum diatur (atau tidak valid): jangan hasilkan NaN di tampilan.
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: false, isSet: false };
  }
  const now = Date.now();
  if (target < now) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true, isSet: true };
  }
  const diff = Math.max(0, target - now);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, isPast: diff === 0, isSet: true };
}

export function overallPreparationProgress(stages: PreparationStage[]) {
  const allItems = stages.flatMap((s) => s.items);
  const done = allItems.filter((i) => i.status === "selesai").length;
  const total = allItems.length;
  // Penyebut minimal 1 hanya untuk menghindari pembagian nol; "total" tetap jumlah sebenarnya.
  return { done, total, percent: Math.round((done / Math.max(total, 1)) * 100) };
}

export function stageProgress(stage: PreparationStage) {
  const total = stage.items.length || 1;
  const done = stage.items.filter((i) => i.status === "selesai").length;
  return Math.round((done / total) * 100);
}

export function budgetTotals(items: BudgetItem[]) {
  const planned = items.reduce((sum, i) => sum + i.plannedAmount, 0);
  const actual = items.reduce((sum, i) => sum + i.actualAmount, 0);
  const paid = items.reduce((sum, i) => sum + i.paidAmount, 0);
  const remaining = Math.max(0, actual - paid);
  const utilization = actual === 0 ? 0 : Math.round((paid / actual) * 100);
  return { planned, actual, paid, remaining, utilization };
}

export function guestTotals(guests: Guest[]) {
  const total = guests.reduce((sum, g) => sum + g.pax, 0);
  const confirmed = guests.filter((g) => g.rsvp === "hadir").reduce((s, g) => s + g.pax, 0);
  const pending = guests.filter((g) => g.rsvp === "belum").reduce((s, g) => s + g.pax, 0);
  const declined = guests.filter((g) => g.rsvp === "tidak_hadir").reduce((s, g) => s + g.pax, 0);
  return { total, confirmed, pending, declined };
}

export function upcomingTasks(tasks: WeddingTask[], limit = 5) {
  return [...tasks]
    .filter((t) => t.status !== "completed" && t.deadline)
    .sort((a, b) => new Date(a.deadline!).getTime() - new Date(b.deadline!).getTime())
    .slice(0, limit);
}

export interface PreparationCategoryProgress {
  name: string;
  done: number;
  total: number;
  percent: number;
  to: string;
  status: "not_started" | "in_progress" | "complete";
}

export function preparationCategoryProgress(input: {
  stages: PreparationStage[];
  tasks: WeddingTask[];
  budgetItems: BudgetItem[];
  vendors: Vendor[];
  guests: Guest[];
  seserahan: SeserahanItem[];
  eventPlan: EventPlan;
}): PreparationCategoryProgress[] {
  const stageItems = (names: string[]) =>
    input.stages
      .filter((stage) => names.some((name) => stage.name.toLowerCase().includes(name.toLowerCase())))
      .flatMap((stage) => stage.items);

  const progress = (name: string, done: number, total: number, to: string): PreparationCategoryProgress => ({
    name,
    done,
    total,
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
    to,
    status: total === 0 ? "not_started" : done === total ? "complete" : done > 0 ? "in_progress" : "not_started",
  });

  const administration = stageItems(["rt/rw", "kelurahan", "puskesmas", "kua"]);
  const akadStage = stageItems(["akad"]);
  const receptionStage = stageItems(["resepsi"]);

  const activeVendors = input.vendors.filter((vendor) => !vendor.archivedAt);
  const confirmedVendors = activeVendors.filter((vendor) =>
    ["booked", "dp_paid", "fully_paid"].includes(vendor.status)
  );
  const paidBudgets = input.budgetItems.filter(
    (item) => item.actualAmount > 0 && item.paidAmount >= item.actualAmount
  );
  const attendingGuests = input.guests.filter((guest) => guest.rsvp === "hadir");
  const purchasedSeserahan = input.seserahan.filter((item) => item.status === "dibeli");
  const completedTasks = input.tasks.filter((task) => task.status === "completed");

  const akadHasData =
    akadStage.length > 0 ||
    Boolean(input.eventPlan.akad.date || input.eventPlan.akad.startTime || input.eventPlan.akad.venue);
  const resepsiHasData =
    receptionStage.length > 0 ||
    Boolean(input.eventPlan.resepsi.date || input.eventPlan.resepsi.startTime || input.eventPlan.resepsi.venue);
  const akadEventDone = [
    input.eventPlan.akad.date,
    input.eventPlan.akad.startTime,
    input.eventPlan.akad.venue,
  ].filter((value) => value.trim()).length;
  const resepsiEventDone = [
    input.eventPlan.resepsi.date,
    input.eventPlan.resepsi.startTime,
    input.eventPlan.resepsi.venue,
  ].filter((value) => value.trim()).length;

  return [
    progress(
      "Administrasi",
      administration.filter((item) => item.status === "selesai").length,
      administration.length,
      "../peta-persiapan"
    ),
    progress(
      "Persiapan Akad",
      akadHasData ? akadStage.filter((item) => item.status === "selesai").length + akadEventDone : 0,
      akadHasData ? akadStage.length + 3 : 0,
      "../acara"
    ),
    progress(
      "Persiapan Resepsi",
      resepsiHasData
        ? receptionStage.filter((item) => item.status === "selesai").length + resepsiEventDone
        : 0,
      resepsiHasData ? receptionStage.length + 3 : 0,
      "../acara"
    ),
    progress("Vendor", confirmedVendors.length, activeVendors.length, "../vendor"),
    progress("Budget", paidBudgets.length, input.budgetItems.length, "../budget"),
    progress("Daftar Tamu", attendingGuests.length, input.guests.length, "../tamu"),
    progress("Seserahan", purchasedSeserahan.length, input.seserahan.length, "../seserahan"),
    progress("Timeline", completedTasks.length, input.tasks.length, "../timeline"),
  ];
}

export function daysUntil(iso?: string): number | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return null;
  const diff = target - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  Map,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type { PreparationStage, PreparationStatus } from "@/lib/types";
import { useStore, useWorkspace } from "@/lib/store";
import { formatDate, overallPreparationProgress, stageProgress } from "@/lib/derive";
import { Card, CardBody, Modal, Button, ProgressBar } from "@/components/ui";

type CheckpointState = "not_started" | "in_progress" | "complete" | "attention";

const STAGE_POINTS = [
  { x: 90, y: 380 },
  { x: 255, y: 205 },
  { x: 420, y: 365 },
  { x: 585, y: 180 },
  { x: 755, y: 355 },
  { x: 910, y: 125 },
];

const STAGE_DESCRIPTIONS: Record<string, string> = {
  "rt/rw": "Mulai perjalanan dengan mengurus surat pengantar dari lingkungan tempat tinggal.",
  kelurahan: "Lengkapi dokumen administrasi kependudukan di kantor kelurahan.",
  puskesmas: "Pastikan pemeriksaan kesehatan dan imunisasi calon pengantin sudah tercatat.",
  kua: "Daftarkan pernikahan dan selesaikan bimbingan perkawinan.",
  akad: "Persiapkan detail dan kebutuhan untuk momen akad yang istimewa.",
  resepsi: "Rapikan persiapan akhir agar hari perayaan berjalan lancar.",
};

function checkpointState(stage: PreparationStage): CheckpointState {
  if (stage.items.length > 0 && stage.items.every((item) => item.status === "selesai")) return "complete";
  const today = new Date().toISOString().slice(0, 10);
  if (
    stage.items.some(
      (item) =>
        item.status === "tertunda" ||
        (item.status !== "selesai" && item.deadline && item.deadline < today)
    )
  ) {
    return "attention";
  }
  if (stage.items.some((item) => item.status === "diproses" || item.status === "selesai")) return "in_progress";
  return "not_started";
}

function stageDescription(name: string) {
  const key = name.toLowerCase();
  return Object.entries(STAGE_DESCRIPTIONS).find(([stage]) => key.includes(stage))?.[1] ??
    "Selesaikan langkah-langkah persiapan pada checkpoint ini.";
}

function stageIcon(name: string) {
  const key = name.toLowerCase();
  if (key.includes("rt/rw")) return Home;
  if (key.includes("kelurahan")) return Building2;
  if (key.includes("puskesmas")) return HeartPulse;
  if (key.includes("kua")) return Landmark;
  if (key.includes("akad")) return Heart;
  if (key.includes("resepsi")) return Sparkles;
  return MapPin;
}

function pointForStage(index: number, count: number) {
  if (count === 6) return STAGE_POINTS[index];
  if (count === 1) return { x: 500, y: 280 };
  const x = 90 + (820 * index) / Math.max(count - 1, 1);
  const heights = [380, 205, 365, 180, 355, 125];
  return { x, y: heights[index % heights.length] };
}

function routePath(from: { x: number; y: number }, to: { x: number; y: number }) {
  const middle = (from.x + to.x) / 2;
  return `M ${from.x} ${from.y} C ${middle} ${from.y}, ${middle} ${to.y}, ${to.x} ${to.y}`;
}

function stateLabel(state: CheckpointState) {
  if (state === "complete") return "Selesai";
  if (state === "attention") return "Perlu Perhatian";
  if (state === "in_progress") return "Sedang Dipersiapkan";
  return "Belum Dimulai";
}

function NoteEditor({
  stageId,
  itemId,
  initialNotes,
  onSave,
}: {
  stageId: string;
  itemId: string;
  initialNotes?: string;
  onSave: (stageId: string, itemId: string, notes: string) => void;
}) {
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [savedNotes, setSavedNotes] = useState(initialNotes ?? "");
  const hasChanges = notes.trim() !== savedNotes;

  return (
    <div className="mt-3">
      <label className="block text-xs font-medium text-ink-soft" htmlFor={`prep-note-${itemId}`}>
        Catatan
      </label>
      <textarea
        id={`prep-note-${itemId}`}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        rows={2}
        className="mt-1 min-h-16 w-full rounded-md border border-surface-border px-3 py-2 text-sm"
        placeholder="Tambahkan catatan untuk langkah ini…"
      />
      {hasChanges ? (
        <button
          type="button"
          onClick={() => {
            const value = notes.trim();
            onSave(stageId, itemId, value);
            setNotes(value);
            setSavedNotes(value);
          }}
          className="mt-1 text-xs font-semibold text-brand hover:underline"
        >
          Simpan catatan
        </button>
      ) : (
        <p className="mt-1 text-[11px] text-ink-faint">{savedNotes ? "Catatan tersimpan" : "Opsional"}</p>
      )}
    </div>
  );
}

export default function PetaPersiapanPage() {
  const { stages, updatePreparationStatus, updatePreparationNotes } = useStore();
  const workspace = useWorkspace();
  const [openStageId, setOpenStageId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const viewportRef = useRef<HTMLDivElement>(null);
  const orderedStages = useMemo(() => [...stages].sort((a, b) => a.order - b.order), [stages]);
  const openStage = orderedStages.find((stage) => stage.id === openStageId) ?? null;
  const overall = overallPreparationProgress(orderedStages);
  const states = orderedStages.map(checkpointState);
  const completedStages = states.filter((state) => state === "complete").length;
  const inProgressStages = states.filter((state) => state === "in_progress").length;
  const attentionStages = states.filter((state) => state === "attention").length;
  const notStartedStages = states.filter((state) => state === "not_started").length;
  const weddingReached = orderedStages.length > 0 && completedStages === orderedStages.length;
  const points = orderedStages.map((_, index) => pointForStage(index, orderedStages.length));
  const journeyRoute = points.length > 1
    ? points.slice(1).reduce((path, point, index) => {
        const from = points[index];
        const middle = (from.x + point.x) / 2;
        return `${path} C ${middle} ${from.y}, ${middle} ${point.y}, ${point.x} ${point.y}`;
      }, `M ${points[0].x} ${points[0].y}`)
    : "";

  function fitMap() {
    const availableWidth = viewportRef.current?.clientWidth ?? 1000;
    setZoom(Math.min(1, Math.max(0.65, availableWidth / 1000)));
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <section className="relative overflow-hidden rounded-xl border border-[#E8D8C8] bg-gradient-to-br from-[#FBF7EF] via-[#FFFDF9] to-[#F3E9DF] px-5 py-5 sm:px-7 sm:py-6">
        <div className="pointer-events-none absolute -right-12 -top-20 h-56 w-56 rounded-full border border-[#D8C8B3]/60" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-5 -top-12 h-40 w-40 rounded-full border border-[#D8C8B3]/40" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand">
              <Map size={14} aria-hidden="true" /> Perjalanan menuju hari istimewa
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-[30px]">Wedding Journey Map</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-ink-soft">
              Setiap langkah kecil membawa kalian lebih dekat menuju hari istimewa.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="font-semibold text-ink">{workspace.name}</span>
              {workspace.weddingDate ? (
                <span className="inline-flex items-center gap-1.5 text-ink-soft">
                  <CalendarDays size={15} className="text-brand" aria-hidden="true" />
                  {formatDate(workspace.weddingDate)}
                </span>
              ) : null}
            </div>
          </div>
          <div className="flex w-full max-w-sm items-center gap-4 rounded-lg border border-white/80 bg-white/70 p-4 shadow-soft md:w-auto">
            <div className="relative grid h-16 w-16 shrink-0 place-items-center rounded-full border border-[#D7C6A7] bg-[#F8F1E4] text-[#A9874E]">
              <div className="absolute inset-1 rounded-full border border-dashed border-[#C5A46D]/70" aria-hidden="true" />
              <Sparkles size={24} strokeWidth={1.5} aria-hidden="true" />
              <span className="absolute -bottom-1 rounded-full bg-white px-1.5 text-[9px] font-semibold tracking-widest">N · E · S · W</span>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-end justify-between gap-2">
                <p className="text-xs font-medium text-ink-soft">Progres perjalanan</p>
                <p className="text-xl font-semibold text-brand">{overall.percent}%</p>
              </div>
              <ProgressBar className="mt-2" percent={overall.percent} tone="brand" label="Progres persiapan keseluruhan" />
              <p className="mt-2 text-xs text-ink-faint">
                {overall.done} selesai · {Math.max(overall.total - overall.done, 0)} langkah tersisa
              </p>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Ringkasan checkpoint" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Checkpoint selesai", count: completedStages, tone: "text-success", Icon: CheckCircle2 },
          { label: "Sedang disiapkan", count: inProgressStages, tone: "text-brand", Icon: MapPin },
          { label: "Belum dimulai", count: notStartedStages, tone: "text-ink-faint", Icon: Map },
          { label: "Perlu perhatian", count: attentionStages, tone: "text-warning", Icon: AlertCircle },
        ].map(({ label, count, tone, Icon }) => (
          <Card key={label}>
            <CardBody className="flex items-center gap-3 p-3.5 sm:p-4">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-muted ${tone}`}>
                <Icon size={17} aria-hidden="true" />
              </span>
              <div>
                <p className="text-xl font-semibold leading-5 text-ink">{count}</p>
                <p className="mt-1 text-[11px] leading-4 text-ink-faint sm:text-xs">{label}</p>
              </div>
            </CardBody>
          </Card>
        ))}
      </section>

      <Card>
        <CardBody className="p-3 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-ink">Jalur Persiapan</h3>
              <p className="mt-1 text-xs text-ink-faint">Pilih landmark untuk melihat dan memperbarui checklist.</p>
            </div>
            <div className="flex items-center gap-1.5" aria-label="Kontrol peta">
              <Button variant="secondary" size="sm" aria-label="Perkecil peta" title="Perkecil peta" onClick={() => setZoom((value) => Math.max(0.65, Math.round((value - 0.1) * 10) / 10))}>
                <Minus size={15} aria-hidden="true" />
              </Button>
              <span className="min-w-12 text-center text-xs tabular-nums text-ink-soft">{Math.round(zoom * 100)}%</span>
              <Button variant="secondary" size="sm" aria-label="Perbesar peta" title="Perbesar peta" onClick={() => setZoom((value) => Math.min(1.3, Math.round((value + 0.1) * 10) / 10))}>
                <Plus size={15} aria-hidden="true" />
              </Button>
              <Button variant="secondary" size="sm" aria-label="Sesuaikan peta ke layar" title="Sesuaikan peta ke layar" onClick={fitMap}>
                <RotateCcw size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Sesuaikan</span>
              </Button>
            </div>
          </div>

          {orderedStages.length === 0 ? (
            <div className="grid min-h-64 place-items-center rounded-lg border border-dashed border-[#D8C8B3] bg-[#FBF7EF] px-6 text-center">
              <div>
                <Map size={32} className="mx-auto text-[#A9874E]" aria-hidden="true" />
                <p className="mt-3 font-medium text-ink">Perjalananmu siap dimulai</p>
                <p className="mt-1 max-w-sm text-sm text-ink-soft">Checkpoint persiapan akan muncul di sini saat tersedia di proyek pernikahanmu.</p>
              </div>
            </div>
          ) : (
            <div ref={viewportRef} className="scroll-x rounded-lg border border-[#E2D6C6] bg-[#F7F1E6]" aria-label="Peta perjalanan persiapan" tabIndex={0}>
              <div className="relative mx-auto overflow-hidden" style={{ width: `${1000 * zoom}px`, height: `${560 * zoom}px` }}>
                <div
                  className="journey-map absolute left-0 top-0 overflow-hidden rounded-lg"
                  style={{ width: 1000, height: 560, transform: `scale(${zoom})`, transformOrigin: "top left" }}
                >
                  <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                      <pattern id="map-grid" width="70" height="70" patternUnits="userSpaceOnUse">
                        <path d="M70 0H0V70" fill="none" stroke="#C9B89E" strokeOpacity=".12" strokeWidth="1" />
                      </pattern>
                    </defs>
                    <rect width="1000" height="560" fill="url(#map-grid)" />
                    <g fill="none" stroke="#B8AA91" strokeOpacity=".22" strokeWidth="1">
                      <path d="M-25 150C120 92 116 230 265 174S410 114 510 176s200 39 282-21 142-44 236 8" />
                      <path d="M-28 164C116 107 124 244 270 188s142-58 240 3 197 38 281-22 146-42 238 10" />
                      <path d="M-35 445C73 385 124 448 188 501s141 23 203-31 160-85 229-35 126 78 203 25 139-57 212-5" />
                    </g>
                    <path d={journeyRoute} fill="none" stroke="#D7C6A7" strokeWidth="9" strokeLinecap="round" strokeDasharray="2 13" className="journey-route-base" />
                    {points.slice(0, -1).map((point, index) => {
                      const completed = states[index] === "complete";
                      return (
                        <path
                          key={`route-${orderedStages[index].id}`}
                          d={routePath(point, points[index + 1])}
                          fill="none"
                          stroke={completed ? "#AD6652" : "#BDAE96"}
                          strokeWidth={completed ? "4" : "3"}
                          strokeLinecap="round"
                          strokeDasharray={completed ? "0" : "5 10"}
                          className={completed ? "journey-route-complete" : undefined}
                        />
                      );
                    })}
                    <g fill="#BDAE96" fillOpacity=".42">
                      <circle cx="158" cy="112" r="3" /><circle cx="820" cy="225" r="3" />
                      <circle cx="520" cy="492" r="2.5" /><circle cx="950" cy="460" r="3" />
                    </g>
                    <g fill="none" stroke="#91A18A" strokeOpacity=".36" strokeWidth="2" strokeLinecap="round">
                      <path d="M56 96c14-8 22-18 25-32m-16 25c-8-7-11-14-10-21m14 14c8-5 13-11 14-18" />
                      <path d="M927 488c-15-9-24-20-27-36m18 28c9-7 12-15 11-23m-15 16c-9-5-14-12-15-20" />
                    </g>
                  </svg>
                  <div className="absolute inset-0">
                    {orderedStages.map((stage, index) => {
                      const point = points[index];
                      const state = states[index];
                      const Icon = stageIcon(stage.name);
                      const current = state !== "complete" && states.slice(0, index).every((previous) => previous === "complete");
                      return (
                        <button
                          key={stage.id}
                          type="button"
                          onClick={() => setOpenStageId(stage.id)}
                          aria-label={`${stage.name}, ${stateLabel(state)}, ${stage.items.filter((item) => item.status === "selesai").length} dari ${stage.items.length} tugas selesai`}
                          aria-current={current ? "step" : undefined}
                          className={`journey-checkpoint absolute flex w-[150px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-xl p-1.5 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${state === "complete" ? "text-success" : state === "attention" ? "text-warning" : state === "in_progress" ? "text-brand" : "text-[#81776B]"} ${openStageId === stage.id ? "bg-white/85 shadow-soft ring-1 ring-brand/20" : "hover:bg-white/70"}`}
                          style={{ left: `${point.x / 10}%`, top: `${point.y / 5.6}%` }}
                        >
                          <span className={`relative grid h-14 w-14 place-items-center rounded-full border-[3px] bg-white shadow-[0_4px_14px_rgba(70,54,34,0.12)] ${state === "complete" ? "border-[#81A286]" : state === "attention" ? "border-[#D1A65F]" : state === "in_progress" ? "border-[#D98778]" : "border-[#C9BDAA]"} ${current ? "journey-current" : ""}`}>
                            <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-[#F7F1E6] bg-white">
                              {state === "complete" ? <Check size={11} className="text-success" aria-hidden="true" /> : state === "attention" ? <AlertCircle size={11} className="text-warning" aria-hidden="true" /> : <MapPin size={11} className="text-brand" aria-hidden="true" />}
                            </span>
                            <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
                          </span>
                          <span className="mt-1.5 max-w-full rounded-md bg-white/90 px-2 py-1 shadow-sm">
                            <span className="block truncate text-xs font-semibold text-ink">{stage.name}</span>
                            <span className="mt-0.5 block text-[10px] leading-3 text-ink-faint">
                              {stage.items.filter((item) => item.status === "selesai").length}/{stage.items.length} tugas · {stageProgress(stage)}%
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pointer-events-none absolute bottom-4 right-5 flex items-center gap-1.5 rounded-full border border-[#DED1BD] bg-white/70 px-3 py-1.5 text-[10px] font-medium tracking-wide text-[#8D7D64]">
                    <Sparkles size={12} aria-hidden="true" /> OUR WEDDING JOURNEY
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-ink-faint" aria-label="Keterangan status checkpoint">
            {[["bg-success", "Selesai"], ["bg-brand-light", "Sedang dipersiapkan"], ["bg-[#C9BDAA]", "Belum dimulai"], ["bg-warning", "Perlu perhatian"]].map(([color, label]) => (
              <span key={label} className="inline-flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${color}`} />{label}</span>
            ))}
            <span className="ml-auto">Geser peta untuk menjelajah landmark lainnya</span>
          </div>
        </CardBody>
      </Card>

      {weddingReached ? (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-[#D9C69E] bg-gradient-to-r from-[#FBF5E9] via-white to-[#FBF5E9] px-5 py-5 text-center sm:flex-row sm:text-left">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#F4E8CE] text-[#A9874E]"><Heart size={23} aria-hidden="true" /></span>
          <div>
            <h3 className="font-semibold text-ink">Kalian telah tiba di hari istimewa</h3>
            <p className="mt-1 text-sm text-ink-soft">Semua checkpoint persiapan sudah selesai. Selamat merayakan perjalanan cinta kalian!</p>
          </div>
          <Sparkles className="ml-auto hidden text-[#C5A46D] sm:block" size={22} aria-hidden="true" />
        </section>
      ) : null}

      <Modal open={!!openStage} onClose={() => setOpenStageId(null)} title={openStage?.name ?? ""} size="lg">
        {openStage ? (
          <div>
            {(() => {
              const state = checkpointState(openStage);
              const completedCount = openStage.items.filter((item) => item.status === "selesai").length;
              return (
                <>
                  <div className="rounded-lg bg-[#FBF7EF] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="max-w-sm text-sm leading-5 text-ink-soft">{stageDescription(openStage.name)}</p>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${state === "complete" ? "bg-success-bg text-success" : state === "attention" ? "bg-warning-bg text-warning" : state === "in_progress" ? "bg-blush-50 text-brand" : "bg-surface-muted text-ink-soft"}`}>
                        {stateLabel(state)}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                      <ProgressBar percent={stageProgress(openStage)} tone={state === "complete" ? "success" : state === "attention" ? "warning" : "brand"} label={`Progres ${openStage.name}`} />
                      <span className="w-10 text-right text-xs font-semibold text-ink">{stageProgress(openStage)}%</span>
                    </div>
                    <p className="mt-2 text-xs text-ink-faint">{completedCount} dari {openStage.items.length} tugas selesai</p>
                  </div>

                  {openStage.items.length === 0 ? (
                    <p className="mt-5 rounded-md border border-dashed border-surface-border px-4 py-6 text-center text-sm text-ink-faint">
                      Belum ada item persiapan pada checkpoint ini.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-surface-border">
                      {openStage.items.map((item) => (
                        <li key={item.id} className="py-4 first:pt-1">
                          <div className="flex items-start gap-3">
                            <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${item.status === "selesai" ? "bg-success-bg text-success" : "bg-[#F3EAE0] text-[#9A8061]"}`}>
                              {item.status === "selesai" ? <Check size={15} aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className={`text-sm font-medium ${item.status === "selesai" ? "text-ink-soft" : "text-ink"}`}>{item.title}</p>
                              {item.responsible ? <p className="mt-1 text-xs text-ink-faint">Penanggung jawab: {item.responsible}</p> : null}
                              {item.deadline ? (
                                <p className={`mt-1 inline-flex items-center gap-1 text-xs ${item.status !== "selesai" && item.deadline < new Date().toISOString().slice(0, 10) ? "text-danger" : "text-ink-faint"}`}>
                                  <CalendarDays size={12} aria-hidden="true" /> Tenggat {formatDate(item.deadline)}
                                  {item.status !== "selesai" && item.deadline < new Date().toISOString().slice(0, 10) ? " · Terlambat" : ""}
                                </p>
                              ) : null}
                            </div>
                            <label className="sr-only" htmlFor={`prep-status-${item.id}`}>Status {item.title}</label>
                            <select
                              id={`prep-status-${item.id}`}
                              value={item.status}
                              onChange={(event) => updatePreparationStatus(openStage.id, item.id, event.target.value as PreparationStatus)}
                              className="max-w-[155px] rounded-md border border-surface-border bg-white px-2 py-2 text-xs"
                            >
                              <option value="belum">Belum dimulai</option>
                              <option value="diproses">Sedang dipersiapkan</option>
                              <option value="selesai">Selesai</option>
                              <option value="tertunda">Tertunda</option>
                            </select>
                          </div>
                          <div className="ml-10">
                            <NoteEditor
                              key={item.id}
                              stageId={openStage.id}
                              itemId={item.id}
                              initialNotes={item.notes}
                              onSave={updatePreparationNotes}
                            />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-4 flex flex-col-reverse justify-between gap-3 border-t border-surface-border pt-4 sm:flex-row sm:items-center">
                    <Link
                      to={openStage.name.toLowerCase().includes("akad") || openStage.name.toLowerCase().includes("resepsi") ? "../acara" : "../dokumen"}
                      relative="path"
                      onClick={() => setOpenStageId(null)}
                      className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
                    >
                      Buka modul terkait <ChevronRight size={15} aria-hidden="true" />
                    </Link>
                    <Button variant="secondary" size="sm" onClick={() => setOpenStageId(null)}>Tutup</Button>
                  </div>
                </>
              );
            })()}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

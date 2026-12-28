import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock3,
  FileText,
  Flower2,
  Heart,
  HeartPulse,
  Home,
  Landmark,
  MapPin,
  ScrollText,
  Sparkles,
  UsersRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card, CardBody } from "@/components/ui";
import {
  alurLakiLaki,
  alurPerempuan,
} from "@/lib/content/alur-pernikahan";
import type { AlurStep } from "@/lib/content/alur-pernikahan";
import { WEDDING_ACHIEVEMENTS } from "@/lib/achievements";
import { formatDate, stageProgress } from "@/lib/derive";
import { useStore, useWorkspace } from "@/lib/store";
import type { PreparationStage } from "@/lib/types";

type GuideCheckpoint = {
  id: string;
  title: string;
  icon: LucideIcon;
  description: string;
  matches: string[];
  guideTitles: string[];
};

const CHECKPOINTS: GuideCheckpoint[] = [
  {
    id: "rt-rw",
    title: "RT/RW",
    icon: Home,
    description: "Mulai dengan surat pengantar dari lingkungan tempat tinggal.",
    matches: ["rt/rw", "rt-rw"],
    guideTitles: ["rt/rw"],
  },
  {
    id: "kelurahan",
    title: "Kelurahan",
    icon: Building2,
    description: "Siapkan berkas administrasi dan tanyakan alur penerbitan surat setempat.",
    matches: ["kelurahan"],
    guideTitles: ["kelurahan"],
  },
  {
    id: "puskesmas",
    title: "Puskesmas",
    icon: HeartPulse,
    description: "Cari tahu pemeriksaan kesehatan dan pencatatan yang berlaku di wilayah kalian.",
    matches: ["puskesmas"],
    guideTitles: ["puskesmas"],
  },
  {
    id: "kua",
    title: "KUA",
    icon: Landmark,
    description: "Koordinasikan pendaftaran, dokumen kedua calon pengantin, dan jadwal bimbingan.",
    matches: ["kua"],
    guideTitles: ["kua", "kirim dokumen ke pihak perempuan"],
  },
  {
    id: "akad",
    title: "Akad",
    icon: Heart,
    description: "Rencanakan detail prosesi dan koordinasikan kebutuhan hari akad.",
    matches: ["akad"],
    guideTitles: [],
  },
  {
    id: "resepsi",
    title: "Resepsi",
    icon: Sparkles,
    description: "Rapikan koordinasi perayaan, vendor, dan persiapan akhir bersama pasangan.",
    matches: ["resepsi"],
    guideTitles: ["persiapan pernikahan"],
  },
];

type CheckpointStatus = "complete" | "attention" | "in_progress" | "not_started";

function findCheckpointStage(stages: PreparationStage[], checkpoint: GuideCheckpoint) {
  return stages.find((stage) => {
    const name = stage.name.toLowerCase().replace(/\s+/g, "");
    return checkpoint.matches.some((match) => name.includes(match.replace(/\s+/g, "")));
  });
}

function getCheckpointStatus(stage: PreparationStage): CheckpointStatus {
  if (stage.items.length > 0 && stage.items.every((item) => item.status === "selesai")) return "complete";
  const today = new Date().toISOString().slice(0, 10);
  if (stage.items.some((item) =>
    item.status === "tertunda" ||
    (item.status !== "selesai" && item.deadline && item.deadline < today)
  )) return "attention";
  if (stage.items.some((item) => item.status === "diproses" || item.status === "selesai")) return "in_progress";
  return "not_started";
}

function statusCopy(status: CheckpointStatus) {
  switch (status) {
    case "complete": return "Selesai";
    case "attention": return "Perlu perhatian";
    case "in_progress": return "Sedang disiapkan";
    default: return "Belum dimulai";
  }
}

function statusClass(status: CheckpointStatus) {
  switch (status) {
    case "complete": return "bg-[#EAF3EC] text-[#4C8863]";
    case "attention": return "bg-[#FBF2E3] text-[#9A6D2D]";
    case "in_progress": return "bg-[#FBF3F1] text-[#AD6652]";
    default: return "bg-[#F1EDE9] text-[#777068]";
  }
}

function checkpointGuidance(checkpoint: GuideCheckpoint) {
  return [...alurLakiLaki, ...alurPerempuan].filter((step) =>
    checkpoint.guideTitles.includes(step.title.toLowerCase())
  );
}

function uniqueValues(values: string[]) {
  return [...new Set(values)];
}

function documentKind(document: string) {
  if (/\bjika\b|\bapabila\b|\bsesuai\b/i.test(document)) return "Bersyarat";
  if (/dokumen dari pihak|salinan seluruh|pendukung/i.test(document)) return "Pendukung";
  return "Persiapan umum";
}

function DocumentChip({ document }: { document: string }) {
  const kind = documentKind(document);
  const tone = kind === "Bersyarat"
    ? "border-[#E6D6B8] bg-[#FAF5E9] text-[#866B3C]"
    : kind === "Pendukung"
      ? "border-[#D9E1D2] bg-[#F1F4EE] text-[#63745B]"
      : "border-[#E7D7CE] bg-[#FBF3F1] text-[#895748]";

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs leading-5 ${tone}`}>
      <FileText size={13} aria-hidden="true" />
      {document}
      <span className="sr-only"> — {kind}</span>
    </span>
  );
}

function OpenCheckpointLink({ stageId, compact = false }: { stageId: string; compact?: boolean }) {
  return (
    <Link
      to="../peta-persiapan"
      relative="path"
      state={{ openPreparationStageId: stageId }}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#D8C8B3] bg-white px-3 py-2 text-xs font-semibold text-[#8F5948] transition-colors hover:border-[#AD6652] hover:bg-[#FBF3F1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${compact ? "w-full sm:w-auto" : ""}`}
    >
      <MapPin size={14} aria-hidden="true" />
      Open in Peta Persiapan
    </Link>
  );
}

function CheckpointJourney({
  stages,
  openCheckpointId,
  onToggle,
}: {
  stages: PreparationStage[];
  openCheckpointId: string | null;
  onToggle: (id: string) => void;
}) {
  return (
    <section aria-labelledby="guide-journey-heading" className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A9874E]">The route ahead</p>
          <h2 id="guide-journey-heading" className="mt-1 font-serif text-xl font-semibold text-ink sm:text-2xl">
            Enam checkpoint perjalanan
          </h2>
        </div>
        <p className="max-w-md text-xs leading-5 text-ink-faint">
          Pilih checkpoint untuk melihat panduan dokumen dan langkah terkait. Progres tersinkron dengan Peta Persiapan.
        </p>
      </div>

      <ol className="guide-checkpoint-grid relative grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {CHECKPOINTS.map((checkpoint, index) => {
          const Icon = checkpoint.icon;
          const mapStage = findCheckpointStage(stages, checkpoint);
          const guideSteps = checkpointGuidance(checkpoint);
          const documents = uniqueValues(guideSteps.flatMap((step) => step.documents));
          const checklist = uniqueValues(guideSteps.flatMap((step) => step.checklist));
          const durations = uniqueValues(guideSteps.map((step) => step.estimatedProcess));
          const people = uniqueValues(guideSteps.map((step) => step.responsible));
          const isOpen = openCheckpointId === checkpoint.id;
          const status = mapStage ? getCheckpointStatus(mapStage) : null;
          const completedCount = mapStage?.items.filter((item) => item.status === "selesai").length ?? 0;

          return (
            <li
              key={checkpoint.id}
              className="guide-stage-reveal relative min-w-0"
              style={{ animationDelay: `${index * 65}ms` }}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`guide-checkpoint-${checkpoint.id}`}
                onClick={() => onToggle(checkpoint.id)}
                className={`guide-checkpoint-card group relative z-10 flex min-h-[190px] w-full flex-col items-start rounded-xl border p-3.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-[205px] xl:p-3 ${isOpen ? "border-[#C5A46D] bg-[#FFFCF6] shadow-[0_8px_24px_rgba(70,54,34,0.1)]" : "border-[#E6D9C9] bg-[#FBF8F2]/95 hover:border-[#C5A46D] hover:bg-[#FFFCF6]"}`}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#D7C6A7] bg-[#F7F1E6] text-[#9A604D] shadow-[inset_0_0_0_3px_rgba(255,255,255,.55)] transition-transform group-hover:scale-105">
                    <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
                  </span>
                  {status ? (
                    <span className={`max-w-[112px] rounded-full px-2 py-1 text-[9px] font-semibold leading-3 ${statusClass(status)}`}>
                      {statusCopy(status)}
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/80 px-2 py-1 text-[9px] font-medium text-ink-faint">Panduan</span>
                  )}
                </span>
                <span className="mt-3 flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#A9874E]">
                  <span className="grid h-4 w-4 place-items-center rounded-full border border-[#C5A46D] text-[9px]">{index + 1}</span>
                  Checkpoint
                </span>
                <span className="mt-1 font-serif text-base font-semibold leading-5 text-ink">{checkpoint.title}</span>
                <span className="mt-1.5 line-clamp-2 text-[11px] leading-[1.45] text-ink-soft">{checkpoint.description}</span>
                <span className="mt-auto flex w-full flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-[10px] text-ink-faint">
                  <span className="inline-flex items-center gap-1"><FileText size={11} /> {documents.length} dokumen</span>
                  <span aria-hidden="true">·</span>
                  <span>{mapStage ? `${completedCount}/${mapStage.items.length} tugas` : `${checklist.length} langkah panduan`}</span>
                  <ChevronDown className={`ml-auto transition-transform ${isOpen ? "rotate-180" : ""}`} size={14} aria-hidden="true" />
                </span>
              </button>

              {isOpen ? (
                <div
                  id={`guide-checkpoint-${checkpoint.id}`}
                  className="guide-detail-enter relative z-20 mt-2 rounded-xl border border-[#E6D9C9] bg-white p-3.5 shadow-[0_8px_24px_rgba(70,54,34,0.08)] sm:col-span-2 xl:absolute xl:left-0 xl:right-0 xl:top-full xl:col-span-1 xl:min-w-[280px]"
                >
                  {durations.length ? (
                    <p className="flex items-center gap-1.5 text-xs text-ink-soft">
                      <Clock3 size={13} className="text-[#A9874E]" aria-hidden="true" />
                      Estimasi: {durations.join(" · ")}
                    </p>
                  ) : (
                    <p className="flex items-center gap-1.5 text-xs text-ink-faint">
                      <Clock3 size={13} aria-hidden="true" />
                      Estimasi belum dicantumkan
                    </p>
                  )}
                  {people.length ? <p className="mt-2 text-xs text-ink-soft"><UsersRound size={13} className="mr-1 inline text-[#A9874E]" aria-hidden="true" />{people.join(" · ")}</p> : null}
                  {documents.length ? (
                    <div className="mt-3">
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">Dokumen panduan</p>
                      <div className="flex flex-wrap gap-1.5">{documents.map((document) => <DocumentChip key={document} document={document} />)}</div>
                    </div>
                  ) : null}
                  {checklist.length ? (
                    <div className="mt-3">
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-faint">Langkah yang dapat dilakukan</p>
                      <ul className="space-y-1.5">
                        {checklist.map((task) => (
                          <li key={task} className="flex items-start gap-2 text-xs leading-5 text-ink-soft">
                            <Circle size={12} className="mt-1 shrink-0 text-[#B39B76]" aria-hidden="true" />
                            {task}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs leading-5 text-ink-soft">Panduan umum untuk merencanakan checkpoint ini. Atur langkah yang sesuai di Peta Persiapan.</p>
                  )}
                  {mapStage ? (
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EEE8DF] pt-3">
                      <span className={`text-[10px] font-medium ${status ? "text-ink-soft" : "text-ink-faint"}`}>
                        {status ? `${statusCopy(status)} · ${stageProgress(mapStage)}%` : "Progres belum tersedia"}
                      </span>
                      <OpenCheckpointLink stageId={mapStage.id} />
                    </div>
                  ) : (
                    <p className="mt-3 border-t border-[#EEE8DF] pt-3 text-[10px] leading-4 text-ink-faint">
                      Checkpoint ini belum tersedia di Peta Persiapan proyek.
                    </p>
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="text-[10px] leading-4 text-ink-faint">
        Tahapan ini adalah cara menjelajahi panduan, bukan urutan wajib. Ikuti keadaan dan arahan instansi di wilayah kalian.
      </p>
    </section>
  );
}

function GuidePanel({
  title,
  subtitle,
  steps,
  stages,
  variant,
}: {
  title: string;
  subtitle: string;
  steps: AlurStep[];
  stages: PreparationStage[];
  variant: "groom" | "bride";
}) {
  const isGroom = variant === "groom";
  const Icon = isGroom ? ScrollText : Flower2;

  return (
    <Card className="overflow-hidden border-[#E5D8C9]">
      <div className={`border-b border-[#E8DED2] px-5 py-5 sm:px-6 ${isGroom ? "bg-[#F8F1E9]" : "bg-[#F5F3EC]"}`}>
        <div className="flex items-start gap-3">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border ${isGroom ? "border-[#E3C9BB] bg-white/75 text-[#AD6652]" : "border-[#D9DDCE] bg-white/75 text-[#74866D]"}`}>
            <Icon size={21} strokeWidth={1.6} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.19em] text-[#A9874E]">{title}</p>
            <h3 className="mt-1 font-serif text-lg font-semibold text-ink">{subtitle}</h3>
          </div>
        </div>
      </div>

      <div className="space-y-3 p-3 sm:p-4">
        {steps.map((step, index) => {
          const checkpoint = CHECKPOINTS.find((item) =>
            item.guideTitles.includes(step.title.toLowerCase())
          );
          const mapStage = checkpoint ? findCheckpointStage(stages, checkpoint) : undefined;

          return (
            <details key={`${step.title}-${index}`} className="guide-step group rounded-xl border border-[#ECE5DC] bg-white open:border-[#DCCAB4] open:bg-[#FFFEFC]">
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 rounded-xl px-3.5 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:px-4 [&::-webkit-details-marker]:hidden">
                <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#E2D2BB] bg-[#FAF6EF] font-serif text-sm font-semibold text-[#9A604D]">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">{step.title}</span>
                  <span className="mt-0.5 block line-clamp-1 text-xs text-ink-faint">{step.objective}</span>
                </span>
                <ChevronDown size={17} className="guide-chevron shrink-0 text-[#A9874E]" aria-hidden="true" />
              </summary>

              <div className="guide-detail-enter space-y-4 px-3.5 pb-4 sm:px-4 sm:pl-[3.95rem]">
                <p className="text-sm leading-6 text-ink-soft">{step.objective}</p>

                {step.documents.length > 0 ? (
                  <section aria-label={`Dokumen panduan ${step.title}`}>
                    <h4 className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-faint">
                      <FileText size={13} className="text-[#A9874E]" aria-hidden="true" />
                      Dokumen untuk dikonfirmasi
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {step.documents.map((document) => <DocumentChip key={document} document={document} />)}
                    </div>
                    <p className="mt-2 text-[10px] leading-4 text-ink-faint">
                      Kategori membantu membedakan dokumen persiapan, bersyarat, dan pendukung; bukan penetapan syarat resmi.
                    </p>
                  </section>
                ) : null}

                <section aria-label={`Langkah panduan ${step.title}`} className="rounded-lg bg-[#FAF8F5] p-3">
                  <h4 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-faint">Langkah panduan</h4>
                  <ul className="space-y-2">
                    {step.checklist.map((task) => (
                      <li key={task} className="flex items-start gap-2.5 text-sm leading-5 text-ink-soft">
                        <Check size={14} className="mt-0.5 shrink-0 text-[#A9874E]" aria-hidden="true" />
                        {task}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[10px] leading-4 text-ink-faint">Status checklist persiapan dicatat di Peta Persiapan agar tidak ada daftar tugas duplikat.</p>
                </section>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#EEE8DF] px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-faint"><Clock3 size={12} /> Estimasi proses</p>
                    <p className="mt-1 text-xs font-medium text-ink-soft">{step.estimatedProcess}</p>
                  </div>
                  <div className="rounded-lg border border-[#EEE8DF] px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-faint"><UsersRound size={12} /> Penanggung jawab</p>
                    <p className="mt-1 text-xs font-medium text-ink-soft">{step.responsible}</p>
                  </div>
                </div>

                {step.notes ? (
                  <aside className="flex items-start gap-2 rounded-lg border border-[#E8DCC5] bg-[#FBF7EF] px-3 py-2.5 text-xs leading-5 text-[#75634A]">
                    <Sparkles size={14} className="mt-0.5 shrink-0 text-[#A9874E]" aria-hidden="true" />
                    <span>{step.notes}</span>
                  </aside>
                ) : null}

                {mapStage ? <OpenCheckpointLink stageId={mapStage.id} compact /> : null}
              </div>
            </details>
          );
        })}
      </div>
    </Card>
  );
}

export default function AlurPernikahanPage() {
  const workspace = useWorkspace();
  const { stages, achievementUnlocks = [] } = useStore();
  const [openCheckpointId, setOpenCheckpointId] = useState<string | null>(null);
  const orderedStages = useMemo(() => [...stages]
    .filter((stage) => stage.workspaceId === workspace.id)
    .sort((a, b) => a.order - b.order), [stages, workspace.id]);
  const unlockedAchievements = WEDDING_ACHIEVEMENTS.filter((achievement) =>
    achievementUnlocks.some((unlock) =>
      unlock.workspaceId === workspace.id && unlock.achievementId === achievement.id
    )
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 pb-6">
      <section className="guide-hero relative overflow-hidden rounded-2xl border border-[#E6D9C9] px-5 py-6 sm:px-8 sm:py-7">
        <div className="guide-hero-ornament pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full border border-[#D7C6A7]/55" aria-hidden="true" />
        <div className="guide-hero-ornament pointer-events-none absolute -right-1 -top-11 h-44 w-44 rounded-full border border-dashed border-[#D7C6A7]/60" aria-hidden="true" />
        <div className="relative grid items-center gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.21em] text-[#A9874E] sm:text-[11px]">
              <BookOpen size={14} aria-hidden="true" />
              Your Wedding Preparation Guide
            </p>
            <h1 className="mt-2 font-serif text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-4xl">
              Wedding Journey Guide
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-soft sm:text-base">
              Panduan langkah demi langkah untuk mempersiapkan perjalanan menuju hari istimewa kalian.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="font-semibold text-ink">{workspace.name}</span>
              {workspace.weddingDate ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
                  <CalendarDays size={14} className="text-[#AD6652]" aria-hidden="true" />
                  {formatDate(workspace.weddingDate)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-white/80 bg-white/65 px-4 py-3 shadow-[0_5px_18px_rgba(70,54,34,0.06)] md:min-w-[210px] md:justify-center">
            <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-[#D7C6A7] bg-[#FBF7EF] text-[#A9874E]">
              <span className="absolute inset-1 rounded-full border border-dashed border-[#C5A46D]/70" aria-hidden="true" />
              <svg viewBox="0 0 52 42" className="h-9 w-11" fill="none" aria-hidden="true">
                <circle cx="21" cy="24" r="11" stroke="currentColor" strokeWidth="2" />
                <circle cx="31" cy="24" r="11" stroke="#AD6652" strokeWidth="2" />
                <path d="M25 7c1.6-3 4.1-3 5.2-.8 1.2-2.2 3.7-2.2 5.2.8-2.2 2.5-4.8 3.5-5.2 3.5S27.2 9.5 25 7Z" fill="#91A18A" />
              </svg>
              <Sparkles size={11} className="absolute -right-1 top-1 text-[#AD6652]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A9874E]">A shared guide</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">Pahami langkahnya.<br />Catat progres di peta.</p>
            </div>
          </div>
        </div>
        <p className="relative mt-5 max-w-4xl border-t border-[#DFD3C4] pt-4 text-xs leading-5 text-ink-soft sm:text-sm sm:leading-6">
          Setiap pernikahan memiliki perjalanan persiapannya sendiri. Gunakan panduan ini untuk memahami dokumen,
          tahapan, dan tanggung jawab yang perlu dipersiapkan.
        </p>
      </section>

      <CheckpointJourney
        stages={orderedStages}
        openCheckpointId={openCheckpointId}
        onToggle={(id) => setOpenCheckpointId((current) => current === id ? null : id)}
      />

      <section aria-labelledby="preparation-responsibilities-heading" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A9874E]">Two perspectives, one journey</p>
            <h2 id="preparation-responsibilities-heading" className="mt-1 font-serif text-xl font-semibold text-ink sm:text-2xl">
              Your Preparation Responsibilities
            </h2>
          </div>
          <p className="max-w-md text-xs leading-5 text-ink-faint">
            Buka tiap tahap untuk melihat dokumen, tindakan, estimasi, dan catatan yang sudah tersedia.
          </p>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <GuidePanel
            title="Groom's Journey"
            subtitle="Panduan calon pengantin laki-laki"
            steps={alurLakiLaki}
            stages={orderedStages}
            variant="groom"
          />
          <GuidePanel
            title="Bride's Journey"
            subtitle="Panduan calon pengantin perempuan"
            steps={alurPerempuan}
            stages={orderedStages}
            variant="bride"
          />
        </div>
      </section>

      {unlockedAchievements.length ? (
        <section aria-labelledby="guide-achievements-heading" className="rounded-xl border border-[#E5D8C9] bg-[#FBF8F2] px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2">
            <Award size={16} className="text-[#A9874E]" aria-hidden="true" />
            <h2 id="guide-achievements-heading" className="text-sm font-semibold text-ink">Journey stamps earned</h2>
          </div>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {unlockedAchievements.map((achievement) => (
              <div key={achievement.id} className="inline-flex items-center gap-2 rounded-full border border-[#E2D2BB] bg-white px-2.5 py-1.5">
                <span className="achievement-seal achievement-seal-unlocked achievement-seal-small">
                  <span className="achievement-seal-inner"><CheckCircle2 size={15} aria-hidden="true" /></span>
                </span>
                <span>
                  <span className="block text-[11px] font-semibold text-ink">{achievement.title}</span>
                  <span className="block text-[9px] text-ink-faint">{achievement.checkpoint}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <aside className="flex items-start gap-3 rounded-xl border border-[#E6D8C2] bg-[#FBF7EF] px-4 py-4 sm:px-5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#D7C6A7] bg-white/70 text-[#A9874E]">
          <ScrollText size={15} aria-hidden="true" />
        </span>
        <div>
          <p className="text-xs font-semibold text-ink">Catatan informasi</p>
          <p className="mt-1 text-xs leading-5 text-ink-soft sm:text-sm sm:leading-6">
            Panduan ini merupakan informasi umum mengenai tahapan administrasi pernikahan di Indonesia. Persyaratan,
            dokumen, dan prosedur dapat berbeda sesuai wilayah dan kebijakan instansi terkait. Selalu konfirmasikan
            informasi terbaru kepada RT/RW, kelurahan, puskesmas, dan KUA setempat.
          </p>
          <p className="mt-2 text-[10px] leading-4 text-ink-faint">
            Lanila Wedding Planner bukan instansi pemerintah. Checklist pada Peta Persiapan mencatat rencana kalian,
            bukan bukti persetujuan atau pemenuhan persyaratan resmi.
          </p>
        </div>
      </aside>
    </div>
  );
}

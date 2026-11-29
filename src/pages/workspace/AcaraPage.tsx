import { FormEvent, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  Clock3,
  ExternalLink,
  Heart,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Utensils,
} from "lucide-react";
import { Button, Card, CardBody, Modal } from "@/components/ui";
import { useStore, useWorkspace } from "@/lib/store";
import { emptyEventPlan, eventCompletionStatus, eventMissingFields } from "@/lib/events";
import type {
  CeremonyDetails,
  EventPlan,
  ReceptionDetails,
  ReceptionServiceKind,
  WeddingEventKind,
  WeddingScheduleItem,
} from "@/lib/types";

type EventFormKind = WeddingEventKind;
type Toast = { type: "success" | "error"; message: string };

const CONTROL =
  "w-full rounded-lg border border-surface-border bg-white px-3 py-2.5 text-sm text-ink outline-none transition focus:border-blush-500 focus:ring-4 focus:ring-blush-100";

const SERVICE_LABELS: Record<ReceptionServiceKind, string> = {
  catering: "Katering",
  decoration: "Dekorasi",
  mua: "Makeup Artist (MUA)",
  mc: "MC",
  documentation: "Dokumentasi",
};

const SERVICE_CATEGORIES: Record<ReceptionServiceKind, string[]> = {
  catering: ["Catering", "Katering"],
  decoration: ["Dekorasi"],
  mua: ["Makeup Artist", "MUA"],
  mc: ["MC", "Hiburan"],
  documentation: ["Dokumentasi", "Fotografer", "Videografer"],
};

const NEW_SCHEDULE: Omit<WeddingScheduleItem, "id"> = {
  eventKind: "akad",
  activity: "",
  startTime: "",
  endTime: "",
  location: "",
  notes: "",
};

function fieldLabel(label: string, optional = false) {
  return <span className="mb-1.5 block text-sm font-medium text-ink">{label}{optional ? <span className="ml-1 font-normal text-ink-soft">(opsional)</span> : null}</span>;
}

function EventField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  optional = false,
  rows,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  optional?: boolean;
  rows?: number;
}) {
  return (
    <label className="block">
      {fieldLabel(label, optional)}
      {rows ? (
        <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={CONTROL} />
      ) : (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={CONTROL} />
      )}
    </label>
  );
}

function formatEventDate(date: string) {
  if (!date) return "Belum ditentukan";
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? "Belum ditentukan"
    : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(parsed);
}

function statusStyle(status: string) {
  if (status === "Lengkap") return "bg-success-bg text-success";
  if (status === "Sedang Dilengkapi") return "bg-warning-bg text-[#8B641F]";
  return "bg-surface-muted text-ink-soft";
}

export default function AcaraPage() {
  const workspace = useWorkspace();
  const { eventPlan: savedEventPlan, saveEventPlan, vendors } = useStore();
  const eventPlan = savedEventPlan ?? emptyEventPlan();
  const projectDate = workspace.weddingDate?.slice(0, 10) ?? "";
  const summaryPlan: EventPlan = {
    ...eventPlan,
    akad: {
      ...eventPlan.akad,
      date: eventPlan.akad.date || projectDate,
      venue: eventPlan.akad.venue || workspace.venue || "",
    },
    resepsi: {
      ...eventPlan.resepsi,
      date: eventPlan.resepsi.date || projectDate,
      venue: eventPlan.resepsi.venue || workspace.venue || "",
    },
  };
  const [editingEvent, setEditingEvent] = useState<EventFormKind | null>(null);
  const [eventEditorSection, setEventEditorSection] = useState<"info" | "extras">("info");
  const [scheduleEditor, setScheduleEditor] = useState<WeddingScheduleItem | null>(null);
  const [activeSchedule, setActiveSchedule] = useState<EventFormKind>("akad");
  const [toast, setToast] = useState<Toast | null>(null);

  function persist(next: EventPlan, successMessage: string) {
    if (!saveEventPlan(next)) {
      setToast({ type: "error", message: "Perubahan belum tersimpan. Periksa penyimpanan browser lalu coba lagi." });
      return false;
    }
    setToast({ type: "success", message: successMessage });
    window.setTimeout(() => setToast(null), 3500);
    return true;
  }

  function openEventEditor(kind: EventFormKind, section: "info" | "extras" = "info") {
    setEventEditorSection(section);
    setEditingEvent(kind);
  }

  const visibleSchedule = useMemo(
    () => eventPlan.schedule
      .filter((item) => item.eventKind === activeSchedule)
      .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [eventPlan.schedule, activeSchedule]
  );

  function saveEvent(event: EventFormKind, updated: CeremonyDetails | ReceptionDetails) {
    const next = { ...eventPlan, [event]: updated } as EventPlan;
    if (!persist(next, `Detail ${event === "akad" ? "Akad" : "Resepsi"} berhasil disimpan.`)) return false;
    setEditingEvent(null);
    return true;
  }

  function saveSchedule(item: WeddingScheduleItem): string | null {
    if (!item.activity.trim()) {
      return "Nama aktivitas perlu diisi.";
    }
    if (!item.startTime) {
      return "Tentukan waktu mulai aktivitas.";
    }
    if (item.endTime && item.endTime <= item.startTime) {
      return "Waktu selesai harus setelah waktu mulai.";
    }
    const start = timeToMinutes(item.startTime);
    const end = item.endTime ? timeToMinutes(item.endTime) : start + 1;
    const conflict = eventPlan.schedule.some((existing) => {
      if (existing.id === item.id || existing.eventKind !== item.eventKind || !existing.startTime) return false;
      const otherStart = timeToMinutes(existing.startTime);
      const otherEnd = existing.endTime ? timeToMinutes(existing.endTime) : otherStart + 1;
      return start < otherEnd && otherStart < end;
    });
    if (conflict) {
      return "Waktu aktivitas bertabrakan dengan jadwal lain di acara ini.";
    }

    const exists = eventPlan.schedule.some((existing) => existing.id === item.id);
    const schedule = exists
      ? eventPlan.schedule.map((existing) => existing.id === item.id ? item : existing)
      : [...eventPlan.schedule, item];
    if (persist({ ...eventPlan, schedule }, "Rangkaian acara berhasil disimpan.")) {
      setActiveSchedule(item.eventKind);
      setScheduleEditor(null);
      return null;
    }
    return "Aktivitas belum tersimpan. Periksa penyimpanan browser lalu coba lagi.";
  }

  function deleteSchedule(item: WeddingScheduleItem) {
    if (!window.confirm(`Hapus aktivitas “${item.activity}” dari rangkaian acara?`)) return;
    persist({ ...eventPlan, schedule: eventPlan.schedule.filter((row) => row.id !== item.id) }, "Aktivitas dihapus.");
  }

  function moveSchedule(item: WeddingScheduleItem, direction: -1 | 1) {
    const index = visibleSchedule.findIndex((row) => row.id === item.id);
    const neighbor = visibleSchedule[index + direction];
    if (!neighbor) return;
    const replacements = new Map([
      [item.id, { startTime: neighbor.startTime, endTime: neighbor.endTime }],
      [neighbor.id, { startTime: item.startTime, endTime: item.endTime }],
    ]);
    const schedule = eventPlan.schedule.map((row) => {
      const times = replacements.get(row.id);
      return times ? { ...row, ...times } : row;
    });
    persist({ ...eventPlan, schedule }, "Urutan jadwal diperbarui.");
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7 pb-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#A36A5D]">
            <Heart size={14} /> Hari istimewa kalian
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Akad &amp; Resepsi</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-soft">
            Kelola detail acara, jadwal, lokasi, dan seluruh kebutuhan menuju hari istimewa kalian.
          </p>
        </div>
        <Button onClick={() => openEventEditor("akad")} className="w-full shrink-0 sm:w-auto">
          <Plus size={17} /> Tambah Detail Acara
        </Button>
      </header>

      {toast ? (
        <div role={toast.type === "error" ? "alert" : "status"} className={`flex items-center gap-2 rounded-lg px-4 py-3 text-sm ${toast.type === "error" ? "bg-danger-bg text-[#962F27]" : "bg-success-bg text-[#2F6B47]"}`}>
          {toast.type === "success" ? <Check size={17} /> : null}{toast.message}
        </div>
      ) : null}

      <section aria-label="Ringkasan acara" className="grid gap-4 lg:grid-cols-2">
        <EventSummaryCard
          kind="akad"
          plan={summaryPlan}
          onEdit={() => openEventEditor("akad")}
          onSchedule={() => { setActiveSchedule("akad"); document.getElementById("rangkaian-acara")?.scrollIntoView({ behavior: "smooth" }); }}
        />
        <EventSummaryCard
          kind="resepsi"
          plan={summaryPlan}
          onEdit={() => openEventEditor("resepsi")}
          onSchedule={() => { setActiveSchedule("resepsi"); document.getElementById("rangkaian-acara")?.scrollIntoView({ behavior: "smooth" }); }}
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(260px,0.7fr)]">
        <Card>
          <CardBody className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">Ringkasan kebutuhan</h2>
                <p className="mt-1 text-sm text-ink-soft">Informasi penting yang masih perlu dilengkapi.</p>
              </div>
              <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold text-ink-soft">
                {eventMissingFields("akad", summaryPlan).length + eventMissingFields("resepsi", summaryPlan).length} detail
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <MissingInfo kind="akad" plan={summaryPlan} onEdit={() => openEventEditor("akad")} />
              <MissingInfo kind="resepsi" plan={summaryPlan} onEdit={() => openEventEditor("resepsi")} />
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex h-full flex-col justify-between gap-5">
            <div>
              <h2 className="text-base font-semibold text-ink">Terhubung dengan rencana</h2>
              <p className="mt-1 text-sm leading-6 text-ink-soft">Vendor yang dipilih di detail acara menggunakan daftar vendor proyek ini. Catatan biaya tetap dikelola di Budget.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to="../vendor" className="rounded-lg border border-surface-border px-3 py-2 text-sm font-medium text-ink hover:bg-surface-muted">Kelola vendor</Link>
              <Link to="../budget" className="rounded-lg border border-surface-border px-3 py-2 text-sm font-medium text-ink hover:bg-surface-muted">Buka budget</Link>
              <Link to="../timeline" className="rounded-lg border border-surface-border px-3 py-2 text-sm font-medium text-ink hover:bg-surface-muted">Lihat timeline</Link>
            </div>
          </CardBody>
        </Card>
      </section>

      <section>
        <div className="mb-3">
          <h2 className="text-lg font-semibold text-ink">Kebutuhan Resepsi</h2>
          <p className="mt-1 text-sm text-ink-soft">Pilih vendor yang sudah terdaftar atau catat kebutuhan secara manual.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {(Object.keys(SERVICE_LABELS) as ReceptionServiceKind[]).map((kind) => {
            const service = eventPlan.resepsi.services[kind];
            return (
              <Card key={kind}>
                <CardBody className="flex h-full flex-col">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-faint">{SERVICE_LABELS[kind]}</p>
                  <p className="mt-2 flex-1 text-sm font-semibold text-ink">{service.name || "Belum ditentukan"}</p>
                  {kind === "decoration" && service.concept ? <p className="mt-1 text-xs text-ink-soft">{service.concept}</p> : null}
                  <button type="button" onClick={() => openEventEditor("resepsi", "extras")} className="mt-4 inline-flex items-center gap-1 self-start text-xs font-semibold text-blush-600 hover:underline">
                    <Pencil size={13} /> Edit {SERVICE_LABELS[kind]}
                  </button>
                </CardBody>
              </Card>
            );
          })}
        </div>
      </section>

      <section id="rangkaian-acara" className="scroll-mt-6">
        <Card>
          <CardBody className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Clock3 size={18} className="text-blush-500" />
                  <h2 className="text-lg font-semibold text-ink">Rangkaian Acara</h2>
                </div>
                <p className="mt-1 text-sm text-ink-soft">Susun rundown terpisah untuk akad dan resepsi. Aktivitas ditampilkan menurut waktu.</p>
              </div>
              <Button onClick={() => setScheduleEditor({ ...NEW_SCHEDULE, id: createScheduleId(), eventKind: activeSchedule })} className="w-full sm:w-auto">
                <Plus size={16} /> Tambah Aktivitas
              </Button>
            </div>
            <div className="flex gap-2 border-b border-surface-border">
              {(["akad", "resepsi"] as const).map((kind) => (
                <button key={kind} type="button" onClick={() => setActiveSchedule(kind)} className={`border-b-2 px-3 py-2 text-sm font-semibold transition ${activeSchedule === kind ? "border-blush-500 text-blush-600" : "border-transparent text-ink-soft hover:text-ink"}`}>
                  {kind === "akad" ? "Akad" : "Resepsi"} <span className="ml-1 text-xs text-ink-faint">({eventPlan.schedule.filter((item) => item.eventKind === kind).length})</span>
                </button>
              ))}
            </div>
            {visibleSchedule.length === 0 ? (
              <div className="rounded-xl border border-dashed border-surface-border bg-surface/70 px-4 py-8 text-center">
                <CalendarDays size={22} className="mx-auto text-[#B9A79A]" />
                <p className="mt-2 text-sm font-semibold text-ink">Rundown {activeSchedule} belum dibuat</p>
                <p className="mt-1 text-sm text-ink-soft">Tambahkan aktivitas saat jadwalnya sudah siap.</p>
              </div>
            ) : (
              <ol className="divide-y divide-surface-border">
                {visibleSchedule.map((item, index) => (
                  <li key={item.id} className="flex items-start gap-3 py-4 first:pt-1 last:pb-1">
                    <div className="min-w-[72px] pt-0.5 text-sm font-semibold tabular-nums text-[#9A5A4C]">
                      {item.startTime || "—"}{item.endTime ? <span className="block text-xs font-normal text-ink-faint">s/d {item.endTime}</span> : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink">{item.activity}</p>
                      <p className="mt-1 text-xs text-ink-soft">
                        {formatEventDate(summaryPlan[item.eventKind].date)}{item.location ? ` · ${item.location}` : ""}
                      </p>
                      {item.notes ? <p className="mt-2 text-sm leading-5 text-ink-soft">{item.notes}</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" aria-label="Geser aktivitas lebih awal" disabled={index === 0} onClick={() => moveSchedule(item, -1)} className="rounded-md p-2 text-ink-soft hover:bg-surface-muted disabled:opacity-30"><ArrowUp size={16} /></button>
                      <button type="button" aria-label="Geser aktivitas lebih akhir" disabled={index === visibleSchedule.length - 1} onClick={() => moveSchedule(item, 1)} className="rounded-md p-2 text-ink-soft hover:bg-surface-muted disabled:opacity-30"><ArrowDown size={16} /></button>
                      <button type="button" aria-label={`Edit ${item.activity}`} onClick={() => setScheduleEditor(item)} className="rounded-md p-2 text-ink-soft hover:bg-surface-muted"><Pencil size={15} /></button>
                      <button type="button" aria-label={`Hapus ${item.activity}`} onClick={() => deleteSchedule(item)} className="rounded-md p-2 text-ink-soft hover:bg-danger-bg hover:text-danger"><Trash2 size={15} /></button>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </section>

      {editingEvent ? (
        <EventEditor
          key={editingEvent}
          kind={editingEvent}
          initialSection={eventEditorSection}
          initial={eventPlan[editingEvent]}
          vendors={vendors.filter((vendor) => vendor.status !== "cancelled" && !vendor.archivedAt)}
          onClose={() => setEditingEvent(null)}
          onSave={(details) => saveEvent(editingEvent, details)}
        />
      ) : null}
      {scheduleEditor ? (
        <ScheduleEditor
          key={scheduleEditor.id}
          item={scheduleEditor}
          onClose={() => setScheduleEditor(null)}
          onSave={saveSchedule}
        />
      ) : null}
    </div>
  );
}

function EventSummaryCard({
  kind,
  plan,
  onEdit,
  onSchedule,
}: {
  kind: WeddingEventKind;
  plan: EventPlan;
  onEdit: () => void;
  onSchedule: () => void;
}) {
  const event = plan[kind];
  const status = eventCompletionStatus(kind, plan);
  const scheduleCount = plan.schedule.filter((item) => item.eventKind === kind).length;
  return (
    <Card className="overflow-hidden">
      <div className={`h-1 ${kind === "akad" ? "bg-[#AD6652]" : "bg-[#C29672]"}`} />
      <CardBody className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${kind === "akad" ? "bg-[#FBF1ED] text-[#AD6652]" : "bg-[#F5EFE9] text-[#9A7258]"}`}>
              {kind === "akad" ? <Heart size={20} /> : <Utensils size={20} />}
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-faint">Acara {kind === "akad" ? "pertama" : "kedua"}</p>
              <h2 className="mt-0.5 text-lg font-semibold text-ink">{kind === "akad" ? "Akad Nikah" : "Resepsi"}</h2>
            </div>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(status)}`}>{status}</span>
        </div>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <SummaryFact icon={<CalendarDays size={16} />} label="Tanggal & waktu" value={`${formatEventDate(event.date)} · ${event.startTime || "Belum ditentukan"}${event.endTime ? `–${event.endTime}` : ""}`} />
          <SummaryFact icon={<MapPin size={16} />} label="Lokasi" value={event.venue || "Belum ditentukan"} />
        </div>
        {eventMissingFields(kind, plan).length > 0 ? (
          <p className="rounded-lg bg-surface-muted px-3 py-2 text-xs leading-5 text-ink-soft">
            Masih perlu: {eventMissingFields(kind, plan).join(", ")}.
          </p>
        ) : (
          <p className="text-xs text-ink-soft">{scheduleCount} aktivitas dalam rundown.</p>
        )}
        {event.mapUrl && isSafeMapUrl(event.mapUrl) ? (
          <a href={event.mapUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-blush-600 hover:underline">
            Buka peta <ExternalLink size={13} />
          </a>
        ) : null}
        <div className="flex flex-col gap-2 border-t border-surface-border pt-4 sm:flex-row">
          <Button variant="secondary" onClick={onEdit} className="flex-1"><Pencil size={15} /> Edit {kind === "akad" ? "Akad" : "Resepsi"}</Button>
          <Button variant="ghost" onClick={onSchedule} className="flex-1">Lihat rundown</Button>
        </div>
      </CardBody>
    </Card>
  );
}

function SummaryFact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex min-w-0 gap-2.5">
      <span className="mt-0.5 shrink-0 text-[#AD6652]">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs text-ink-faint">{label}</p>
        <p className="mt-0.5 truncate font-medium text-ink" title={value}>{value}</p>
      </div>
    </div>
  );
}

function MissingInfo({ kind, plan, onEdit }: { kind: WeddingEventKind; plan: EventPlan; onEdit: () => void }) {
  const missing = eventMissingFields(kind, plan);
  return (
    <div className="rounded-xl border border-surface-border bg-[#FCFBF9] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{kind === "akad" ? "Akad Nikah" : "Resepsi"}</p>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusStyle(eventCompletionStatus(kind, plan))}`}>
          {eventCompletionStatus(kind, plan)}
        </span>
      </div>
      <p className="mt-1.5 text-xs leading-5 text-ink-soft">
        {missing.length ? `Lengkapi ${missing.join(", ")} saat sudah tersedia.` : "Informasi utama sudah lengkap."}
      </p>
      <button type="button" onClick={onEdit} className="mt-2 text-xs font-semibold text-blush-600 hover:underline">
        Lengkapi detail
      </button>
    </div>
  );
}

function EventEditor({
  kind,
  initialSection,
  initial,
  vendors,
  onClose,
  onSave,
}: {
  kind: EventFormKind;
  initialSection: "info" | "extras";
  initial: CeremonyDetails | ReceptionDetails;
  vendors: ReturnType<typeof useStore>["vendors"];
  onClose: () => void;
  onSave: (details: CeremonyDetails | ReceptionDetails) => boolean;
}) {
  const [details, setDetails] = useState<CeremonyDetails | ReceptionDetails>(() => structuredClone(initial));
  const [section, setSection] = useState<"info" | "extras">(initialSection);
  const [error, setError] = useState("");

  function update(patch: Partial<CeremonyDetails & ReceptionDetails>) {
    setDetails((current) => ({ ...current, ...patch }));
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (details.endTime && details.startTime && details.endTime <= details.startTime) {
      setError("Waktu selesai harus setelah waktu mulai.");
      return;
    }
    if (details.mapUrl && !isSafeMapUrl(details.mapUrl)) {
      setError("Tautan peta harus menggunakan alamat HTTPS yang valid.");
      return;
    }
    if (!onSave(details)) setError("Perubahan belum tersimpan. Periksa penyimpanan browser lalu coba lagi.");
  }

  return (
    <Modal open onClose={onClose} title={`Edit ${kind === "akad" ? "Akad Nikah" : "Resepsi"}`} size="lg">
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex gap-2 border-b border-surface-border">
          <button type="button" onClick={() => setSection("info")} className={`border-b-2 px-3 py-2 text-sm font-semibold ${section === "info" ? "border-blush-500 text-blush-600" : "border-transparent text-ink-soft"}`}>Informasi Acara</button>
          <button type="button" onClick={() => setSection("extras")} className={`border-b-2 px-3 py-2 text-sm font-semibold ${section === "extras" ? "border-blush-500 text-blush-600" : "border-transparent text-ink-soft"}`}>{kind === "akad" ? "Prosesi & keluarga" : "Vendor resepsi"}</button>
        </div>

        {section === "info" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <EventField label={`Tanggal ${kind === "akad" ? "Akad" : "Resepsi"}`} type="date" value={details.date} onChange={(date) => update({ date })} />
            <EventField label={kind === "akad" ? "Waktu Akad" : "Waktu Mulai"} type="time" value={details.startTime} onChange={(startTime) => update({ startTime })} />
            <EventField label="Waktu Selesai" type="time" optional value={details.endTime} onChange={(endTime) => update({ endTime })} />
            <EventField label={kind === "akad" ? "Lokasi Akad" : "Nama Venue"} value={details.venue} onChange={(venue) => update({ venue })} placeholder="Nama tempat acara" />
            <div className="sm:col-span-2"><EventField label="Alamat Lengkap" value={details.address} onChange={(address) => update({ address })} placeholder="Alamat venue" /></div>
            <div className="sm:col-span-2"><EventField label="Catatan Acara" value={details.notes} onChange={(notes) => update({ notes })} optional rows={3} /></div>
            <div className="sm:col-span-2">
              <EventField label="Tautan peta" value={details.mapUrl} onChange={(mapUrl) => update({ mapUrl })} optional placeholder="https://maps.google.com/..." />
              <p className="mt-1 text-xs text-ink-soft">Tautan hanya dibuka sebagai tautan aman HTTPS. Tidak ada layanan peta tambahan.</p>
            </div>
          </div>
        ) : kind === "akad" ? (
          <div className="space-y-4">
            <p className="rounded-lg bg-surface-muted px-3 py-2.5 text-xs leading-5 text-ink-soft">Semua detail di bawah ini opsional dan dapat dilengkapi kapan saja.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <EventField label="Nama Penghulu" optional value={(details as CeremonyDetails).officiant} onChange={(officiant) => update({ officiant })} />
              <EventField label="Nama Wali Nikah" optional value={(details as CeremonyDetails).guardian} onChange={(guardian) => update({ guardian })} />
              <EventField label="Saksi Pertama" optional value={(details as CeremonyDetails).firstWitness} onChange={(firstWitness) => update({ firstWitness })} />
              <EventField label="Saksi Kedua" optional value={(details as CeremonyDetails).secondWitness} onChange={(secondWitness) => update({ secondWitness })} />
              <div className="sm:col-span-2"><EventField label="Catatan Prosesi" optional rows={3} value={(details as CeremonyDetails).ceremonyNotes} onChange={(ceremonyNotes) => update({ ceremonyNotes })} /></div>
            </div>
          </div>
        ) : (
          <ReceptionServices details={details as ReceptionDetails} vendors={vendors} onChange={(services) => update({ services })} />
        )}

        {error ? <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-[#962F27]">{error}</p> : null}
        <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit">Simpan detail</Button>
        </div>
      </form>
    </Modal>
  );
}

function ReceptionServices({
  details,
  vendors,
  onChange,
}: {
  details: ReceptionDetails;
  vendors: ReturnType<typeof useStore>["vendors"];
  onChange: (services: ReceptionDetails["services"]) => void;
}) {
  return (
    <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
      <p className="rounded-lg bg-surface-muted px-3 py-2.5 text-xs leading-5 text-ink-soft">Pilih vendor yang sudah tercatat atau isi nama secara manual. Pemilihan di sini tidak membuat vendor atau catatan biaya baru.</p>
      {(Object.keys(SERVICE_LABELS) as ReceptionServiceKind[]).map((kind) => {
        const service = details.services[kind];
        const matching = vendors.filter((vendor) => SERVICE_CATEGORIES[kind].includes(vendor.category));
        return (
          <fieldset key={kind} className="space-y-3 rounded-xl border border-surface-border p-3">
            <legend className="px-1 text-sm font-semibold text-ink">{SERVICE_LABELS[kind]}</legend>
            <label className="block">
              {fieldLabel("Pilih vendor yang ada", true)}
              <select
                value={service.vendorId}
                onChange={(e) => {
                  const selected = matching.find((vendor) => vendor.id === e.target.value);
                  onChange({
                    ...details.services,
                    [kind]: {
                      ...service,
                      vendorId: selected?.id ?? "",
                      name: selected?.name ?? (service.vendorId ? "" : service.name),
                      contact: selected ? (selected.phone ?? selected.contactPerson ?? "") : service.contact,
                    },
                  });
                }}
                className={CONTROL}
              >
                <option value="">Isi manual / belum dipilih</option>
                {matching.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <EventField
                label={kind === "mc" ? "Nama MC" : kind === "documentation" ? "Fotografer / videografer" : "Nama vendor"}
                optional value={service.name} onChange={(name) => onChange({ ...details.services, [kind]: { ...service, name, vendorId: "" } })}
              />
              <EventField label="Kontak" optional value={service.contact} onChange={(contact) => onChange({ ...details.services, [kind]: { ...service, contact } })} />
              {kind === "decoration" ? <EventField label="Konsep dekorasi" optional value={service.concept} onChange={(concept) => onChange({ ...details.services, [kind]: { ...service, concept } })} /> : null}
              <div className="sm:col-span-2"><EventField label="Catatan" optional value={service.notes} onChange={(notes) => onChange({ ...details.services, [kind]: { ...service, notes } })} /></div>
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function ScheduleEditor({
  item,
  onClose,
  onSave,
}: {
  item: WeddingScheduleItem;
  onClose: () => void;
  onSave: (item: WeddingScheduleItem) => string | null;
}) {
  const [value, setValue] = useState(item);
  const [error, setError] = useState("");
  return (
    <Modal open onClose={onClose} title={item.activity ? "Edit Aktivitas" : "Tambah Aktivitas"} size="md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(onSave(value) ?? "");
        }}
        className="space-y-4"
      >
        <label className="block">
          {fieldLabel("Untuk acara")}
          <select value={value.eventKind} onChange={(e) => setValue({ ...value, eventKind: e.target.value as WeddingEventKind })} className={CONTROL}>
            <option value="akad">Akad</option><option value="resepsi">Resepsi</option>
          </select>
        </label>
        <EventField label="Nama aktivitas" value={value.activity} onChange={(activity) => setValue({ ...value, activity })} placeholder="Contoh: Kedatangan keluarga" />
        <div className="grid grid-cols-2 gap-3">
          <EventField label="Waktu mulai" type="time" value={value.startTime} onChange={(startTime) => setValue({ ...value, startTime })} />
          <EventField label="Waktu selesai" type="time" optional value={value.endTime} onChange={(endTime) => setValue({ ...value, endTime })} />
        </div>
        <EventField label="Lokasi" optional value={value.location} onChange={(location) => setValue({ ...value, location })} />
        <EventField label="Deskripsi / catatan" optional rows={3} value={value.notes} onChange={(notes) => setValue({ ...value, notes })} />
        {error ? <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-[#962F27]">{error}</p> : null}
        <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Batal</Button>
          <Button type="submit">Simpan aktivitas</Button>
        </div>
      </form>
    </Modal>
  );
}

function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function createScheduleId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function isSafeMapUrl(value: string) {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

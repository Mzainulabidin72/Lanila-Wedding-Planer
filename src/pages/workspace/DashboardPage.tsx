import { Link } from "react-router-dom";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Heart,
  Gift,
  ListTodo,
  MapPin,
  Plus,
  ReceiptText,
  Store,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useStore, useWorkspace } from "@/lib/store";
import { getDisplayName, useAuth } from "@/lib/auth-context";
import { Badge, Card, CardBody, ProgressBar } from "@/components/ui";
import { CountdownWidget } from "@/components/wedding/CountdownWidget";
import {
  budgetTotals,
  formatDate,
  formatRupiah,
  getCountdown,
  overallPreparationProgress,
  preparationCategoryProgress,
  guestTotals,
  upcomingTasks,
} from "@/lib/derive";

export default function DashboardPage() {
  const { stages, tasks, budgetItems, vendors, guests, seserahan, eventPlan, activityLog } = useStore();
  const workspace = useWorkspace();
  const { profile, user } = useAuth();
  const overall = overallPreparationProgress(stages);
  const budget = budgetTotals(budgetItems);
  const nextTasks = upcomingTasks(tasks, 5);
  const activeTasks = tasks.filter((task) => task.status !== "completed");
  const overdueTasks = activeTasks.filter((task) => task.deadline && task.deadline < new Date().toISOString().slice(0, 10));
  const activeVendors = vendors.filter((vendor) => !vendor.archivedAt);
  const confirmedVendors = activeVendors.filter((vendor) =>
    ["booked", "dp_paid", "fully_paid"].includes(vendor.status)
  );
  const countdown = getCountdown(workspace.weddingDate);
  const firstName = getDisplayName(profile, user).split(" ")[0];
  const guestSummary = guestTotals(guests);
  const categories = preparationCategoryProgress({ stages, tasks, budgetItems, vendors, guests, seserahan, eventPlan });
  const completedTasks = tasks.filter((task) => task.status === "completed").length;
  const pendingTasks = tasks.filter((task) => task.status !== "completed").length;

  const metrics: { label: string; value: string; detail: string; icon: LucideIcon; to: string; percent?: number }[] = [
    { label: "Total Tugas", value: String(tasks.length), detail: tasks.length ? "tugas persiapan tercatat" : "Belum ada tugas", icon: ClipboardCheck, to: "../timeline" },
    { label: "Tugas Selesai", value: String(completedTasks), detail: `${overall.done} item administrasi selesai`, icon: CheckCircle2, to: "../timeline" },
    { label: "Tugas Tertunda", value: String(pendingTasks), detail: pendingTasks ? "belum selesai" : "Tidak ada tugas tertunda", icon: ListTodo, to: "../timeline" },
    { label: "Tugas Terlambat", value: String(overdueTasks.length), detail: overdueTasks.length ? "perlu tindak lanjut" : "Tidak ada keterlambatan", icon: CalendarDays, to: "../timeline" },
    { label: "Vendor Terkonfirmasi", value: String(confirmedVendors.length), detail: `${activeVendors.length} vendor aktif`, icon: Store, to: "../vendor" },
    { label: "Jumlah Tamu", value: String(guestSummary.total), detail: `${guestSummary.confirmed} tamu dikonfirmasi hadir`, icon: Users, to: "../tamu" },
  ];

  const quickActions: { label: string; icon: LucideIcon; to: string }[] = [
    { label: "Tambah Tugas", icon: Plus, to: "../timeline?action=add" },
    { label: "Tambah Vendor", icon: Store, to: "../vendor?action=add" },
    { label: "Tambah Tamu", icon: Users, to: "../tamu?action=add" },
    { label: "Catat Pengeluaran", icon: ReceiptText, to: "../budget?action=add" },
    { label: "Catat Hadiah", icon: Gift, to: "../hadiah?action=add" },
    { label: "Edit Detail Acara", icon: CalendarDays, to: "../acara" },
  ];

  function taskTone(deadline?: string, status?: string): "success" | "danger" | "warning" | "neutral" {
    if (status === "completed") return "success";
    if (deadline && deadline < new Date().toISOString().slice(0, 10)) return "danger";
    if (deadline === new Date().toISOString().slice(0, 10)) return "warning";
    return "neutral";
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <section className="relative overflow-hidden rounded-lg border border-blush-200 bg-gradient-to-br from-[#F9F1EC] via-[#FFFDFC] to-[#F1E7DF] p-5 sm:p-6">
        <div className="absolute -right-16 -top-20 h-48 w-48 rounded-full border border-blush-200/70" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Personal Wedding Command Center</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">Selamat datang, {firstName}</h2>
            <p className="mt-2 text-sm leading-6 text-ink-soft">
              Persiapan <span className="font-medium text-ink">{workspace.name}</span>. Atur setiap langkah hari istimewa kalian dari satu tempat.
            </p>
            {workspace.weddingDate ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
                <CalendarDays size={16} className="text-brand" />
                {countdown.isPast ? "Acara berlangsung pada " : countdown.isSet ? `${countdown.days} hari menuju ` : ""}
                {formatDate(workspace.weddingDate)}
              </p>
            ) : (
              <Link to="../settings" relative="path" className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-brand hover:underline">
                <CalendarDays size={16} /> Atur tanggal pernikahan
              </Link>
            )}
          </div>
          <CountdownWidget weddingDate={workspace.weddingDate} />
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Link key={metric.label} to={metric.to} relative="path" className="group">
              <Card className="h-full">
                <CardBody className="p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-ink-faint">{metric.label}</p>
                    <span className="rounded-md bg-blush-50 p-2 text-brand"><Icon size={16} /></span>
                  </div>
                  <p className="mt-3 text-xl font-semibold text-ink">{metric.value}</p>
                  <p className="mt-1 truncate text-xs text-ink-faint">{metric.detail}</p>
                  {typeof metric.percent === "number" ? <ProgressBar className="mt-3" percent={Math.min(metric.percent, 100)} size="sm" tone="brand" label={metric.label} /> : null}
                </CardBody>
              </Card>
            </Link>
          );
        })}
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.75fr)]">
        <Card>
          <CardBody className="space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">Progres Persiapan Keseluruhan</h3>
              <span className="text-2xl font-semibold text-brand">{overall.percent}%</span>
            </div>
            <ProgressBar percent={overall.percent} tone="brand" label="Progres persiapan keseluruhan" />
            <p className="text-sm text-ink-soft">
              {overall.done} dari {overall.total} item persiapan selesai.
            </p>

            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              {categories.map((category) => (
                <Link key={category.name} to={category.to} relative="path" className="group rounded-md border border-surface-border p-3 transition-colors hover:border-blush-200 hover:bg-blush-50/40">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-ink">{category.name}</p>
                      <p className="mt-0.5 text-xs text-ink-faint">
                        {category.total > 0 ? `${category.done} dari ${category.total} selesai` : "Belum ada data"}
                      </p>
                    </div>
                    <Badge tone={category.status === "complete" ? "success" : category.status === "in_progress" ? "warning" : "neutral"}>
                      {category.status === "complete" ? "Selesai" : category.status === "in_progress" ? "Dalam Proses" : "Belum Mulai"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <ProgressBar percent={category.percent} size="sm" tone={category.status === "complete" ? "success" : category.status === "in_progress" ? "warning" : "blush"} label={category.name} />
                    <span className="w-9 text-right text-xs font-semibold text-ink-soft">{category.percent}%</span>
                  </div>
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">Ringkasan Budget</h3>
              <Wallet size={18} className="text-brand" />
            </div>
            {budgetItems.length || workspace.targetBudget ? (
              <>
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between"><span className="text-ink-faint">Estimasi</span><span className="font-medium">{formatRupiah(budget.planned)}</span></div>
                  <div className="flex justify-between"><span className="text-ink-faint">Pengeluaran aktual</span><span className="font-medium">{formatRupiah(budget.actual)}</span></div>
                  <div className="flex justify-between"><span className="text-ink-faint">Sudah dibayar</span><span className="font-medium text-success">{formatRupiah(budget.paid)}</span></div>
                  <div className="flex justify-between border-t border-surface-border pt-2.5"><span className="text-ink-soft">Sisa tagihan</span><span className="font-semibold">{formatRupiah(budget.remaining)}</span></div>
                </div>
                <ProgressBar percent={budget.actual ? (budget.paid / budget.actual) * 100 : 0} size="sm" tone="success" label="Pembayaran budget" />
              </>
            ) : (
              <div className="rounded-md border border-dashed border-surface-border px-4 py-5 text-center">
                <p className="text-sm font-medium text-ink">Belum ada anggaran</p>
                <p className="mt-1 text-xs text-ink-faint">Susun perkiraan biaya dan pembayaran pernikahan.</p>
              </div>
            )}
            <Link to="../budget" relative="path" className="inline-flex text-sm font-medium text-brand hover:underline">Lihat Detail Budget →</Link>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(280px,0.75fr)]">
        <Card>
          <CardBody className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-ink">Tugas Mendatang</h3>
              <ListTodo size={18} className="text-brand" />
            </div>
            {nextTasks.length === 0 ? (
              <div className="rounded-md border border-dashed border-surface-border px-4 py-6 text-center">
                <p className="text-sm font-medium text-ink">Belum ada tugas persiapan</p>
                <p className="mt-1 text-xs text-ink-faint">Tambah tugas agar tenggat tidak terlewat.</p>
                <Link to="../timeline?action=add" relative="path" className="mt-3 inline-flex text-sm font-medium text-brand">Tambah Tugas</Link>
              </div>
            ) : (
              <ul className="divide-y divide-surface-border">
                {nextTasks.map((task) => (
                  <li key={task.id} className="flex items-start justify-between gap-3 py-3 first:pt-1">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{task.title}</p>
                      <p className="mt-1 text-xs text-ink-faint">{task.category} · {formatDate(task.deadline)}</p>
                    </div>
                    <Badge tone={taskTone(task.deadline, task.status)}>
                      {task.deadline && task.deadline < new Date().toISOString().slice(0, 10) ? "Terlambat" : task.priority === "critical" || task.priority === "high" ? "Prioritas" : "Terjadwal"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <Link to="../timeline" relative="path" className="inline-flex text-sm font-medium text-brand hover:underline">Lihat Semua Timeline →</Link>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-3">
            <h3 className="text-base font-semibold text-ink">Aksi Cepat</h3>
            <div className="grid grid-cols-2 gap-2">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <Link key={action.label} to={action.to} relative="path" className="flex min-h-16 items-center gap-2.5 rounded-md border border-surface-border px-3 text-xs font-medium text-ink-soft transition-colors hover:border-blush-200 hover:bg-blush-50 hover:text-brand">
                    <Icon size={16} className="shrink-0 text-brand" /><span>{action.label}</span>
                  </Link>
                );
              })}
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {[{ kind: "akad", title: "Akad Nikah", details: eventPlan.akad }, { kind: "resepsi", title: "Resepsi", details: eventPlan.resepsi }].map((event) => {
          const complete = Boolean(event.details.date && event.details.startTime && event.details.venue);
          return (
            <Card key={event.kind}>
              <CardBody>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2"><span className="rounded-md bg-blush-50 p-2 text-brand"><Heart size={17} /></span><h3 className="text-base font-semibold text-ink">{event.title}</h3></div>
                  <Badge tone={complete ? "success" : "neutral"}>{complete ? "Lengkap" : "Belum Lengkap"}</Badge>
                </div>
                {event.details.date || event.details.venue ? (
                  <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <p className="flex items-center gap-2 text-ink-soft"><CalendarDays size={15} className="text-ink-faint" />{event.details.date ? formatDate(event.details.date) : "Tanggal belum diatur"}</p>
                    <p className="flex items-center gap-2 text-ink-soft"><MapPin size={15} className="text-ink-faint" />{event.details.venue || "Lokasi belum diatur"}</p>
                    <p className="text-ink-soft">{event.details.startTime ? `Jam ${event.details.startTime}${event.details.endTime ? ` - ${event.details.endTime}` : ""}` : "Waktu belum diatur"}</p>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-ink-faint">Informasi acara belum ditambahkan.</p>
                )}
                <Link to="../acara" relative="path" className="mt-4 inline-flex text-sm font-medium text-brand hover:underline">{complete ? "Lihat atau Edit Acara" : "Lengkapi Detail Acara"} →</Link>
              </CardBody>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardBody>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-ink">Aktivitas Terbaru</h3>
            <CheckCircle2 size={18} className="text-brand" />
          </div>
          {activityLog.length === 0 ? (
            <div className="mt-3 rounded-md border border-dashed border-surface-border px-4 py-5 text-center">
              <p className="text-sm text-ink-soft">Belum ada aktivitas tercatat.</p>
              <p className="mt-1 text-xs text-ink-faint">Aktivitas akan muncul setelah Anda mengubah data persiapan.</p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-surface-border">
              {activityLog.slice(0, 6).map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 py-3 first:pt-1">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blush-400" />
                  <div>
                    <p className="text-sm text-ink"><span className="font-medium">{entry.actorName}</span> {entry.action} <span className="font-medium">{entry.objectLabel}</span></p>
                    <p className="mt-1 text-xs text-ink-faint">{formatDate(entry.createdAt.slice(0, 10))}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

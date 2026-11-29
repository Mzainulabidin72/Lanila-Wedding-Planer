import type {
  CeremonyDetails,
  EventLocation,
  EventPlan,
  ReceptionDetails,
  ReceptionService,
  ReceptionServiceKind,
  WeddingEventKind,
  WeddingScheduleItem,
} from "./types";

const EMPTY_LOCATION: EventLocation = {
  date: "",
  startTime: "",
  endTime: "",
  venue: "",
  address: "",
  notes: "",
  mapUrl: "",
};

const SERVICE_KINDS: ReceptionServiceKind[] = ["catering", "decoration", "mua", "mc", "documentation"];

function emptyService(): ReceptionService {
  return { vendorId: "", name: "", contact: "", concept: "", notes: "" };
}

export function emptyEventPlan(): EventPlan {
  return {
    akad: {
      ...EMPTY_LOCATION,
      officiant: "",
      guardian: "",
      firstWitness: "",
      secondWitness: "",
      ceremonyNotes: "",
    },
    resepsi: {
      ...EMPTY_LOCATION,
      services: {
        catering: emptyService(),
        decoration: emptyService(),
        mua: emptyService(),
        mc: emptyService(),
        documentation: emptyService(),
      },
    },
    schedule: [],
  };
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function normalizeLocation(value: unknown): EventLocation {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    date: text(record.date),
    startTime: text(record.startTime),
    endTime: text(record.endTime),
    venue: text(record.venue),
    address: text(record.address),
    notes: text(record.notes),
    mapUrl: text(record.mapUrl),
  };
}

function normalizeService(value: unknown): ReceptionService {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    vendorId: text(record.vendorId),
    name: text(record.name),
    contact: text(record.contact),
    concept: text(record.concept),
    notes: text(record.notes),
  };
}

export function normalizeEventPlan(value: unknown): EventPlan {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const akadRecord = record.akad && typeof record.akad === "object" ? record.akad as Record<string, unknown> : {};
  const resepsiRecord = record.resepsi && typeof record.resepsi === "object" ? record.resepsi as Record<string, unknown> : {};
  const servicesRecord = resepsiRecord.services && typeof resepsiRecord.services === "object"
    ? resepsiRecord.services as Record<string, unknown>
    : {};

  const schedule = Array.isArray(record.schedule)
    ? record.schedule.flatMap((item): WeddingScheduleItem[] => {
        if (!item || typeof item !== "object") return [];
        const row = item as Record<string, unknown>;
        if ((row.eventKind !== "akad" && row.eventKind !== "resepsi") || !text(row.id)) return [];
        return [{
          id: text(row.id),
          eventKind: row.eventKind,
          activity: text(row.activity),
          startTime: text(row.startTime),
          endTime: text(row.endTime),
          location: text(row.location),
          notes: text(row.notes),
        }];
      })
    : [];
  const akad: CeremonyDetails = {
    ...normalizeLocation(akadRecord),
    officiant: text(akadRecord.officiant),
    guardian: text(akadRecord.guardian),
    firstWitness: text(akadRecord.firstWitness),
    secondWitness: text(akadRecord.secondWitness),
    ceremonyNotes: text(akadRecord.ceremonyNotes),
  };
  const services = Object.fromEntries(
    SERVICE_KINDS.map((kind) => [kind, normalizeService(servicesRecord[kind])])
  ) as Record<ReceptionServiceKind, ReceptionService>;
  const resepsi: ReceptionDetails = { ...normalizeLocation(resepsiRecord), services };
  return { akad, resepsi, schedule };
}

export type EventCompletionStatus = "Belum Diatur" | "Belum Lengkap" | "Sedang Dilengkapi" | "Lengkap";

export function eventCompletionStatus(kind: WeddingEventKind, plan: EventPlan): EventCompletionStatus {
  const event = plan[kind];
  const missing = eventMissingFields(kind, plan);
  const primaryMissing = [event.date, event.startTime, event.venue, event.address].some((value) => !value.trim());
  const hasData = Object.values(event).some((value) =>
    typeof value === "string" ? Boolean(value.trim()) : false
  ) || (kind === "resepsi" && Object.values(plan.resepsi.services).some((service) =>
    Object.values(service).some((value) => Boolean(value.trim()))
  ));
  if (!hasData) return "Belum Diatur";
  if (primaryMissing) return "Belum Lengkap";
  return missing.length > 0 ? "Sedang Dilengkapi" : "Lengkap";
}

export function eventMissingFields(kind: WeddingEventKind, plan: EventPlan): string[] {
  const event = plan[kind];
  const missing = [
    !event.date.trim() ? "tanggal" : "",
    !event.startTime.trim() ? "waktu" : "",
    !event.venue.trim() ? "venue" : "",
    !event.address.trim() ? "alamat" : "",
  ];
  if (kind === "akad") {
    missing.push(
      !plan.akad.officiant.trim() ? "penghulu" : "",
      !plan.akad.guardian.trim() ? "wali nikah" : "",
      !plan.akad.firstWitness.trim() ? "saksi pertama" : "",
      !plan.akad.secondWitness.trim() ? "saksi kedua" : ""
    );
  } else {
    const labels: Record<ReceptionServiceKind, string> = {
      catering: "katering",
      decoration: "vendor dekorasi",
      mua: "MUA",
      mc: "MC",
      documentation: "dokumentasi",
    };
    for (const kind of SERVICE_KINDS) {
      if (!plan.resepsi.services[kind].name.trim()) missing.push(labels[kind]);
    }
  }
  return missing.filter(Boolean);
}

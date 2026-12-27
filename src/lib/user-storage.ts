/**
 * Penyimpanan lokal data pernikahan, TERPISAH PER AKUN.
 *
 * Kunci localStorage memuat id akun (lanila-wp:v2:<userId>), jadi akun yang
 * berbeda tidak pernah membaca atau menimpa data satu sama lain. Data juga
 * memuat ownerId dan divalidasi saat dibaca: data milik akun lain ditolak
 * walaupun kuncinya tertukar atau disalin.
 *
 * PENTING: localStorage BUKAN batas keamanan (siapa pun yang memegang browser
 * bisa membukanya lewat DevTools). Batas keamanan sebenarnya adalah RLS di
 * database (lihat supabase/01_wedding_user_isolation.sql).
 */

import type {
  ActivityLogEntry,
  BudgetItem,
  BudgetPayment,
  EventPlan,
  Guest,
  GiftRecord,
  PreparationStage,
  SeserahanItem,
  Vendor,
  WeddingAchievementUnlock,
  WeddingTask,
  WeddingWorkspace,
} from "./types";
import { emptyEventPlan, normalizeEventPlan } from "./events";

export const STORAGE_VERSION = 2;

export interface UserData {
  version: typeof STORAGE_VERSION;
  workspace: WeddingWorkspace | null;
  eventPlan: EventPlan;
  stages: PreparationStage[];
  tasks: WeddingTask[];
  budgetItems: BudgetItem[];
  budgetPayments?: BudgetPayment[];
  vendors: Vendor[];
  guests: Guest[];
  seserahan: SeserahanItem[];
  gifts?: GiftRecord[];
  activityLog: ActivityLogEntry[];
  achievementUnlocks?: WeddingAchievementUnlock[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /** Opsional: window.localStorage punya keduanya. Dipakai untuk mendeteksi data lama. */
  readonly length?: number;
  key?(index: number): string | null;
}

/** localStorage browser, atau null jika tidak tersedia / diblokir (mis. SSR, mode privat ketat). */
export function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Semua key di storage (kosong jika storage tidak mendukung enumerasi). */
export function listStorageKeys(storage: StorageLike | null): string[] {
  if (!storage || typeof storage.length !== "number" || typeof storage.key !== "function") return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k) keys.push(k);
    }
  } catch {
    return [];
  }
  return keys;
}

/**
 * Apakah event "storage" dari tab lain menyangkut data akun ini?
 * key === null berarti localStorage.clear() di tab lain.
 */
export function isOwnStorageEvent(eventKey: string | null, userId: string): boolean {
  return eventKey === null || eventKey === storageKey(userId);
}

const ARRAY_FIELDS = [
  "stages",
  "tasks",
  "budgetItems",
  "budgetPayments",
  "vendors",
  "guests",
  "seserahan",
  "gifts",
  "activityLog",
  "achievementUnlocks",
] as const;

export function storageKey(userId: string): string {
  return `lanila-wp:v${STORAGE_VERSION}:${userId}`;
}

export function emptyUserData(): UserData {
  return {
    version: STORAGE_VERSION,
    workspace: null,
    eventPlan: emptyEventPlan(),
    stages: [],
    tasks: [],
    budgetItems: [],
    budgetPayments: [],
    vendors: [],
    guests: [],
    seserahan: [],
    gifts: [],
    activityLog: [],
    achievementUnlocks: [],
  };
}

/** Parse + validasi. Mengembalikan null jika rusak, versi lama, atau bukan milik userId. */
export function parseUserData(raw: string | null, userId: string): UserData | null {
  if (!raw || !userId) return null;
  try {
    const data = JSON.parse(raw) as Partial<UserData> | null;
    if (!data || typeof data !== "object" || data.version !== STORAGE_VERSION) return null;
    for (const field of ARRAY_FIELDS) {
      if (!Array.isArray(data[field])) {
        if (field === "budgetPayments" || field === "gifts" || field === "achievementUnlocks") {
          (data as Record<string, unknown>)[field] = [];
        }
        else return null;
      }
    }
    const validAchievementIds = new Set([
      "first-step-completed",
      "administrative-journey",
      "ready-for-the-big-day",
      "the-perfect-journey",
    ]);
    const validUnlocks = (data.achievementUnlocks ?? []).filter(
      (unlock): unlock is WeddingAchievementUnlock =>
        Boolean(
          unlock &&
            validAchievementIds.has(unlock.achievementId) &&
            typeof unlock.workspaceId === "string" &&
            typeof unlock.unlockedAt === "string" &&
            !Number.isNaN(Date.parse(unlock.unlockedAt))
        )
    );
    const uniqueUnlocks = new Map<string, WeddingAchievementUnlock>();
    for (const unlock of validUnlocks) {
      const key = `${unlock.workspaceId}:${unlock.achievementId}`;
      if (!uniqueUnlocks.has(key)) uniqueUnlocks.set(key, unlock);
    }
    data.achievementUnlocks = [...uniqueUnlocks.values()];
    if (data.workspace != null) {
      if (typeof data.workspace !== "object" || data.workspace.ownerId !== userId) return null;
    }
    data.eventPlan = normalizeEventPlan(data.eventPlan);
    return data as UserData;
  } catch {
    return null;
  }
}

/** Data milik userId, atau data kosong jika belum ada / tidak valid. Tidak pernah memakai data contoh. */
export function loadUserData(storage: StorageLike | null, userId: string): UserData {
  if (!storage || !userId) return emptyUserData();
  try {
    return parseUserData(storage.getItem(storageKey(userId)), userId) ?? emptyUserData();
  } catch {
    return emptyUserData();
  }
}

/**
 * Menyimpan data akun. Mengembalikan true HANYA jika data benar-benar tersimpan (atau sudah sama),
 * false jika gagal (storage tidak ada/diblokir, kuota penuh, atau pemilik data tidak cocok).
 * Pemanggil yang ingin menyatakan "berhasil disimpan" wajib memeriksa nilai ini.
 */
export function saveUserData(storage: StorageLike | null, userId: string, data: UserData): boolean {
  if (!storage || !userId) return false;
  // Pengaman terakhir: jangan pernah menulis data yang pemiliknya bukan userId ini.
  if (data.workspace && data.workspace.ownerId !== userId) return false;
  try {
    const key = storageKey(userId);
    const serialized = JSON.stringify(data);
    // Jangan menulis jika isinya sama: mencegah "gema" antar-tab dan tulis ulang yang sia-sia.
    if (storage.getItem(key) === serialized) return true;
    storage.setItem(key, serialized);
    // Baca ulang: beberapa storage menolak menulis tanpa melempar error.
    return storage.getItem(key) === serialized;
  } catch {
    return false; // kuota penuh / mode privat / diblokir
  }
}

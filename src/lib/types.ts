// Domain types. These mirror the Postgres schema (see /supabase/01_wedding_user_isolation.sql)
// so the local data layer in lib/store.tsx can be swapped for real Supabase queries
// later without changing any component code.

export interface Profile {
  id: string;
  fullName: string;
  avatarUrl?: string;
}

/**
 * Proyek pernikahan milik SATU akun. Tidak ada anggota/kolaborator: setiap akun
 * hanya dapat mengakses proyeknya sendiri (di database: kolom user_id + RLS).
 */
export interface WeddingWorkspace {
  id: string;
  ownerId: string; // id akun pemilik (= auth.uid() di database)
  name: string; // nama proyek, mis. "Rina & Dimas" (BUKAN nama akun)
  weddingDate?: string; // ISO date-time; boleh kosong jika belum ditentukan
  weddingType: string;
  venue?: string;
  targetBudget: number;
}

export type WeddingEventKind = "akad" | "resepsi";

export interface EventLocation {
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  address: string;
  notes: string;
  mapUrl: string;
}

export interface CeremonyDetails extends EventLocation {
  officiant: string;
  guardian: string;
  firstWitness: string;
  secondWitness: string;
  ceremonyNotes: string;
}

export type ReceptionServiceKind = "catering" | "decoration" | "mua" | "mc" | "documentation";

export interface ReceptionService {
  vendorId: string;
  name: string;
  contact: string;
  concept: string;
  notes: string;
}

export interface ReceptionDetails extends EventLocation {
  services: Record<ReceptionServiceKind, ReceptionService>;
}

export interface WeddingScheduleItem {
  id: string;
  eventKind: WeddingEventKind;
  activity: string;
  startTime: string;
  endTime: string;
  location: string;
  notes: string;
}

export interface EventPlan {
  akad: CeremonyDetails;
  resepsi: ReceptionDetails;
  schedule: WeddingScheduleItem[];
}

export type PreparationStatus = "belum" | "diproses" | "selesai" | "tertunda";

export interface PreparationItem {
  id: string;
  stageId: string;
  title: string;
  status: PreparationStatus;
  deadline?: string;
  responsible?: string;
  notes?: string;
}

export interface PreparationStage {
  id: string;
  workspaceId: string;
  name: string;
  order: number;
  items: PreparationItem[];
}

export type WeddingAchievementId =
  | "first-step-completed"
  | "administrative-journey"
  | "ready-for-the-big-day"
  | "the-perfect-journey";

export interface WeddingAchievementUnlock {
  achievementId: WeddingAchievementId;
  workspaceId: string;
  unlockedAt: string;
}

export type TaskStatus = "todo" | "in_progress" | "completed" | "delayed";
export type TaskPriority = "low" | "medium" | "high" | "critical";

export interface WeddingTask {
  id: string;
  workspaceId: string;
  title: string;
  category: string;
  assignee?: string;
  startDate?: string;
  deadline?: string;
  priority: TaskPriority;
  status: TaskStatus;
  linkedPreparationItemId?: string;
  description?: string;
  notes?: string;
  reminderDate?: string;
}

export type PaymentStatus = "belum_bayar" | "dp" | "lunas";

export interface BudgetItem {
  id: string;
  workspaceId: string;
  category: string;
  name: string;
  plannedAmount: number;
  actualAmount: number;
  paidAmount: number;
  vendorId?: string;
  deadline?: string;
  paymentStatus: PaymentStatus;
  notes?: string;
}

export type BudgetPaymentType = "dp" | "installment" | "final";

export interface BudgetPayment {
  id: string;
  workspaceId: string;
  budgetItemId: string;
  amount: number;
  paidAt: string;
  method?: string;
  type: BudgetPaymentType;
  notes?: string;
}

export type GiftType = "cash" | "transfer" | "physical" | "other";
export type ThankYouStatus = "belum" | "sudah";

export interface GiftRecord {
  id: string;
  workspaceId: string;
  giftType: GiftType;
  donorName?: string;
  description: string;
  amount?: number;
  itemName?: string;
  receivedAt: string;
  thankYouStatus: ThankYouStatus;
  notes?: string;
}

export type VendorStatus =
  | "research"
  | "contacted"
  | "negotiation"
  | "booked"
  | "dp_paid"
  | "fully_paid"
  | "cancelled";

/** Status kontrak: terpisah dari status pemesanan (status) dan dari pembayaran (payments). */
export type ContractStatus = "belum" | "draft" | "ditandatangani";

/** Satu pembayaran yang BENAR-BENAR sudah dilakukan ke vendor. Dicatat sekali, tidak dibuat otomatis. */
export interface VendorPayment {
  id: string;
  amount: number; // rupiah bulat, > 0
  paidAt: string; // YYYY-MM-DD
  note?: string;
}

export interface Vendor {
  id: string;
  workspaceId: string;
  name: string;
  category: string;
  contactPerson?: string;
  phone?: string;
  /** nilai penawaran; menjadi nilai kontrak saat status sudah dipesan (booked/dp_paid/fully_paid) */
  price: number;
  /** DP yang direncanakan (bukan pembayaran; pembayaran ada di payments) */
  dpAmount: number;
  status: VendorStatus;
  paymentDeadline?: string;
  notes?: string;
  // --- ditambahkan kemudian; semuanya opsional agar data lama tetap valid ---
  email?: string;
  address?: string;
  packageDescription?: string;
  contractStatus?: ContractStatus;
  payments?: VendorPayment[];
  /** diisi saat diarsipkan; vendor terarsip tidak ikut ringkasan */
  archivedAt?: string;
}

export type RsvpStatus = "belum" | "hadir" | "tidak_hadir";

export interface Guest {
  id: string;
  workspaceId: string;
  name: string;
  category: string;
  relationship?: string;
  phone?: string;
  pax: number;
  rsvp: RsvpStatus;
  table?: string;
  giftStatus?: "belum" | "sudah";
  address?: string;
  notes?: string;
}

export interface SeserahanItem {
  id: string;
  workspaceId: string;
  name: string;
  category: string;
  /** jumlah barang; item lama tanpa field ini dianggap 1 */
  quantity?: number;
  /** perkiraan biaya TOTAL untuk item ini (bukan harga satuan) */
  plannedBudget: number;
  /** biaya sebenarnya; dihitung sebagai realisasi hanya jika status "dibeli" */
  actualCost: number;
  status: "belum" | "diproses" | "dibeli";
  purchaseDate?: string;
  notes?: string;
}

export interface FinancialTransaction {
  id: string;
  profileId: string;
  workspaceId?: string;
  sourceApp: "wedding_planner" | "buku_kas";
  relatedBudgetItemId?: string;
  amount: number;
  type: "expense" | "income";
  description: string;
  createdAt: string;
}

export interface ActivityLogEntry {
  id: string;
  workspaceId: string;
  actorName: string;
  action: string;
  objectLabel: string;
  createdAt: string;
}

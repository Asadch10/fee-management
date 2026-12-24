import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/* Conventions
 * - money columns end in `Paisa` and are integers
 * - timestamps are UTC epoch milliseconds, dates are YYYY-MM-DD in the school's timezone, months are YYYY-MM
 * - every table holding school data has tenantId and is only reached through TenantDb
 */
const id = () => text("id").primaryKey();
const tenant = () => text("tenant_id").notNull();
const created = () => integer("created_at").notNull().$defaultFn(() => Date.now());
const bool = (name: string, d = false) => integer(name, { mode: "boolean" }).notNull().default(d);
const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();

/* ---------- identity (Better Auth) ---------- */
export const user = sqliteTable("user", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  platformRole: text("platform_role"), // "super" for the Super Admin, otherwise null
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
export const session = sqliteTable("session", {
  id: id(),
  token: text("token").notNull().unique(),
  userId: text("user_id").notNull().references(() => user.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (t) => [index("session_user").on(t.userId)]);
export const account = sqliteTable("account", {
  id: id(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (t) => [index("account_user").on(t.userId)]);
export const verification = sqliteTable("verification", {
  id: id(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});
export const rateLimit = sqliteTable("rate_limit", {
  id: id(),
  key: text("key").notNull(),
  count: integer("count").notNull(),
  lastRequest: integer("last_request").notNull(),
}, (t) => [index("rate_limit_key").on(t.key)]);

/* ---------- school ---------- */
export const tenants = sqliteTable("tenants", {
  id: id(),
  code: text("code").notNull().unique(), // public School ID, SCH-XXXXXX
  name: text("name").notNull(),
  logoKey: text("logo_key"),
  signatureKey: text("signature_key"),
  address: text("address").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  principalName: text("principal_name").notNull(),
  timezone: text("timezone").notNull().default("Asia/Karachi"),
  status: text("status").$type<"active" | "suspended">().notNull().default("active"),
  settings: json<import("@/lib/settings").Settings>("settings").notNull(),
  createdAt: created(),
});
export const roles = sqliteTable("roles", {
  id: id(), tenantId: tenant(),
  key: text("key").notNull(), // owner | accountant | collector | teacher
  name: text("name").notNull(),
  permissions: json<string[]>("permissions").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("roles_key").on(t.tenantId, t.key)]);
export const memberships = sqliteTable("memberships", {
  id: id(), tenantId: tenant(),
  userId: text("user_id").notNull().unique(), // one school per login in v1
  roleId: text("role_id").notNull(),
  staffId: text("staff_id"),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("memberships_tenant").on(t.tenantId)]);
export const counters = sqliteTable("counters", {
  id: id(), tenantId: tenant(),
  key: text("key").notNull(),
  value: integer("value").notNull().default(0),
}, (t) => [uniqueIndex("counters_key").on(t.tenantId, t.key)]);
export const auditLog = sqliteTable("audit_log", {
  id: id(), tenantId: tenant(),
  userId: text("user_id").notNull(),
  userName: text("user_name").notNull(),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  label: text("label").notNull(),
  oldValue: json<unknown>("old_value"),
  newValue: json<unknown>("new_value"),
  reason: text("reason"),
  createdAt: created(),
}, (t) => [index("audit_time").on(t.tenantId, t.createdAt), index("audit_entity").on(t.tenantId, t.entity, t.entityId)]);
export const files = sqliteTable("files", {
  id: id(), tenantId: tenant(),
  key: text("key").notNull().unique(),
  kind: text("kind").$type<"logo" | "signature" | "photo" | "proof" | "receipt" | "pdf" | "qr">().notNull(),
  name: text("name").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull(),
  hash: text("hash").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  createdAt: created(),
}, (t) => [index("files_hash").on(t.tenantId, t.hash)]);

/* ---------- configuration ---------- */
export const academicSessions = sqliteTable("academic_sessions", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  startsOn: text("starts_on").notNull(),
  endsOn: text("ends_on").notNull(),
  status: text("status").$type<"active" | "upcoming" | "closed">().notNull(),
  createdAt: created(),
}, (t) => [
  uniqueIndex("sessions_name").on(t.tenantId, t.name),
  uniqueIndex("sessions_one_active").on(t.tenantId).where(sql`status = 'active'`),
]);
export const classes = sqliteTable("classes", {
  id: id(), tenantId: tenant(),
  code: text("code").notNull(), // CLS-0001
  name: text("name").notNull(),
  sessionId: text("session_id").notNull(),
  teacherStaffId: text("teacher_staff_id"),
  feePackageId: text("fee_package_id"),
  capacity: integer("capacity"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [uniqueIndex("classes_code").on(t.tenantId, t.code), index("classes_session").on(t.tenantId, t.sessionId)]);
export const sections = sqliteTable("sections", {
  id: id(), tenantId: tenant(),
  classId: text("class_id").notNull(),
  name: text("name").notNull(),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [uniqueIndex("sections_name").on(t.tenantId, t.classId, t.name)]);
export const feeComponents = sqliteTable("fee_components", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  glLabel: text("gl_label").notNull(),
  recurring: bool("recurring", true),
  sortOrder: integer("sort_order").notNull().default(0),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("components_tenant").on(t.tenantId)]);
export type FeeItem = { componentId: string; amountPaisa: number };
export const feePackages = sqliteTable("fee_packages", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  items: json<FeeItem[]>("items").notNull(),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("packages_tenant").on(t.tenantId)]);
export type SiblingTier = { childOrder: number; value: number };
export const discountTypes = sqliteTable("discount_types", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  kind: text("kind").$type<"fixed" | "percentage" | "sibling" | "scholarship" | "custom">().notNull(),
  unit: text("unit").$type<"paisa" | "bps">().notNull(), // bps = hundredths of a percent, so no floats
  value: integer("value").notNull().default(0),
  tiers: json<SiblingTier[]>("tiers"),
  componentIds: json<string[]>("component_ids"), // null or empty = every recurring component
  requiresReason: bool("requires_reason", true),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("discounts_tenant").on(t.tenantId)]);
export const expenseCategories = sqliteTable("expense_categories", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("categories_tenant").on(t.tenantId)]);
export const accounts = sqliteTable("cash_accounts", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  kind: text("kind").$type<"cash" | "bank">().notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("accounts_tenant").on(t.tenantId)]);
export const paymentMethods = sqliteTable("payment_methods", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  accountId: text("account_id").notNull(),
  /** Every school has one of each. Rows without a kind are archived methods from before, kept for past records. */
  kind: text("kind", { enum: ["cash", "online"] }),
  requiresReference: bool("requires_reference"),
  requiresProof: bool("requires_proof"),
  /** The next three are no longer used. */
  accountTitle: text("account_title"),
  accountNumber: text("account_number"),
  showOnChallan: bool("show_on_challan"),
  qrKey: text("qr_key"),
  showQr: bool("show_qr"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("methods_tenant").on(t.tenantId)]);
export const customFields = sqliteTable("custom_fields", {
  id: id(), tenantId: tenant(),
  target: text("target").$type<"student" | "staff">().notNull(),
  label: text("label").notNull(),
  type: text("type").$type<"text" | "number" | "date" | "dropdown" | "yesno">().notNull(),
  options: json<string[]>("options"),
  required: bool("required"),
  sortOrder: integer("sort_order").notNull().default(0),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("fields_tenant").on(t.tenantId)]);
export const designations = sqliteTable("designations", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: bool("active", true),
  createdAt: created(),
}, (t) => [index("designations_tenant").on(t.tenantId)]);

/* ---------- templates ---------- */
export type TemplateType = "challan" | "receipt" | "voucher" | "defaulters" | "statement";
export const templates = sqliteTable("document_templates", {
  id: id(), tenantId: tenant(),
  type: text("type").$type<TemplateType>().notNull(),
  name: text("name").notNull(),
  isDefault: bool("is_default"),
  archived: bool("archived"),
  createdAt: created(),
}, (t) => [index("templates_tenant").on(t.tenantId, t.type)]);
export const templateVersions = sqliteTable("template_versions", {
  id: id(), tenantId: tenant(),
  templateId: text("template_id").notNull(),
  version: integer("version").notNull(),
  config: json<import("@/lib/docs/config").TemplateConfig>("config").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("template_version").on(t.tenantId, t.templateId, t.version)]);

/* ---------- students ---------- */
export const families = sqliteTable("families", {
  id: id(), tenantId: tenant(),
  code: text("code").notNull(), // FAM-0001
  name: text("name").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("families_code").on(t.tenantId, t.code)]);
export const students = sqliteTable("students", {
  id: id(), tenantId: tenant(),
  code: text("code").notNull(), // STU-0001
  admissionNo: text("admission_no").notNull(),
  name: text("name").notNull(),
  photoKey: text("photo_key"),
  gender: text("gender").$type<"male" | "female" | "other">().notNull(),
  dob: text("dob"),
  admissionDate: text("admission_date").notNull(),
  address: text("address"),
  familyId: text("family_id"),
  sessionId: text("session_id").notNull(),
  classId: text("class_id").notNull(),
  sectionId: text("section_id"),
  classAdmissionDate: text("class_admission_date"),
  status: text("status").$type<"active" | "inactive" | "graduated">().notNull().default("active"),
  custom: json<Record<string, string>>("custom").notNull(),
  createdAt: created(),
}, (t) => [
  uniqueIndex("students_code").on(t.tenantId, t.code),
  uniqueIndex("students_admission").on(t.tenantId, t.admissionNo),
  index("students_class").on(t.tenantId, t.classId, t.status),
  index("students_family").on(t.tenantId, t.familyId),
]);
export const enrollments = sqliteTable("enrollments", {
  id: id(), tenantId: tenant(),
  studentId: text("student_id").notNull(),
  sessionId: text("session_id").notNull(),
  classId: text("class_id").notNull(),
  sectionId: text("section_id"),
  outcome: text("outcome").$type<"current" | "promoted" | "repeated" | "graduated" | "withdrawn">().notNull().default("current"),
  createdAt: created(),
}, (t) => [uniqueIndex("enrollment_once").on(t.tenantId, t.studentId, t.sessionId), index("enrollment_class").on(t.tenantId, t.classId)]);
export const guardians = sqliteTable("guardians", {
  id: id(), tenantId: tenant(),
  name: text("name").notNull(),
  phone: text("phone"),
  phoneDigits: text("phone_digits"),
  cnicEnc: text("cnic_enc"), // AES-GCM
  cnicHash: text("cnic_hash"), // keyed HMAC, only for exact matching
  cnicLast: text("cnic_last"),
  address: text("address"),
  createdAt: created(),
}, (t) => [index("guardians_cnic").on(t.tenantId, t.cnicHash), index("guardians_phone").on(t.tenantId, t.phoneDigits)]);
export const studentGuardians = sqliteTable("student_guardians", {
  id: id(), tenantId: tenant(),
  studentId: text("student_id").notNull(),
  guardianId: text("guardian_id").notNull(),
  relation: text("relation").$type<"father" | "mother" | "emergency" | "guardian">().notNull(),
}, (t) => [uniqueIndex("student_guardian_once").on(t.tenantId, t.studentId, t.relation), index("student_guardian_g").on(t.tenantId, t.guardianId)]);
export const familyLinkHistory = sqliteTable("family_link_history", {
  id: id(), tenantId: tenant(),
  studentId: text("student_id").notNull(),
  action: text("action").$type<"link" | "move" | "merge" | "unlink">().notNull(),
  fromFamilyId: text("from_family_id"),
  toFamilyId: text("to_family_id"),
  reason: text("reason").notNull(),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [index("family_history").on(t.tenantId, t.studentId)]);

/* ---------- fees ---------- */
export type StudentDiscount = { discountTypeId: string; value: number | null; reason: string };
export const feeVersions = sqliteTable("student_fee_versions", {
  id: id(), tenantId: tenant(),
  studentId: text("student_id").notNull(),
  effectiveMonth: text("effective_month").notNull(),
  items: json<FeeItem[]>("items").notNull(),
  discounts: json<StudentDiscount[]>("discounts").notNull(),
  previous: json<{ items: FeeItem[]; discounts: StudentDiscount[] } | null>("previous"),
  reason: text("reason").notNull(),
  userId: text("user_id").notNull(),
  userName: text("user_name").notNull(),
  createdAt: created(),
}, (t) => [index("fee_versions").on(t.tenantId, t.studentId, t.effectiveMonth)]);

export type ChallanLine = { componentId: string | null; label: string; glLabel: string; amountPaisa: number };
export type ChallanDiscount = { discountTypeId: string | null; label: string; amountPaisa: number };
export const challans = sqliteTable("challans", {
  id: id(), tenantId: tenant(),
  number: text("number"), // assigned when issued
  studentId: text("student_id").notNull(),
  sessionId: text("session_id").notNull(),
  classId: text("class_id").notNull(),
  sectionId: text("section_id"),
  month: text("month").notNull(),
  lifecycle: text("lifecycle").$type<"DRAFT" | "ISSUED" | "VOID">().notNull().default("DRAFT"),
  dueDate: text("due_date").notNull(),
  lines: json<ChallanLine[]>("lines").notNull(),
  discounts: json<ChallanDiscount[]>("discounts").notNull(),
  netPaisa: integer("net_paisa").notNull(), // billed by this challan, excludes previous balance
  includePrevious: bool("include_previous", true),
  previousPaisa: integer("previous_paisa").notNull().default(0),
  notes: text("notes"),
  feeVersionId: text("fee_version_id"),
  templateId: text("template_id").notNull(),
  templateVersionId: text("template_version_id"),
  snapshot: json<import("@/lib/docs/data").ChallanSnapshot>("snapshot"),
  issuedAt: integer("issued_at"),
  issuedBy: text("issued_by"),
  voidedAt: integer("voided_at"),
  voidReason: text("void_reason"),
  replacesId: text("replaces_id"),
  jobId: text("job_id"),
  createdBy: text("created_by").notNull(),
  createdAt: created(),
}, (t) => [
  uniqueIndex("challans_number").on(t.tenantId, t.number),
  uniqueIndex("challans_one_per_month").on(t.tenantId, t.studentId, t.month).where(sql`lifecycle <> 'VOID'`),
  index("challans_month").on(t.tenantId, t.month, t.lifecycle),
  index("challans_student").on(t.tenantId, t.studentId),
]);
export const challanPrints = sqliteTable("challan_prints", {
  id: id(), tenantId: tenant(),
  challanId: text("challan_id").notNull(),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [index("prints_challan").on(t.tenantId, t.challanId)]);
export const generationJobs = sqliteTable("generation_jobs", {
  id: id(), tenantId: tenant(),
  params: json<import("@/schemas/challans").GenerateInput>("params").notNull(),
  studentIds: json<string[]>("student_ids").notNull(),
  cursor: integer("cursor").notNull().default(0),
  created: integer("created").notNull().default(0),
  skipped: json<{ studentId: string; reason: string }[]>("skipped").notNull(),
  status: text("status").$type<"running" | "done">().notNull().default("running"),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [index("jobs_tenant").on(t.tenantId)]);

/* ---------- money ---------- */
export type LedgerType = "CHARGE" | "PAYMENT" | "ADJUSTMENT" | "REVERSAL" | "CARRY_FORWARD";
export const ledger = sqliteTable("ledger_entries", {
  id: id(), tenantId: tenant(),
  studentId: text("student_id").notNull(),
  sessionId: text("session_id").notNull(),
  type: text("type").$type<LedgerType>().notNull(),
  kind: text("kind").$type<"challan" | "late_fee" | "payment" | "payment_reversal" | "void" | "adjustment" | "carry_out" | "carry_in">().notNull(),
  amountPaisa: integer("amount_paisa").notNull(), // positive = owed by the student
  challanId: text("challan_id"),
  paymentId: text("payment_id"),
  onceKey: text("once_key").notNull(), // makes every posting idempotent
  month: text("month").notNull(),
  date: text("date").notNull(),
  note: text("note").notNull(),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [
  uniqueIndex("ledger_once").on(t.tenantId, t.onceKey),
  index("ledger_student").on(t.tenantId, t.studentId),
  index("ledger_date").on(t.tenantId, t.date, t.type),
]);
export const payments = sqliteTable("payments", {
  id: id(), tenantId: tenant(),
  studentId: text("student_id").notNull(),
  challanId: text("challan_id"),
  amountPaisa: integer("amount_paisa").notNull(),
  methodId: text("method_id").notNull(),
  accountId: text("account_id").notNull(),
  date: text("date").notNull(),
  reference: text("reference"),
  proofFileId: text("proof_file_id"),
  manual: bool("manual"),
  note: text("note"),
  state: text("state").$type<"PENDING" | "POSTED" | "REJECTED" | "REVERSED">().notNull(),
  receiptNo: text("receipt_no"),
  receiptSnapshot: json<import("@/lib/docs/data").ReceiptSnapshot>("receipt_snapshot"),
  receiptTemplateVersionId: text("receipt_template_version_id"),
  recordedBy: text("recorded_by").notNull(),
  recordedByName: text("recorded_by_name").notNull(),
  decidedBy: text("decided_by"),
  decidedByName: text("decided_by_name"),
  decidedAt: integer("decided_at"),
  decisionNote: text("decision_note"),
  createdAt: created(),
}, (t) => [
  uniqueIndex("payments_reference").on(t.tenantId, t.methodId, t.reference).where(sql`reference is not null and state <> 'REJECTED'`),
  uniqueIndex("payments_receipt").on(t.tenantId, t.receiptNo),
  index("payments_student").on(t.tenantId, t.studentId),
  index("payments_date").on(t.tenantId, t.date),
  index("payments_state").on(t.tenantId, t.state),
]);
export const allocations = sqliteTable("payment_allocations", {
  id: id(), tenantId: tenant(),
  paymentId: text("payment_id").notNull(),
  challanId: text("challan_id").notNull(),
  amountPaisa: integer("amount_paisa").notNull(), // negative rows undo an allocation on reversal
  createdAt: created(),
}, (t) => [index("allocations_challan").on(t.tenantId, t.challanId), index("allocations_payment").on(t.tenantId, t.paymentId)]);
export type CashSource = "fee_payment" | "payment_reversal" | "salary" | "salary_reversal" | "expense" | "expense_reversal" | "transfer" | "opening" | "refund";
export const cashbook = sqliteTable("cashbook_entries", {
  id: id(), tenantId: tenant(),
  accountId: text("account_id").notNull(),
  amountPaisa: integer("amount_paisa").notNull(), // positive = money in
  source: text("source").$type<CashSource>().notNull(),
  sourceId: text("source_id").notNull(),
  onceKey: text("once_key").notNull(),
  date: text("date").notNull(),
  description: text("description").notNull(),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("cashbook_once").on(t.tenantId, t.onceKey), index("cashbook_date").on(t.tenantId, t.accountId, t.date)]);

/* ---------- staff and expenses ---------- */
export type PayItem = { label: string; kind: "add" | "less"; amountPaisa: number };
export const staff = sqliteTable("staff", {
  id: id(), tenantId: tenant(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  photoKey: text("photo_key"),
  phone: text("phone"),
  cnicEnc: text("cnic_enc"),
  cnicHash: text("cnic_hash"),
  cnicLast: text("cnic_last"),
  designationId: text("designation_id"),
  joiningDate: text("joining_date").notNull(),
  salaryPaisa: integer("salary_paisa").notNull(),
  methodId: text("method_id"),
  status: text("status").$type<"active" | "on_leave" | "left">().notNull().default("active"),
  custom: json<Record<string, string>>("custom").notNull(),
  payItems: json<PayItem[]>("pay_items").notNull().default([]), // allowances and deductions that repeat every month
  createdAt: created(),
}, (t) => [uniqueIndex("staff_code").on(t.tenantId, t.code)]);
export const salaryHistory = sqliteTable("salary_history", {
  id: id(), tenantId: tenant(),
  staffId: text("staff_id").notNull(),
  salaryPaisa: integer("salary_paisa").notNull(),
  effectiveMonth: text("effective_month").notNull(),
  reason: text("reason").notNull(),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [index("salary_history_staff").on(t.tenantId, t.staffId)]);
export const salaryRecords = sqliteTable("salary_records", {
  id: id(), tenantId: tenant(),
  staffId: text("staff_id").notNull(),
  month: text("month").notNull(),
  basicPaisa: integer("basic_paisa").notNull(),
  allowancesPaisa: integer("allowances_paisa").notNull().default(0),
  bonusPaisa: integer("bonus_paisa").notNull().default(0),
  deductionsPaisa: integer("deductions_paisa").notNull().default(0),
  advancesPaisa: integer("advances_paisa").notNull().default(0),
  items: json<PayItem[]>("items").notNull().default([]), // the named lines behind allowances and deductions
  designation: text("designation").notNull().default(""), // as it was when the slip was generated
  netPaisa: integer("net_paisa").notNull(),
  note: text("note"),
  createdBy: text("created_by").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("salary_once").on(t.tenantId, t.staffId, t.month)]);
export const salaryPayments = sqliteTable("salary_payments", {
  id: id(), tenantId: tenant(),
  recordId: text("record_id").notNull(),
  staffId: text("staff_id").notNull(),
  amountPaisa: integer("amount_paisa").notNull(),
  methodId: text("method_id").notNull(),
  accountId: text("account_id").notNull(),
  date: text("date").notNull(),
  reference: text("reference"),
  voucherNo: text("voucher_no").notNull(),
  snapshot: json<import("@/lib/docs/data").VoucherSnapshot>("snapshot").notNull(),
  templateVersionId: text("template_version_id").notNull(),
  reversedAt: integer("reversed_at"),
  reversalReason: text("reversal_reason"),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("voucher_no").on(t.tenantId, t.voucherNo), index("salary_payments_record").on(t.tenantId, t.recordId), index("salary_payments_date").on(t.tenantId, t.date)]);
export const expenses = sqliteTable("expenses", {
  id: id(), tenantId: tenant(),
  title: text("title").notNull(),
  categoryId: text("category_id").notNull(),
  amountPaisa: integer("amount_paisa").notNull(),
  date: text("date").notNull(),
  methodId: text("method_id").notNull(),
  accountId: text("account_id").notNull(),
  description: text("description"),
  receiptFileId: text("receipt_file_id"),
  recordedByName: text("recorded_by_name").notNull(),
  reversedAt: integer("reversed_at"),
  reversedOn: text("reversed_on"),
  reversalReason: text("reversal_reason"),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [index("expenses_date").on(t.tenantId, t.date)]);
export const transfers = sqliteTable("account_transfers", {
  id: id(), tenantId: tenant(),
  fromAccountId: text("from_account_id"),
  toAccountId: text("to_account_id"),
  amountPaisa: integer("amount_paisa").notNull(),
  date: text("date").notNull(),
  note: text("note").notNull(),
  userId: text("user_id").notNull(),
  createdAt: created(),
}, (t) => [index("transfers_tenant").on(t.tenantId)]);

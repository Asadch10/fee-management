export const PERMISSIONS = {
  "settings.manage": "Change school settings and configuration",
  "roles.manage": "Manage users and roles",
  "templates.edit": "Edit document templates",
  "audit.view": "View the audit log",
  "students.view": "View students",
  "students.manage": "Admit, edit, promote and withdraw students",
  "families.manage": "Link and unlink families",
  "cnic.view": "See full CNIC numbers",
  "fees.view": "View fee settings and challans",
  "fees.manage": "Change student fees and discounts",
  "challans.manage": "Generate, edit, issue and void challans",
  "ledger.adjust": "Post adjustments and run late fees",
  "payments.view": "View payments and balances",
  "payments.record": "Record payments below the approval threshold",
  "payments.recordLarge": "Record payments at or above the threshold",
  "payments.approve": "Approve payments",
  "payments.reverse": "Reverse payments",
  "staff.view": "View staff and salaries",
  "staff.manage": "Manage staff, salaries and salary payments",
  "expenses.manage": "Record and reverse expenses",
  "cashbook.view": "View the cashbook",
  "cashbook.manage": "Record transfers and opening balances",
  "reports.view": "View recovery, statements and exports",
} as const;
export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export const DEFAULT_ROLES: { key: string; name: string; permissions: Permission[] }[] = [
  { key: "owner", name: "Owner / Admin", permissions: ALL_PERMISSIONS },
  { key: "accountant", name: "Accountant", permissions: ["students.view", "cnic.view", "fees.view", "fees.manage", "challans.manage", "ledger.adjust", "payments.view", "payments.record", "payments.recordLarge", "payments.approve", "payments.reverse", "staff.view", "staff.manage", "expenses.manage", "cashbook.view", "cashbook.manage", "reports.view"] },
  { key: "collector", name: "Fee Collector", permissions: ["students.view", "fees.view", "payments.view", "payments.record"] },
  { key: "teacher", name: "Teacher", permissions: ["students.view"] },
];
/** Teachers never get these, whatever the school ticks: they would expose financial data. */
export const TEACHER_ALLOWED: Permission[] = ["students.view"];
/** Approvals and reversals are fixed to these roles by the spec. */
export const APPROVER_ROLES = ["owner", "accountant"];
export const RESTRICTED_TO_APPROVERS: Permission[] = ["payments.approve", "payments.reverse"];

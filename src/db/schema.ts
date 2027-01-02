import {
  pgTable,
  uuid,
  text,
  varchar,
  boolean,
  integer,
  numeric,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

// ============================================================================
// 1. AUTHENTICATION & TWO-ROLE ACCESS (OWNER + INVITED CLIENTS)
// ============================================================================

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 320 }).notNull(),
    passwordHash: text("password_hash"),
    fullName: varchar("full_name", { length: 200 }).notNull(),
    role: varchar("role", { length: 16 }).notNull().default("client"), // owner | client
    clientId: uuid("client_id"), // Linked client record when role === 'client'
    themePreference: varchar("theme_preference", { length: 16 }).notNull().default("system"),
    aiEnabled: boolean("ai_enabled").notNull().default(false),
    aiConsentAt: timestamp("ai_consent_at", { withTimezone: true }),
    onboardingCompletedAt: timestamp("onboarding_completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_unique_idx").on(t.email)]
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    rememberMe: boolean("remember_me").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_idx").on(t.tokenHash),
    index("sessions_user_id_idx").on(t.userId),
  ]
);

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenType: varchar("token_type", { length: 40 }).notNull(), // password_reset | client_invite
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("verification_token_hash_idx").on(t.tokenHash)]
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 320 }).notNull(),
    ipAddress: varchar("ip_address", { length: 64 }).notNull(),
    succeeded: boolean("succeeded").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_email_ip_idx").on(t.email, t.ipAddress, t.createdAt)]
);

// ============================================================================
// 2. OWNER FREELANCE BUSINESS PROFILE
// ============================================================================

export const businesses = pgTable(
  "businesses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    ownerName: varchar("owner_name", { length: 200 }),
    brandColor: varchar("brand_color", { length: 16 }).notNull().default("#4338CA"),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    website: varchar("website", { length: 255 }),
    address: text("address"),
    country: varchar("country", { length: 80 }),
    defaultCurrency: varchar("default_currency", { length: 10 }), // User-configured, never hardcoded
    taxLabel: varchar("tax_label", { length: 64 }),
    defaultTaxRate: numeric("default_tax_rate", { precision: 8, scale: 4 }),
    taxRegistrationNumber: varchar("tax_registration_number", { length: 100 }),
    invoicePrefix: varchar("invoice_prefix", { length: 32 }),
    invoiceNumberFormat: varchar("invoice_number_format", { length: 80 }),
    nextInvoiceSequence: integer("next_invoice_sequence").notNull().default(1),
    estimatePrefix: varchar("estimate_prefix", { length: 32 }),
    nextEstimateSequence: integer("next_estimate_sequence").notNull().default(1),
    defaultPaymentTermsDays: integer("default_payment_terms_days"),
    defaultPaymentInstructions: text("default_payment_instructions"),
    defaultInvoiceFooter: text("default_invoice_footer"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("businesses_user_idx").on(t.userId)]
);

// ============================================================================
// 3. CLIENTS, PRODUCTS/SERVICES & SAVED NOTES
// ============================================================================

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    companyName: varchar("company_name", { length: 200 }),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    address: text("address"),
    taxId: varchar("tax_id", { length: 100 }),
    currency: varchar("currency", { length: 10 }),
    notes: text("notes"),
    portalTokenHash: varchar("portal_token_hash", { length: 128 }),
    portalEnabled: boolean("portal_enabled").notNull().default(true),
    status: varchar("status", { length: 32 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("clients_business_idx").on(t.businessId),
    index("clients_business_created_idx").on(t.businessId, t.createdAt),
    index("clients_portal_token_idx").on(t.portalTokenHash),
  ]
);

export const productsServices = pgTable(
  "products_services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    unit: varchar("unit", { length: 40 }),
    unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull(),
    taxRate: numeric("tax_rate", { precision: 8, scale: 4 }).notNull().default("0"),
    currency: varchar("currency", { length: 10 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("products_business_idx").on(t.businessId)]
);

export const savedNotes = pgTable(
  "saved_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 160 }).notNull(),
    category: varchar("category", { length: 40 }).notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("saved_notes_business_idx").on(t.businessId)]
);

// ============================================================================
// 4. CLIENT COLLABORATION: PROJECTS, MILESTONES, TASKS, FILES & MESSAGES
// ============================================================================

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 32 }).notNull().default("active"), // active | in_review | completed | archived
    progressPercent: integer("progress_percent").notNull().default(0),
    startDate: timestamp("start_date", { withTimezone: true }),
    deadline: timestamp("deadline", { withTimezone: true }),
    completedConfirmedAt: timestamp("completed_confirmed_at", { withTimezone: true }),
    clientRating: integer("client_rating"),
    clientFeedback: text("client_feedback"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("projects_business_idx").on(t.businessId),
    index("projects_client_idx").on(t.clientId),
  ]
);

export const projectMilestones = pgTable(
  "project_milestones",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    dueDate: timestamp("due_date", { withTimezone: true }),
    amount: numeric("amount", { precision: 18, scale: 4 }),
    status: varchar("status", { length: 32 }).notNull().default("pending"), // pending | awaiting_approval | approved | changes_requested | completed
    approvalNote: text("approval_note"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("project_milestones_project_idx").on(t.projectId)]
);

export const projectTasks = pgTable(
  "project_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    milestoneId: uuid("milestone_id").references(() => projectMilestones.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 32 }).notNull().default("todo"), // todo | in_progress | done
    dueDate: timestamp("due_date", { withTimezone: true }),
    clientVisible: boolean("client_visible").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("project_tasks_project_idx").on(t.projectId)]
);

export const projectUpdates = pgTable(
  "project_updates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body").notNull(),
    updateType: varchar("update_type", { length: 32 }).notNull().default("progress"), // progress | revision_request | milestone_approval | completion
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("project_updates_project_idx").on(t.projectId)]
);

export const projectFiles = pgTable(
  "project_files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    uploadedByUserId: uuid("uploaded_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 128 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    version: integer("version").notNull().default(1),
    clientVisible: boolean("client_visible").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("project_files_project_idx").on(t.projectId)]
);

// Live links shared on a project (Google Drive, Figma, Notion, etc.) —
// the owner shares deliverables/explainers as URLs instead of uploading files.
export const projectLinks = pgTable(
  "project_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    addedByUserId: uuid("added_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 200 }).notNull(),
    url: text("url").notNull(),
    clientVisible: boolean("client_visible").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("project_links_project_idx").on(t.projectId)]
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    senderUserId: uuid("sender_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    senderRole: varchar("sender_role", { length: 16 }).notNull(), // owner | client
    body: text("body").notNull(),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("messages_client_idx").on(t.clientId, t.createdAt)]
);

// ============================================================================
// 5. TEMPLATES, INVOICES, ESTIMATES, PAYMENTS & RECURRING
// ============================================================================

export const invoiceTemplates = pgTable(
  "invoice_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    layoutType: varchar("layout_type", { length: 40 }).notNull().default("modern"),
    primaryColor: varchar("primary_color", { length: 16 }).notNull().default("#4338CA"),
    accentColor: varchar("accent_color", { length: 16 }).notNull().default("#0F172A"),
    headerText: text("header_text"),
    footerText: text("footer_text"),
    showLogo: boolean("show_logo").notNull().default(true),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("invoice_templates_business_idx").on(t.businessId)]
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    templateId: uuid("template_id").references(() => invoiceTemplates.id, { onDelete: "set null" }),
    invoiceNumber: varchar("invoice_number", { length: 80 }).notNull(),
    title: varchar("title", { length: 255 }),
    status: varchar("status", { length: 32 }).notNull().default("draft"),
    issueDate: timestamp("issue_date", { withTimezone: true }).notNull(),
    dueDate: timestamp("due_date", { withTimezone: true }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull(),
    subtotal: numeric("subtotal", { precision: 18, scale: 4 }).notNull().default("0"),
    discountType: varchar("discount_type", { length: 16 }),
    discountValue: numeric("discount_value", { precision: 18, scale: 4 }).notNull().default("0"),
    discountTotal: numeric("discount_total", { precision: 18, scale: 4 }).notNull().default("0"),
    taxTotal: numeric("tax_total", { precision: 18, scale: 4 }).notNull().default("0"),
    grandTotal: numeric("grand_total", { precision: 18, scale: 4 }).notNull().default("0"),
    amountPaid: numeric("amount_paid", { precision: 18, scale: 4 }).notNull().default("0"),
    balanceDue: numeric("balance_due", { precision: 18, scale: 4 }).notNull().default("0"),
    paymentInstructions: text("payment_instructions"),
    paymentLinkUrl: text("payment_link_url"),
    notes: text("notes"),
    terms: text("terms"),
    shareTokenHash: varchar("share_token_hash", { length: 128 }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    recurringScheduleId: uuid("recurring_schedule_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("invoices_business_number_idx").on(t.businessId, t.invoiceNumber),
    index("invoices_business_status_idx").on(t.businessId, t.status),
    index("invoices_client_idx").on(t.clientId),
    index("invoices_share_token_idx").on(t.shareTokenHash),
  ]
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    unit: varchar("unit", { length: 40 }),
    quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull(),
    taxRate: numeric("tax_rate", { precision: 8, scale: 4 }).notNull().default("0"),
    lineSubtotal: numeric("line_subtotal", { precision: 18, scale: 4 }).notNull().default("0"),
    lineTax: numeric("line_tax", { precision: 18, scale: 4 }).notNull().default("0"),
    lineTotal: numeric("line_total", { precision: 18, scale: 4 }).notNull().default("0"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("invoice_items_invoice_idx").on(t.invoiceId)]
);

export const estimates = pgTable(
  "estimates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    estimateNumber: varchar("estimate_number", { length: 80 }).notNull(),
    title: varchar("title", { length: 255 }),
    status: varchar("status", { length: 32 }).notNull().default("draft"),
    issueDate: timestamp("issue_date", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    currency: varchar("currency", { length: 10 }).notNull(),
    subtotal: numeric("subtotal", { precision: 18, scale: 4 }).notNull().default("0"),
    discountType: varchar("discount_type", { length: 16 }),
    discountValue: numeric("discount_value", { precision: 18, scale: 4 }).notNull().default("0"),
    discountTotal: numeric("discount_total", { precision: 18, scale: 4 }).notNull().default("0"),
    taxTotal: numeric("tax_total", { precision: 18, scale: 4 }).notNull().default("0"),
    grandTotal: numeric("grand_total", { precision: 18, scale: 4 }).notNull().default("0"),
    notes: text("notes"),
    terms: text("terms"),
    shareTokenHash: varchar("share_token_hash", { length: 128 }),
    convertedInvoiceId: uuid("converted_invoice_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("estimates_business_number_idx").on(t.businessId, t.estimateNumber),
    index("estimates_share_token_idx").on(t.shareTokenHash),
  ]
);

export const estimateItems = pgTable(
  "estimate_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    estimateId: uuid("estimate_id")
      .notNull()
      .references(() => estimates.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    unit: varchar("unit", { length: 40 }),
    quantity: numeric("quantity", { precision: 18, scale: 4 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 18, scale: 4 }).notNull(),
    taxRate: numeric("tax_rate", { precision: 8, scale: 4 }).notNull().default("0"),
    lineSubtotal: numeric("line_subtotal", { precision: 18, scale: 4 }).notNull().default("0"),
    lineTax: numeric("line_tax", { precision: 18, scale: 4 }).notNull().default("0"),
    lineTotal: numeric("line_total", { precision: 18, scale: 4 }).notNull().default("0"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("estimate_items_estimate_idx").on(t.estimateId)]
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    clientId: uuid("client_id").references(() => clients.id, { onDelete: "set null" }),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    amount: numeric("amount", { precision: 18, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull(),
    paymentMethod: varchar("payment_method", { length: 64 }).notNull(),
    provider: varchar("provider", { length: 40 }),
    referenceNumber: varchar("reference_number", { length: 120 }),
    idempotencyKey: varchar("idempotency_key", { length: 128 }),
    status: varchar("status", { length: 32 }).notNull().default("completed"),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes"),
    verifiedViaWebhook: boolean("verified_via_webhook").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("payments_business_idx").on(t.businessId),
    index("payments_invoice_idx").on(t.invoiceId),
    uniqueIndex("payments_idempotency_idx").on(t.businessId, t.idempotencyKey),
  ]
);

export const recurringBillingSchedules = pgTable(
  "recurring_billing_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 200 }).notNull(),
    frequency: varchar("frequency", { length: 32 }).notNull(),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }).notNull(),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    currency: varchar("currency", { length: 10 }).notNull(),
    lineItemsTemplate: jsonb("line_items_template").notNull(),
    notes: text("notes"),
    terms: text("terms"),
    autoSendEmail: boolean("auto_send_email").notNull().default(false),
    status: varchar("status", { length: 32 }).notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("recurring_business_idx").on(t.businessId, t.status, t.nextRunAt)]
);

export const recurringBillingRuns = pgTable(
  "recurring_billing_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    scheduleId: uuid("schedule_id")
      .notNull()
      .references(() => recurringBillingSchedules.id, { onDelete: "cascade" }),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).notNull(),
    invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "set null" }),
    status: varchar("status", { length: 32 }).notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("recurring_run_idempotency_idx").on(t.scheduleId, t.idempotencyKey)]
);

// ============================================================================
// 6. OWNER-ONLY EXPENSES, INCOME, NOTIFICATIONS & EMAIL LOGS
// ============================================================================

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    categoryName: varchar("category_name", { length: 120 }),
    vendor: varchar("vendor", { length: 160 }),
    description: text("description").notNull(),
    amount: numeric("amount", { precision: 18, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull(),
    expenseDate: timestamp("expense_date", { withTimezone: true }).notNull(),
    isTaxDeductible: boolean("is_tax_deductible").notNull().default(false),
    receiptFileName: varchar("receipt_file_name", { length: 255 }),
    receiptDataUrl: text("receipt_data_url"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("expenses_business_date_idx").on(t.businessId, t.expenseDate)]
);

export const incomeEntries = pgTable(
  "income_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    source: varchar("source", { length: 120 }).notNull(),
    category: varchar("category", { length: 120 }),
    description: text("description").notNull(),
    amount: numeric("amount", { precision: 18, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "cascade" }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("income_business_date_idx").on(t.businessId, t.receivedAt),
    uniqueIndex("income_payment_unique_idx").on(t.paymentId),
  ]
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 64 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    message: text("message").notNull(),
    linkUrl: text("link_url"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_read_idx").on(t.userId, t.isRead)]
);

export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    clientId: uuid("client_id").references(() => clients.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    type: varchar("type", { length: 32 }).notNull().default("task"), // task | invoice_due | payment | meeting | custom
    status: varchar("status", { length: 32 }).notNull().default("pending"), // pending | completed | cancelled
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }),
    allDay: boolean("all_day").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("calendar_events_business_idx").on(t.businessId),
    index("calendar_events_business_date_idx").on(t.businessId, t.startDate),
    index("calendar_events_project_idx").on(t.projectId),
  ]
);

export const emailLogs = pgTable(
  "email_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    toEmail: varchar("to_email", { length: 320 }).notNull(),
    subject: varchar("subject", { length: 255 }).notNull(),
    status: varchar("status", { length: 32 }).notNull(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("email_logs_business_idx").on(t.businessId)]
);

// ============================================================================
// 8. PER-CLIENT TASK MANAGEMENT (owner manages, client views & comments)
// ============================================================================

export const clientTasks = pgTable(
  "client_tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 32 }).notNull().default("todo"), // todo | in_progress | review | done
    priority: varchar("priority", { length: 16 }).notNull().default("medium"), // low | medium | high
    dueDate: timestamp("due_date", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("client_tasks_client_idx").on(t.clientId, t.status),
    index("client_tasks_business_idx").on(t.businessId),
  ]
);

export const clientTaskComments = pgTable(
  "client_task_comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => clientTasks.id, { onDelete: "cascade" }),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id").references(() => users.id, { onDelete: "set null" }),
    authorRole: varchar("author_role", { length: 16 }).notNull(), // owner | client
    authorName: varchar("author_name", { length: 200 }).notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("client_task_comments_task_idx").on(t.taskId, t.createdAt)]
);

// ============================================================================
// 8. OWNER-ONLY PERSONAL INCOME & EXPENSE TRACKER
// Strictly separate from business income_entries & expenses so business P&L stays clean.
// ============================================================================

export const personalTransactions = pgTable(
  "personal_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 16 }).notNull(), // income | expense
    category: varchar("category", { length: 80 }).notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    amount: numeric("amount", { precision: 18, scale: 4 }).notNull(),
    currency: varchar("currency", { length: 10 }).notNull(),
    paymentMethod: varchar("payment_method", { length: 40 }),
    txDate: timestamp("tx_date", { withTimezone: true }).notNull(),
    notes: text("notes"),
    tags: varchar("tags", { length: 240 }),
    isRecurring: boolean("is_recurring").notNull().default(false),
    recurrence: varchar("recurrence", { length: 16 }), // weekly | monthly | yearly
    nextDueDate: timestamp("next_due_date", { withTimezone: true }),
    autoGenerated: boolean("auto_generated").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("personal_tx_business_date_idx").on(t.businessId, t.txDate),
    index("personal_tx_business_type_idx").on(t.businessId, t.type),
  ]
);

export const personalTrackerSettings = pgTable("personal_tracker_settings", {
  businessId: uuid("business_id")
    .primaryKey()
    .references(() => businesses.id, { onDelete: "cascade" }),
  monthlyBudget: numeric("monthly_budget", { precision: 18, scale: 4 }).notNull().default("0"),
  savingsTargetPct: numeric("savings_target_pct", { precision: 5, scale: 2 }).notNull().default("30"),
  includeManualIncome: boolean("include_manual_income").notNull().default(true),
  autoRunRecurring: boolean("auto_run_recurring").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

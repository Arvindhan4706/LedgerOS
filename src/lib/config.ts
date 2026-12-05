/**
 * Technical system constants.
 * Business & financial defaults (currency, tax rates, invoice numbers, payment terms, etc.)
 * are NEVER hardcoded here and must be configured per business.
 */
export const SYSTEM_CONFIG = {
  pagination: {
    defaultLimit: 25,
    maxLimit: 100,
  },
  precision: {
    currencyDecimals: 2,
    storageDecimals: 4,
    exchangeRateDecimals: 6,
  },
  security: {
    sessionDurationDays: 1,
    rememberMeDurationDays: 30,
    maxLoginAttemptsPerWindow: 5,
    loginWindowMinutes: 15,
    bcryptRounds: 12,
    passwordMinLength: 8,
    csrfCookieName: "ledgeros_csrf",
    sessionCookieName: "ledgeros_session",
  },
  uploads: {
    maxFileSizeBytes: 10 * 1024 * 1024, // 10 MB
    allowedMimeTypes: [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/webp",
      "text/csv",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
  },
} as const;

import type { CurrencyCode, ExpenseCategory, SplitType } from "@/lib/finance/types";

export const POLL_INTERVAL_MS = 5000;
export const TOAST_DURATION_MS = 4500;
export const COPY_FEEDBACK_MS = 2000;
export const RECENT_TRIPS_LIMIT = 8;

export const EXPENSE_CATEGORIES: readonly [
  ExpenseCategory,
  ...ExpenseCategory[],
] = ["stay", "food", "transport", "activities", "shopping", "other"];

export const SPLIT_TYPES: readonly [SplitType, ...SplitType[]] = [
  "EQUAL",
  "EXACT",
];

export const TRAVEL_MODES = [
  "car",
  "bus",
  "train",
  "flight",
  "bike",
  "walking",
] as const;

export type TravelMode = (typeof TRAVEL_MODES)[number];

export const CURRENCY_CODES: readonly [CurrencyCode, ...CurrencyCode[]] = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "SGD",
  "AED",
  "THB",
  "JPY",
  "KRW",
  "VND",
  "KWD",
  "BHD",
  "OMR",
];

export const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const AVATAR_COLORS = [
  "#4F46E5",
  "#0EA5E9",
  "#059669",
  "#D97706",
  "#EC4899",
  "#7C3AED",
  "#0D9488",
  "#E11D48",
] as const;

export const UPI_VPA_PATTERN = /^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/;

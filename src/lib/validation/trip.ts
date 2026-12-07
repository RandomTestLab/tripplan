import { z } from "zod";
import type { CurrencyCode } from "@/lib/finance/types";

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

export function isValidYmdDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isValidIanaTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const ymdDateSchema = z
  .string()
  .refine(isValidYmdDate, "Date must be a valid YYYY-MM-DD calendar date.");

const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine(isValidIanaTimezone, "Invalid IANA timezone identifier.");

const isoTimestampSchema = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid ISO timestamp.");

export const createTripSchema = z
  .object({
    name: z.string().trim().min(1, "Trip name is required.").max(120),
    origin: z.string().trim().min(1, "Origin is required.").max(120),
    destination: z.string().trim().min(1, "Destination is required.").max(120),
    startDate: ymdDateSchema,
    endDate: ymdDateSchema,
    baseCurrency: z.enum(CURRENCY_CODES).default("INR"),
    timezone: timezoneSchema.default("Asia/Kolkata"),
    creatorName: z.string().trim().min(1, "Your name is required.").max(60),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  });

export const joinTripSchema = z.object({
  name: z.string().trim().min(1, "Your name is required.").max(60),
});

export const updateTripSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  startDate: ymdDateSchema.optional(),
  endDate: ymdDateSchema.optional(),
  baseCurrency: z.enum(CURRENCY_CODES).optional(),
  timezone: timezoneSchema.optional(),
  expectedVersion: z.number().int().positive(),
});

export const expectedVersionSchema = z.object({
  expectedVersion: z.number().int().positive(),
});

export const updateMemberSchema = z.object({
  role: z.enum(["ADMIN", "MEMBER"]).optional(),
  joinedAt: isoTimestampSchema.optional(),
  leftAt: z.union([isoTimestampSchema, z.null()]).optional(),
  recalculateExistingSplits: z.boolean().optional().default(true),
  expectedVersion: z.number().int().positive(),
});

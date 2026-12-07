import { z } from "zod";
import type { ExpenseCategory, SplitType } from "@/lib/finance/types";

export const EXPENSE_CATEGORIES: readonly [
  ExpenseCategory,
  ...ExpenseCategory[],
] = ["stay", "food", "transport", "activities", "shopping", "other"];

export const SPLIT_TYPES: readonly [SplitType, ...SplitType[]] = [
  "EQUAL",
  "EXACT",
];

const isoTimestampSchema = z
  .string()
  .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid ISO timestamp.");

const exactSplitItemSchema = z.object({
  memberId: z.string().trim().min(1),
  shareMinor: z
    .number()
    .int("Share amount must be an integer in minor units.")
    .refine(Number.isSafeInteger, "Share amount exceeds safe integer range."),
});

export const createExpenseSchema = z.object({
  title: z.string().trim().min(1, "Expense title is required.").max(140),
  amountMinor: z
    .number()
    .int("Amount must be an integer in minor units.")
    .refine(Number.isSafeInteger, "Amount exceeds safe integer range."),
  category: z.enum(EXPENSE_CATEGORIES),
  expenseAt: isoTimestampSchema,
  paidByMemberId: z.string().trim().min(1, "Payer is required."),
  splitType: z.enum(SPLIT_TYPES),
  isUpfront: z.boolean().default(false),
  notes: z.string().max(500).optional().default(""),
  participantIds: z.array(z.string().trim().min(1)).optional(),
  exactSplits: z.array(exactSplitItemSchema).optional(),
});

export const updateExpenseSchema = z.object({
  title: z.string().trim().min(1, "Expense title is required.").max(140).optional(),
  amountMinor: z
    .number()
    .int("Amount must be an integer in minor units.")
    .refine(Number.isSafeInteger, "Amount exceeds safe integer range.")
    .optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  expenseAt: isoTimestampSchema.optional(),
  paidByMemberId: z.string().trim().min(1).optional(),
  splitType: z.enum(SPLIT_TYPES).optional(),
  isUpfront: z.boolean().optional(),
  notes: z.string().max(500).optional(),
  participantIds: z.array(z.string().trim().min(1)).optional(),
  exactSplits: z.array(exactSplitItemSchema).optional(),
  expectedVersion: z.number().int().positive(),
});

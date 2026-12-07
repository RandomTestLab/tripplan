export type CurrencyCode =
  | 'INR'
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'AUD'
  | 'CAD'
  | 'SGD'
  | 'AED'
  | 'THB'
  | 'JPY'
  | 'KRW'
  | 'VND'
  | 'KWD'
  | 'BHD'
  | 'OMR';

export type ExpenseCategory =
  | 'stay'
  | 'food'
  | 'transport'
  | 'activities'
  | 'shopping'
  | 'other';

export type SplitType = 'EQUAL' | 'EXACT';
export type MemberRole = 'ADMIN' | 'MEMBER';

export type FinanceErrorCode =
  | 'INVALID_MONEY_INPUT'
  | 'INVALID_AMOUNT'
  | 'EMPTY_PARTICIPANTS'
  | 'DUPLICATE_PARTICIPANT'
  | 'UNKNOWN_MEMBER'
  | 'AMOUNT_TOO_SMALL_FOR_SPLIT'
  | 'SPLIT_SUM_MISMATCH'
  | 'INVALID_SHARE_AMOUNT'
  | 'FORBIDDEN_OVERRIDE'
  | 'INELIGIBLE_PAYER'
  | 'UNBALANCED_LEDGER';

export class FinanceError extends Error {
  public readonly code: FinanceErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: FinanceErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'FinanceError';
    this.code = code;
    this.details = details;
  }
}

export const CURRENCY_META: Record<
  CurrencyCode,
  { symbol: string; decimals: 0 | 2 | 3 }
> = {
  INR: { symbol: '₹', decimals: 2 },
  USD: { symbol: '$', decimals: 2 },
  EUR: { symbol: '€', decimals: 2 },
  GBP: { symbol: '£', decimals: 2 },
  AUD: { symbol: 'A$', decimals: 2 },
  CAD: { symbol: 'C$', decimals: 2 },
  SGD: { symbol: 'S$', decimals: 2 },
  AED: { symbol: 'AED ', decimals: 2 },
  THB: { symbol: '฿', decimals: 2 },
  JPY: { symbol: '¥', decimals: 0 },
  KRW: { symbol: '₩', decimals: 0 },
  VND: { symbol: '₫', decimals: 0 },
  KWD: { symbol: 'KD ', decimals: 3 },
  BHD: { symbol: 'BD ', decimals: 3 },
  OMR: { symbol: 'OMR ', decimals: 3 },
};

export interface MemberInput {
  id: string;
  name: string;
  role: MemberRole;
  joinedAt: Date;
  leftAt: Date | null;
}

export interface ExpenseSplitRecord {
  memberId: string;
  shareMinor: number;
  isOverride: boolean;
}

export interface ExpenseInput {
  id: string;
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseAt: Date;
  paidByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  splits: ExpenseSplitRecord[];
}

export interface MemberBalance {
  memberId: string;
  name: string;
  paidMinor: number;
  consumedMinor: number;
  netMinor: number; // paidMinor - consumedMinor
}

export interface SettlementTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

export interface CategoryTotal {
  category: ExpenseCategory;
  totalMinor: number;
  count: number;
  percentage: number; // 0..100 rounded to 2 decimals
}

export interface DailySpendPoint {
  date: string; // YYYY-MM-DD in trip timezone
  totalMinor: number; // includes upfront
  onTripMinor: number; // excludes isUpfront === true
  count: number;
}

export interface TripSummary {
  totalCostMinor: number;
  averagePerMemberMinor: number;
  balances: MemberBalance[];
  categoryBreakdown: CategoryTotal[];
  dailyTrend: DailySpendPoint[];
  paidVsConsumed: MemberBalance[];
  settlements: SettlementTransfer[];
}
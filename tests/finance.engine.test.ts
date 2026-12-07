import { describe, expect, it } from 'vitest';
import {
  calculateEqualSplit,
  computeBalances,
  computeTripSummary,
  formatMinorToDisplay,
  getEligibleMembers,
  isMemberTimeEligible,
  parseMajorToMinor,
  resolveExpenseSplits,
  simplifyDebts,
  validateExactSplit,
} from '@/lib/finance/engine';
import {
  ExpenseInput,
  FinanceError,
  MemberInput,
} from '@/lib/finance/types';

// Helper to assert specific FinanceError codes cleanly.
function expectFinanceError(fn: () => unknown, expectedCode: string): void {
  try {
    fn();
    expect.unreachable(`Expected FinanceError(${expectedCode}) to be thrown`);
  } catch (err) {
    expect(err).toBeInstanceOf(FinanceError);
    expect((err as FinanceError).code).toBe(expectedCode);
  }
}

// Deterministic seeded PRNG (Mulberry32) for reproducible property tests.
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Shared Goa Demo Trip fixtures matching SPEC.md Section 13.
const DEMO_MEMBERS: MemberInput[] = [
  {
    id: 'mem_01_aarav',
    name: 'Aarav',
    role: 'ADMIN',
    joinedAt: new Date('2026-12-01T09:00:00+05:30'),
    leftAt: null,
  },
  {
    id: 'mem_02_bhavna',
    name: 'Bhavna',
    role: 'MEMBER',
    joinedAt: new Date('2026-12-01T09:00:00+05:30'),
    leftAt: null,
  },
  {
    id: 'mem_03_chirag',
    name: 'Chirag',
    role: 'MEMBER',
    joinedAt: new Date('2026-12-01T09:00:00+05:30'),
    leftAt: new Date('2026-12-03T18:00:00+05:30'), // Early leaver
  },
  {
    id: 'mem_04_diya',
    name: 'Diya',
    role: 'MEMBER',
    joinedAt: new Date('2026-12-03T10:00:00+05:30'), // Late joiner (Day 3)
    leftAt: null,
  },
];

describe('1. Currency Parsing & Formatting (0, 2, and 3 decimals)', () => {
  it('parses decimal strings without binary floating-point drift', () => {
    // Classic JS float bug: 19.99 * 100 === 1998.9999999999998
    expect(parseMajorToMinor('19.99', 'USD')).toBe(1999);
    expect(parseMajorToMinor('1000', 'INR')).toBe(100000);
    expect(parseMajorToMinor('1000.5', 'INR')).toBe(100050);
    expect(parseMajorToMinor('0.01', 'INR')).toBe(1);
    // 0-decimal currency
    expect(parseMajorToMinor('1000', 'JPY')).toBe(1000);
    // 3-decimal currency
    expect(parseMajorToMinor('12.345', 'KWD')).toBe(12345);
    expect(parseMajorToMinor('12.5', 'KWD')).toBe(12500);
  });

  it('rejects malformed or over-precision money inputs', () => {
    expectFinanceError(() => parseMajorToMinor('12.345', 'INR'), 'INVALID_MONEY_INPUT');
    expectFinanceError(() => parseMajorToMinor('10.5', 'JPY'), 'INVALID_MONEY_INPUT');
    expectFinanceError(() => parseMajorToMinor('-50', 'INR'), 'INVALID_MONEY_INPUT');
    expectFinanceError(() => parseMajorToMinor('0', 'INR'), 'INVALID_AMOUNT');
    expectFinanceError(() => parseMajorToMinor('abc', 'INR'), 'INVALID_MONEY_INPUT');
  });

  it('formats minor units deterministically using currency precision and en-US grouping', () => {
    expect(formatMinorToDisplay(834999, 'INR')).toBe('₹8,349.99');
    expect(formatMinorToDisplay(-166666, 'INR')).toBe('-₹1,666.66');
    expect(formatMinorToDisplay(0, 'INR')).toBe('₹0.00');
    expect(formatMinorToDisplay(1000, 'JPY')).toBe('¥1,000');
    expect(formatMinorToDisplay(12345, 'KWD')).toBe('KD 12.345');
  });
});

describe('2. Equal Split Rounding & Exact Split Validation (Section 4.3.2, 4.3.5, S5.5)', () => {
  it('distributes remainder = 1 deterministically by memberId ASC regardless of input order', () => {
    // Arithmetic: 100000 / 3 = 33333 remainder 1
    // Sorted IDs: mem_01_aarav (+1 -> 33334), mem_02_bhavna (33333), mem_03_chirag (33333)
    // Sum: 33334 + 33333 + 33333 = 100000
    const shares = calculateEqualSplit(100000, [
      'mem_03_chirag',
      'mem_01_aarav',
      'mem_02_bhavna',
    ]);
    expect(shares).toEqual([
      { memberId: 'mem_01_aarav', shareMinor: 33334 },
      { memberId: 'mem_02_bhavna', shareMinor: 33333 },
      { memberId: 'mem_03_chirag', shareMinor: 33333 },
    ]);
    expect(shares.reduce((acc, s) => acc + s.shareMinor, 0)).toBe(100000);
  });

  it('distributes remainder = 2 deterministically across first two sorted IDs', () => {
    // Arithmetic: 200000 / 3 = 66666 remainder 2
    // Sorted IDs: mem_01_aarav (+1 -> 66667), mem_02_bhavna (+1 -> 66667), mem_04_diya (66666)
    // Sum: 66667 + 66667 + 66666 = 200000
    const shares = calculateEqualSplit(200000, [
      'mem_04_diya',
      'mem_02_bhavna',
      'mem_01_aarav',
    ]);
    expect(shares).toEqual([
      { memberId: 'mem_01_aarav', shareMinor: 66667 },
      { memberId: 'mem_02_bhavna', shareMinor: 66667 },
      { memberId: 'mem_04_diya', shareMinor: 66666 },
    ]);
  });

  it('handles 0-decimal currency uneven split (¥1,000 / 3)', () => {
    // Arithmetic: 1000 / 3 = 333 remainder 1 -> 334, 333, 333 (sum = 1000)
    const shares = calculateEqualSplit(1000, ['m3', 'm1', 'm2']);
    expect(shares).toEqual([
      { memberId: 'm1', shareMinor: 334 },
      { memberId: 'm2', shareMinor: 333 },
      { memberId: 'm3', shareMinor: 333 },
    ]);
  });

  it('rejects equal split when amountMinor < participant count or participants empty/duplicated', () => {
    expectFinanceError(() => calculateEqualSplit(2, ['m1', 'm2', 'm3']), 'AMOUNT_TOO_SMALL_FOR_SPLIT');
    expectFinanceError(() => calculateEqualSplit(100, []), 'EMPTY_PARTICIPANTS');
    expectFinanceError(() => calculateEqualSplit(100, ['m1', 'm1']), 'DUPLICATE_PARTICIPANT');
  });

  it('validates exact splits and rejects mismatches, zero/negative shares, and duplicates', () => {
    // Valid exact split: 65000 + 55000 + 60000 + 60000 = 240000
    const valid = validateExactSplit(240000, [
      { memberId: 'mem_01_aarav', shareMinor: 65000 },
      { memberId: 'mem_02_bhavna', shareMinor: 55000 },
      { memberId: 'mem_03_chirag', shareMinor: 60000 },
      { memberId: 'mem_04_diya', shareMinor: 60000 },
    ]);
    expect(valid).toHaveLength(4);

    // Under-sum: 60000 + 35000 = 95000 !== 100000
    expectFinanceError(
      () =>
        validateExactSplit(100000, [
          { memberId: 'm1', shareMinor: 60000 },
          { memberId: 'm2', shareMinor: 35000 },
        ]),
      'SPLIT_SUM_MISMATCH'
    );

    // Over-sum: 60000 + 40001 = 100001 !== 100000
    expectFinanceError(
      () =>
        validateExactSplit(100000, [
          { memberId: 'm1', shareMinor: 60000 },
          { memberId: 'm2', shareMinor: 40001 },
        ]),
      'SPLIT_SUM_MISMATCH'
    );

    // Zero share not permitted
    expectFinanceError(
      () =>
        validateExactSplit(100000, [
          { memberId: 'm1', shareMinor: 100000 },
          { memberId: 'm2', shareMinor: 0 },
        ]),
      'INVALID_SHARE_AMOUNT'
    );

    // Duplicate participant
    expectFinanceError(
      () =>
        validateExactSplit(100000, [
          { memberId: 'm1', shareMinor: 50000 },
          { memberId: 'm1', shareMinor: 50000 },
        ]),
      'DUPLICATE_PARTICIPANT'
    );
  });
});

describe('3. Membership-Time Windows, Boundaries, Upfront Costs & Admin Overrides (Section 4.3.3, 4.3.4, S5.1, S5.2)', () => {
  const chirag = DEMO_MEMBERS[2]; // leftAt: 2026-12-03T18:00:00+05:30
  const diya = DEMO_MEMBERS[3]; // joinedAt: 2026-12-03T10:00:00+05:30

  it('enforces exact inclusive join boundary (expenseAt === joinedAt is eligible; 1ms before is not)', () => {
    expect(isMemberTimeEligible(diya, new Date('2026-12-03T09:59:59.999+05:30'))).toBe(false);
    expect(isMemberTimeEligible(diya, new Date('2026-12-03T10:00:00.000+05:30'))).toBe(true);
    expect(isMemberTimeEligible(diya, new Date('2026-12-03T10:00:00.001+05:30'))).toBe(true);
  });

  it('enforces exact inclusive exit boundary (expenseAt === leftAt is eligible; 1ms after is not)', () => {
    expect(isMemberTimeEligible(chirag, new Date('2026-12-03T17:59:59.999+05:30'))).toBe(true);
    expect(isMemberTimeEligible(chirag, new Date('2026-12-03T18:00:00.000+05:30'))).toBe(true);
    expect(isMemberTimeEligible(chirag, new Date('2026-12-03T18:00:00.001+05:30'))).toBe(false);
  });

  it('filters eligible members correctly across Day 1, Day 3 overlap, and Day 4', () => {
    // Day 1 13:30: Diya not joined yet
    expect(
      getEligibleMembers(DEMO_MEMBERS, new Date('2026-12-01T13:30:00+05:30')).map((m) => m.id)
    ).toEqual(['mem_01_aarav', 'mem_02_bhavna', 'mem_03_chirag']);

    // Day 3 13:30: Diya joined (10:00) AND Chirag not left yet (18:00)
    expect(
      getEligibleMembers(DEMO_MEMBERS, new Date('2026-12-03T13:30:00+05:30')).map((m) => m.id)
    ).toEqual(['mem_01_aarav', 'mem_02_bhavna', 'mem_03_chirag', 'mem_04_diya']);

    // Day 4 10:00: Chirag already left
    expect(
      getEligibleMembers(DEMO_MEMBERS, new Date('2026-12-04T10:00:00+05:30')).map((m) => m.id)
    ).toEqual(['mem_01_aarav', 'mem_02_bhavna', 'mem_04_diya']);
  });

  it('blocks a Member from including a late joiner or early leaver on a non-upfront expense', () => {
    // Member tries to include Diya on Day 2 (before Diya's Day 3 join)
    expectFinanceError(
      () =>
        resolveExpenseSplits({
          amountMinor: 100000,
          expenseAt: new Date('2026-12-02T12:00:00+05:30'),
          paidByMemberId: 'mem_02_bhavna',
          splitType: 'EQUAL',
          isUpfront: false,
          actorRole: 'MEMBER',
          members: DEMO_MEMBERS,
          participantIds: ['mem_01_aarav', 'mem_02_bhavna', 'mem_04_diya'],
        }),
      'FORBIDDEN_OVERRIDE'
    );

    // Member tries to include Chirag on Day 4 (after Chirag's Day 3 exit)
    expectFinanceError(
      () =>
        resolveExpenseSplits({
          amountMinor: 100000,
          expenseAt: new Date('2026-12-04T12:00:00+05:30'),
          paidByMemberId: 'mem_02_bhavna',
          splitType: 'EQUAL',
          isUpfront: false,
          actorRole: 'MEMBER',
          members: DEMO_MEMBERS,
          participantIds: ['mem_02_bhavna', 'mem_03_chirag'],
        }),
      'FORBIDDEN_OVERRIDE'
    );
  });

  it('allows Admin override to include ineligible members (flagged isOverride=true) and exclude eligible ones', () => {
    // Admin includes Diya (ineligible on Day 2) and excludes Chirag (eligible on Day 2)
    // Arithmetic: 90000 / 3 = 30000 each
    const splits = resolveExpenseSplits({
      amountMinor: 90000,
      expenseAt: new Date('2026-12-02T12:00:00+05:30'),
      paidByMemberId: 'mem_01_aarav',
      splitType: 'EQUAL',
      isUpfront: false,
      actorRole: 'ADMIN',
      members: DEMO_MEMBERS,
      participantIds: ['mem_01_aarav', 'mem_02_bhavna', 'mem_04_diya'],
    });
    expect(splits).toEqual([
      { memberId: 'mem_01_aarav', shareMinor: 30000, isOverride: false },
      { memberId: 'mem_02_bhavna', shareMinor: 30000, isOverride: false },
      { memberId: 'mem_04_diya', shareMinor: 30000, isOverride: true },
    ]);
  });

  it('allows upfront fixed bookings to include late joiners without setting isOverride', () => {
    // Arithmetic: 1200000 / 4 = 300000 each
    const splits = resolveExpenseSplits({
      amountMinor: 1200000,
      expenseAt: new Date('2026-12-01T09:00:00+05:30'),
      paidByMemberId: 'mem_01_aarav',
      splitType: 'EQUAL',
      isUpfront: true,
      actorRole: 'MEMBER',
      members: DEMO_MEMBERS,
      participantIds: ['mem_01_aarav', 'mem_02_bhavna', 'mem_03_chirag', 'mem_04_diya'],
    });
    expect(splits).toEqual([
      { memberId: 'mem_01_aarav', shareMinor: 300000, isOverride: false },
      { memberId: 'mem_02_bhavna', shareMinor: 300000, isOverride: false },
      { memberId: 'mem_03_chirag', shareMinor: 300000, isOverride: false },
      { memberId: 'mem_04_diya', shareMinor: 300000, isOverride: false },
    ]);
  });

  it('rejects ineligible payer when submitted by Member, allows when submitted by Admin', () => {
    expectFinanceError(
      () =>
        resolveExpenseSplits({
          amountMinor: 50000,
          expenseAt: new Date('2026-12-01T12:00:00+05:30'),
          paidByMemberId: 'mem_04_diya', // not joined yet
          splitType: 'EQUAL',
          isUpfront: false,
          actorRole: 'MEMBER',
          members: DEMO_MEMBERS,
          participantIds: ['mem_01_aarav', 'mem_02_bhavna'],
        }),
      'INELIGIBLE_PAYER'
    );

    const adminAllowed = resolveExpenseSplits({
      amountMinor: 50000,
      expenseAt: new Date('2026-12-01T12:00:00+05:30'),
      paidByMemberId: 'mem_04_diya',
      splitType: 'EQUAL',
      isUpfront: false,
      actorRole: 'ADMIN',
      members: DEMO_MEMBERS,
      participantIds: ['mem_01_aarav', 'mem_02_bhavna'],
    });
    expect(adminAllowed).toEqual([
      { memberId: 'mem_01_aarav', shareMinor: 25000, isOverride: false },
      { memberId: 'mem_02_bhavna', shareMinor: 25000, isOverride: false },
    ]);
  });
});

describe('4. Balances & Edge-Case Scenarios (S5.3, S5.4, S5.6, Multi-Payer, Single-Member)', () => {
  it('excludes payer own share from what they are owed (S5.4)', () => {
    // Aarav pays 100000 split equally across Aarav (33334), Bhavna (33333), Chirag (33333)
    // Aarav net = 100000 - 33334 = +66666 (NOT +100000)
    const exp: ExpenseInput = {
      id: 'e1',
      title: 'Lunch',
      amountMinor: 100000,
      category: 'food',
      expenseAt: new Date('2026-12-01T13:30:00+05:30'),
      paidByMemberId: 'mem_01_aarav',
      splitType: 'EQUAL',
      isUpfront: false,
      splits: [
        { memberId: 'mem_01_aarav', shareMinor: 33334, isOverride: false },
        { memberId: 'mem_02_bhavna', shareMinor: 33333, isOverride: false },
        { memberId: 'mem_03_chirag', shareMinor: 33333, isOverride: false },
      ],
    };
    const balances = computeBalances(DEMO_MEMBERS.slice(0, 3), [exp]);
    expect(balances).toEqual([
      { memberId: 'mem_01_aarav', name: 'Aarav', paidMinor: 100000, consumedMinor: 33334, netMinor: 66666 },
      { memberId: 'mem_02_bhavna', name: 'Bhavna', paidMinor: 0, consumedMinor: 33333, netMinor: -33333 },
      { memberId: 'mem_03_chirag', name: 'Chirag', paidMinor: 0, consumedMinor: 33333, netMinor: -33333 },
    ]);
  });

  it('handles payer NOT in their own split and leaves non-participants unaffected (S5.3)', () => {
    // Aarav pays 150000 solely for Bhavna; Chirag unaffected (0)
    const exp: ExpenseInput = {
      id: 'e_ticket',
      title: 'Train ticket for Bhavna',
      amountMinor: 150000,
      category: 'transport',
      expenseAt: new Date('2026-12-02T10:00:00+05:30'),
      paidByMemberId: 'mem_01_aarav',
      splitType: 'EXACT',
      isUpfront: false,
      splits: [{ memberId: 'mem_02_bhavna', shareMinor: 150000, isOverride: false }],
    };
    const balances = computeBalances(DEMO_MEMBERS.slice(0, 3), [exp]);
    expect(balances).toEqual([
      { memberId: 'mem_01_aarav', name: 'Aarav', paidMinor: 150000, consumedMinor: 0, netMinor: 150000 },
      { memberId: 'mem_03_chirag', name: 'Chirag', paidMinor: 0, consumedMinor: 0, netMinor: 0 },
      { memberId: 'mem_02_bhavna', name: 'Bhavna', paidMinor: 0, consumedMinor: 150000, netMinor: -150000 },
    ]);
    expect(simplifyDebts(balances)).toEqual([
      { fromMemberId: 'mem_02_bhavna', toMemberId: 'mem_01_aarav', amountMinor: 150000 },
    ]);
  });

  it('handles single-member trip cleanly with zero transfers', () => {
    const solo = [DEMO_MEMBERS[0]];
    const exp: ExpenseInput = {
      id: 'e_solo',
      title: 'Hotel',
      amountMinor: 50000,
      category: 'stay',
      expenseAt: new Date('2026-12-01T10:00:00+05:30'),
      paidByMemberId: 'mem_01_aarav',
      splitType: 'EQUAL',
      isUpfront: false,
      splits: [{ memberId: 'mem_01_aarav', shareMinor: 50000, isOverride: false }],
    };
    const balances = computeBalances(solo, [exp]);
    expect(balances).toEqual([
      { memberId: 'mem_01_aarav', name: 'Aarav', paidMinor: 50000, consumedMinor: 50000, netMinor: 0 },
    ]);
    expect(simplifyDebts(balances)).toEqual([]);
  });

  it('handles multi-payer scenarios accurately', () => {
    // Exp 1: A pays 12000 split 3 ways (4000 each)
    // Exp 2: B pays 9000 split 3 ways (3000 each)
    // Exp 3: C pays 3000 split 3 ways (1000 each)
    // Consumed each: 4000 + 3000 + 1000 = 8000
    // Nets: A = 12000 - 8000 = +4000, B = 9000 - 8000 = +1000, C = 3000 - 8000 = -5000
    const three = DEMO_MEMBERS.slice(0, 3);
    const expenses: ExpenseInput[] = [
      {
        id: 'e1', title: 'E1', amountMinor: 12000, category: 'stay',
        expenseAt: new Date('2026-12-01T10:00:00+05:30'), paidByMemberId: 'mem_01_aarav',
        splitType: 'EQUAL', isUpfront: false,
        splits: [
          { memberId: 'mem_01_aarav', shareMinor: 4000, isOverride: false },
          { memberId: 'mem_02_bhavna', shareMinor: 4000, isOverride: false },
          { memberId: 'mem_03_chirag', shareMinor: 4000, isOverride: false },
        ],
      },
      {
        id: 'e2', title: 'E2', amountMinor: 9000, category: 'food',
        expenseAt: new Date('2026-12-01T14:00:00+05:30'), paidByMemberId: 'mem_02_bhavna',
        splitType: 'EQUAL', isUpfront: false,
        splits: [
          { memberId: 'mem_01_aarav', shareMinor: 3000, isOverride: false },
          { memberId: 'mem_02_bhavna', shareMinor: 3000, isOverride: false },
          { memberId: 'mem_03_chirag', shareMinor: 3000, isOverride: false },
        ],
      },
      {
        id: 'e3', title: 'E3', amountMinor: 3000, category: 'transport',
        expenseAt: new Date('2026-12-01T18:00:00+05:30'), paidByMemberId: 'mem_03_chirag',
        splitType: 'EQUAL', isUpfront: false,
        splits: [
          { memberId: 'mem_01_aarav', shareMinor: 1000, isOverride: false },
          { memberId: 'mem_02_bhavna', shareMinor: 1000, isOverride: false },
          { memberId: 'mem_03_chirag', shareMinor: 1000, isOverride: false },
        ],
      },
    ];
    const balances = computeBalances(three, expenses);
    expect(balances.map((b) => [b.memberId, b.netMinor])).toEqual([
      ['mem_01_aarav', 4000],
      ['mem_02_bhavna', 1000],
      ['mem_03_chirag', -5000],
    ]);
    expect(simplifyDebts(balances)).toEqual([
      { fromMemberId: 'mem_03_chirag', toMemberId: 'mem_01_aarav', amountMinor: 4000 },
      { fromMemberId: 'mem_03_chirag', toMemberId: 'mem_02_bhavna', amountMinor: 1000 },
    ]);
  });

  it('cancels balanced circular debt A->B->C->A to 0 transactions (S5.6)', () => {
    // A pays 150000 for B; B pays 150000 for C; C pays 150000 for A -> all nets 0
    const three = DEMO_MEMBERS.slice(0, 3);
    const expenses: ExpenseInput[] = [
      {
        id: 'c1', title: 'A for B', amountMinor: 150000, category: 'transport',
        expenseAt: new Date('2026-12-02T10:00:00+05:30'), paidByMemberId: 'mem_01_aarav',
        splitType: 'EXACT', isUpfront: false,
        splits: [{ memberId: 'mem_02_bhavna', shareMinor: 150000, isOverride: false }],
      },
      {
        id: 'c2', title: 'B for C', amountMinor: 150000, category: 'activities',
        expenseAt: new Date('2026-12-02T14:00:00+05:30'), paidByMemberId: 'mem_02_bhavna',
        splitType: 'EXACT', isUpfront: false,
        splits: [{ memberId: 'mem_03_chirag', shareMinor: 150000, isOverride: false }],
      },
      {
        id: 'c3', title: 'C for A', amountMinor: 150000, category: 'shopping',
        expenseAt: new Date('2026-12-02T18:00:00+05:30'), paidByMemberId: 'mem_03_chirag',
        splitType: 'EXACT', isUpfront: false,
        splits: [{ memberId: 'mem_01_aarav', shareMinor: 150000, isOverride: false }],
      },
    ];
    const balances = computeBalances(three, expenses);
    expect(balances.every((b) => b.netMinor === 0)).toBe(true);
    expect(simplifyDebts(balances)).toEqual([]);
  });

  it('simplifies unbalanced circular debt A->B (500), B->C (300), C->A (300) to 1 transfer (S5.6)', () => {
    // Nets: A = 50000 - 30000 = +20000; B = 30000 - 50000 = -20000; C = 30000 - 30000 = 0
    const transfers = simplifyDebts([
      { memberId: 'A', netMinor: 20000 },
      { memberId: 'B', netMinor: -20000 },
      { memberId: 'C', netMinor: 0 },
    ]);
    expect(transfers).toEqual([
      { fromMemberId: 'B', toMemberId: 'A', amountMinor: 20000 },
    ]);
  });
});

describe('5. Exact DP Debt Simplification & Large-Group Greedy Fallback (Section 4.5.5)', () => {
  it('finds true minimum 4 transactions via zero-sum subset DP where naive greedy emits 5', () => {
    // Sum check: +1000 + 600 + 400 = +2000; -700 - 700 - 600 = -2000 (net 0)
    // Optimal partition into 2 disjoint zero-sum subsets:
    //   Subset 1: {m2: +600, m6: -600} -> 1 transfer (m6 -> m2: 600)
    //   Subset 2: {m1: +1000, m3: +400, m4: -700, m5: -700} -> 3 transfers
    // Total = 6 - 2 = 4 transfers (provably minimum).
    const input = [
      { memberId: 'm1', netMinor: 1000 },
      { memberId: 'm2', netMinor: 600 },
      { memberId: 'm3', netMinor: 400 },
      { memberId: 'm4', netMinor: -700 },
      { memberId: 'm5', netMinor: -700 },
      { memberId: 'm6', netMinor: -600 },
    ];
    const transfers = simplifyDebts(input);
    expect(transfers).toHaveLength(4);
    expect(transfers).toEqual([
      { fromMemberId: 'm4', toMemberId: 'm1', amountMinor: 700 },
      { fromMemberId: 'm5', toMemberId: 'm1', amountMinor: 300 },
      { fromMemberId: 'm5', toMemberId: 'm3', amountMinor: 400 },
      { fromMemberId: 'm6', toMemberId: 'm2', amountMinor: 600 },
    ]);

    // Verify order-invariance: reversed input produces identical output
    expect(simplifyDebts([...input].reverse())).toEqual(transfers);
  });

  it('handles large group (M = 16 > 12) deterministically via greedy fallback', () => {
    // 8 creditors: +1000..+8000 -> sum = +36000
    // 8 debtors: -500,-1500,-2500,-3500,-4500,-5500,-6500,-11500 -> sum = -36000
    const large = [
      { memberId: 'c01', netMinor: 1000 },
      { memberId: 'c02', netMinor: 2000 },
      { memberId: 'c03', netMinor: 3000 },
      { memberId: 'c04', netMinor: 4000 },
      { memberId: 'c05', netMinor: 5000 },
      { memberId: 'c06', netMinor: 6000 },
      { memberId: 'c07', netMinor: 7000 },
      { memberId: 'c08', netMinor: 8000 },
      { memberId: 'd01', netMinor: -500 },
      { memberId: 'd02', netMinor: -1500 },
      { memberId: 'd03', netMinor: -2500 },
      { memberId: 'd04', netMinor: -3500 },
      { memberId: 'd05', netMinor: -4500 },
      { memberId: 'd06', netMinor: -5500 },
      { memberId: 'd07', netMinor: -6500 },
      { memberId: 'd08', netMinor: -11500 },
    ];
    const transfers = simplifyDebts(large);
    expect(transfers.length).toBeLessThanOrEqual(15);

    // Apply all transfers and assert every member lands at exactly 0
    const after = new Map(large.map((m) => [m.memberId, m.netMinor]));
    for (const t of transfers) {
      after.set(t.fromMemberId, (after.get(t.fromMemberId) ?? 0) + t.amountMinor);
      after.set(t.toMemberId, (after.get(t.toMemberId) ?? 0) - t.amountMinor);
    }
    for (const val of after.values()) {
      expect(val).toBe(0);
    }
    // Determinism across reversed input
    expect(simplifyDebts([...large].reverse())).toEqual(transfers);
  });
});

describe('6. Full Hand-Verified GOA2026 Demo Trip End-to-End Analytics & Settlement (SPEC §13)', () => {
  const demoExpenses: ExpenseInput[] = [
    {
      id: 'exp_01', title: 'Beachfront Villa Advance', amountMinor: 1200000, category: 'stay',
      expenseAt: new Date('2026-12-01T09:00:00+05:30'), paidByMemberId: 'mem_01_aarav',
      splitType: 'EQUAL', isUpfront: true,
      splits: [
        { memberId: 'mem_01_aarav', shareMinor: 300000, isOverride: false },
        { memberId: 'mem_02_bhavna', shareMinor: 300000, isOverride: false },
        { memberId: 'mem_03_chirag', shareMinor: 300000, isOverride: false },
        { memberId: 'mem_04_diya', shareMinor: 300000, isOverride: false },
      ],
    },
    {
      id: 'exp_02', title: 'Ratnagiri Coastal Lunch', amountMinor: 100000, category: 'food',
      expenseAt: new Date('2026-12-01T13:30:00+05:30'), paidByMemberId: 'mem_01_aarav',
      splitType: 'EQUAL', isUpfront: false,
      splits: [
        { memberId: 'mem_01_aarav', shareMinor: 33334, isOverride: false },
        { memberId: 'mem_02_bhavna', shareMinor: 33333, isOverride: false },
        { memberId: 'mem_03_chirag', shareMinor: 33333, isOverride: false },
      ],
    },
    {
      id: 'exp_03', title: 'Scooter Deposit (Bhavna)', amountMinor: 150000, category: 'transport',
      expenseAt: new Date('2026-12-02T10:00:00+05:30'), paidByMemberId: 'mem_01_aarav',
      splitType: 'EXACT', isUpfront: false,
      splits: [{ memberId: 'mem_02_bhavna', shareMinor: 150000, isOverride: false }],
    },
    {
      id: 'exp_04', title: 'Scuba Slot (Chirag)', amountMinor: 150000, category: 'activities',
      expenseAt: new Date('2026-12-02T14:00:00+05:30'), paidByMemberId: 'mem_02_bhavna',
      splitType: 'EXACT', isUpfront: false,
      splits: [{ memberId: 'mem_03_chirag', shareMinor: 150000, isOverride: false }],
    },
    {
      id: 'exp_05', title: 'Souvenirs (Aarav)', amountMinor: 150000, category: 'shopping',
      expenseAt: new Date('2026-12-02T18:00:00+05:30'), paidByMemberId: 'mem_03_chirag',
      splitType: 'EXACT', isUpfront: false,
      splits: [{ memberId: 'mem_01_aarav', shareMinor: 150000, isOverride: false }],
    },
    {
      id: 'exp_06', title: 'Panaji Seafood Welcome Feast', amountMinor: 240000, category: 'food',
      expenseAt: new Date('2026-12-03T13:30:00+05:30'), paidByMemberId: 'mem_02_bhavna',
      splitType: 'EXACT', isUpfront: false,
      splits: [
        { memberId: 'mem_01_aarav', shareMinor: 65000, isOverride: false },
        { memberId: 'mem_02_bhavna', shareMinor: 55000, isOverride: false },
        { memberId: 'mem_03_chirag', shareMinor: 60000, isOverride: false },
        { memberId: 'mem_04_diya', shareMinor: 60000, isOverride: false },
      ],
    },
    {
      id: 'exp_07', title: 'South Goa Scooter Rental', amountMinor: 200000, category: 'transport',
      expenseAt: new Date('2026-12-03T20:30:00+05:30'), paidByMemberId: 'mem_04_diya',
      splitType: 'EQUAL', isUpfront: false,
      splits: [
        { memberId: 'mem_01_aarav', shareMinor: 66667, isOverride: false },
        { memberId: 'mem_02_bhavna', shareMinor: 66667, isOverride: false },
        { memberId: 'mem_04_diya', shareMinor: 66666, isOverride: false },
      ],
    },
    {
      id: 'exp_08', title: 'Palolem Kayaking', amountMinor: 120000, category: 'activities',
      expenseAt: new Date('2026-12-04T10:00:00+05:30'), paidByMemberId: 'mem_04_diya',
      splitType: 'EQUAL', isUpfront: false,
      splits: [
        { memberId: 'mem_02_bhavna', shareMinor: 60000, isOverride: false },
        { memberId: 'mem_04_diya', shareMinor: 60000, isOverride: false },
      ],
    },
  ];

  it('produces exact hand-verified totals, balances, categories, daily trend, and 3-tx settlement', () => {
    const summary = computeTripSummary({
      members: DEMO_MEMBERS,
      expenses: demoExpenses,
      startDate: '2026-12-01',
      endDate: '2026-12-04',
      timezone: 'Asia/Kolkata',
    });

    // Total cost = 1200000+100000+150000+150000+150000+240000+200000+120000 = 2310000 (₹23,100.00)
    // Average per member = 2310000 / 4 = 577500 (₹5,775.00)
    expect(summary.totalCostMinor).toBe(2310000);
    expect(summary.averagePerMemberMinor).toBe(577500);

    // Balances sorted by netMinor DESC, memberId ASC:
    // Aarav:  paid 1450000 - consumed 615001 = +834999
    // Diya:   paid  320000 - consumed 486666 = -166666
    // Bhavna: paid  390000 - consumed 665000 = -275000
    // Chirag: paid  150000 - consumed 543333 = -393333
    expect(summary.balances).toEqual([
      { memberId: 'mem_01_aarav', name: 'Aarav', paidMinor: 1450000, consumedMinor: 615001, netMinor: 834999 },
      { memberId: 'mem_04_diya', name: 'Diya', paidMinor: 320000, consumedMinor: 486666, netMinor: -166666 },
      { memberId: 'mem_02_bhavna', name: 'Bhavna', paidMinor: 390000, consumedMinor: 665000, netMinor: -275000 },
      { memberId: 'mem_03_chirag', name: 'Chirag', paidMinor: 150000, consumedMinor: 543333, netMinor: -393333 },
    ]);

    // Settlement plan (sorted by fromMemberId ASC):
    // 275000 + 393333 + 166666 = 834999
    expect(summary.settlements).toEqual([
      { fromMemberId: 'mem_02_bhavna', toMemberId: 'mem_01_aarav', amountMinor: 275000 },
      { fromMemberId: 'mem_03_chirag', toMemberId: 'mem_01_aarav', amountMinor: 393333 },
      { fromMemberId: 'mem_04_diya', toMemberId: 'mem_01_aarav', amountMinor: 166666 },
    ]);

    // Category breakdown sorted by totalMinor DESC, category ASC:
    expect(summary.categoryBreakdown).toEqual([
      { category: 'stay', totalMinor: 1200000, count: 1, percentage: 51.95 },
      { category: 'transport', totalMinor: 350000, count: 2, percentage: 15.15 },
      { category: 'food', totalMinor: 340000, count: 2, percentage: 14.72 },
      { category: 'activities', totalMinor: 270000, count: 2, percentage: 11.69 },
      { category: 'shopping', totalMinor: 150000, count: 1, percentage: 6.49 },
      { category: 'other', totalMinor: 0, count: 0, percentage: 0 },
    ]);

    // Day-wise spending trend in Asia/Kolkata:
    expect(summary.dailyTrend).toEqual([
      { date: '2026-12-01', totalMinor: 1300000, onTripMinor: 100000, count: 2 },
      { date: '2026-12-02', totalMinor: 450000, onTripMinor: 450000, count: 3 },
      { date: '2026-12-03', totalMinor: 440000, onTripMinor: 440000, count: 2 },
      { date: '2026-12-04', totalMinor: 120000, onTripMinor: 120000, count: 1 },
    ]);
  });

  it('groups daily spend by trip timezone rather than UTC date', () => {
    // 2026-12-01T20:00:00Z === 2026-12-02T01:30:00+05:30 (IST) -> must land on 2026-12-02
    const lateNightIst: ExpenseInput = {
      id: 'exp_tz',
      title: 'Midnight chai',
      amountMinor: 20000,
      category: 'food',
      expenseAt: new Date('2026-12-01T20:00:00.000Z'),
      paidByMemberId: 'mem_01_aarav',
      splitType: 'EQUAL',
      isUpfront: false,
      splits: [{ memberId: 'mem_01_aarav', shareMinor: 20000, isOverride: false }],
    };
    const summary = computeTripSummary({
      members: [DEMO_MEMBERS[0]],
      expenses: [lateNightIst],
      startDate: '2026-12-01',
      endDate: '2026-12-02',
      timezone: 'Asia/Kolkata',
    });
    expect(summary.dailyTrend).toEqual([
      { date: '2026-12-01', totalMinor: 0, onTripMinor: 0, count: 0 },
      { date: '2026-12-02', totalMinor: 20000, onTripMinor: 20000, count: 1 },
    ]);
  });
});

describe('7. Property-Style Invariants (100 Seeded Randomized Trials)', () => {
  it('holds all conservation, settlement, bound, and determinism invariants across 100 trials', () => {
    const rng = createRng(20261207);

    for (let trial = 0; trial < 100; trial++) {
      // Mix small groups (M <= 12, exact DP) and large groups (13..18, greedy fallback)
      const memberCount = trial < 80 ? 2 + Math.floor(rng() * 10) : 13 + Math.floor(rng() * 6);
      const members: MemberInput[] = Array.from({ length: memberCount }, (_, idx) => ({
        id: `m_${String(idx).padStart(2, '0')}`,
        name: `User ${idx}`,
        role: idx === 0 ? 'ADMIN' : 'MEMBER',
        joinedAt: new Date('2026-12-01T00:00:00Z'),
        leftAt: null,
      }));

      const expenseCount = 1 + Math.floor(rng() * 20);
      const expenses: ExpenseInput[] = [];

      for (let e = 0; e < expenseCount; e++) {
        const payer = members[Math.floor(rng() * memberCount)];
        const participantCount = 1 + Math.floor(rng() * memberCount);
        const shuffled = [...members].sort(() => rng() - 0.5);
        const chosenIds = shuffled.slice(0, participantCount).map((m) => m.id);

        // Ensure amountMinor >= participantCount so equal split is always valid
        const amountMinor = participantCount + Math.floor(rng() * 500000);
        const splits = calculateEqualSplit(amountMinor, chosenIds).map((s) => ({
          ...s,
          isOverride: false,
        }));

        // Invariant 1: Sum of split shares ALWAYS equals expense total exactly
        const splitSum = splits.reduce((acc, s) => acc + s.shareMinor, 0);
        expect(splitSum).toBe(amountMinor);

        expenses.push({
          id: `e_${trial}_${e}`,
          title: `Expense ${e}`,
          amountMinor,
          category: 'food',
          expenseAt: new Date('2026-12-02T12:00:00Z'),
          paidByMemberId: payer.id,
          splitType: 'EQUAL',
          isUpfront: false,
          splits,
        });
      }

      const balances = computeBalances(members, expenses);
      const totalExpense = expenses.reduce((acc, ex) => acc + ex.amountMinor, 0);

      // Invariant 2: Total paid === total consumed === total expenses, and sum(net) === 0
      const totalPaid = balances.reduce((acc, b) => acc + b.paidMinor, 0);
      const totalConsumed = balances.reduce((acc, b) => acc + b.consumedMinor, 0);
      const totalNet = balances.reduce((acc, b) => acc + b.netMinor, 0);
      expect(totalPaid).toBe(totalExpense);
      expect(totalConsumed).toBe(totalExpense);
      expect(totalNet).toBe(0);

      const settlements = simplifyDebts(balances);
      const nonZeroCount = balances.filter((b) => b.netMinor !== 0).length;

      // Invariant 3: Transaction count never exceeds max(0, nonZeroCount - 1)
      expect(settlements.length).toBeLessThanOrEqual(Math.max(0, nonZeroCount - 1));

      // Invariant 4: Applying settlement brings every single balance to exactly 0
      const ledger = new Map(balances.map((b) => [b.memberId, b.netMinor]));
      for (const tx of settlements) {
        expect(tx.amountMinor).toBeGreaterThan(0);
        expect(tx.fromMemberId).not.toBe(tx.toMemberId);
        ledger.set(tx.fromMemberId, (ledger.get(tx.fromMemberId) ?? 0) + tx.amountMinor);
        ledger.set(tx.toMemberId, (ledger.get(tx.toMemberId) ?? 0) - tx.amountMinor);
      }
      for (const remaining of ledger.values()) {
        expect(remaining).toBe(0);
      }

      // Invariant 5: Output is deterministic across repeated runs & shuffled input order
      const reversedSettlements = simplifyDebts([...balances].reverse());
      expect(reversedSettlements).toEqual(settlements);
    }
  });
});
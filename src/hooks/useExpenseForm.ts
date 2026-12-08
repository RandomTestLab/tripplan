"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  isoToZonedDateAndTime,
  zonedDateAndTimeToIso,
} from "@/lib/client/datetime";
import type { ExpenseRecord, MemberRecord } from "@/lib/client/types";
import {
  calculateEqualSplit,
  isMemberTimeEligible,
  parseMajorToMinor,
} from "@/lib/finance/engine";
import {
  CURRENCY_META,
  type CurrencyCode,
  type ExpenseCategory,
  type MemberInput,
  type SplitType,
} from "@/lib/finance/types";

export interface ExpenseSheetSubmitPayload {
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseAt: string;
  paidByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  notes: string;
  participantIds?: string[];
  exactSplits?: Array<{ memberId: string; shareMinor: number }>;
  expectedVersion?: number;
}

function minorToEditableInput(minor: number, currency: CurrencyCode): string {
  const { decimals } = CURRENCY_META[currency];
  if (decimals === 0) return String(minor);
  const divisor = 10 ** decimals;
  const intPart = Math.floor(minor / divisor);
  const fracPart = String(minor - intPart * divisor).padStart(decimals, "0");
  return `${intPart}.${fracPart}`;
}

interface UseExpenseFormParams {
  open: boolean;
  currency: CurrencyCode;
  timezone: string;
  members: MemberRecord[];
  currentMember: MemberRecord;
  editingExpense: ExpenseRecord | null;
  submitting: boolean;
  onSubmit: (payload: ExpenseSheetSubmitPayload) => Promise<void>;
}

/**
 * Manages expense form state, member eligibility, deterministic split previews, and validation.
 */
export function useExpenseForm({
  open,
  currency,
  timezone,
  members,
  currentMember,
  editingExpense,
  submitting,
  onSubmit,
}: UseExpenseFormParams) {
  const isAdmin = currentMember.role === "ADMIN";

  const [amountInput, setAmountInput] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [dateStr, setDateStr] = useState("");
  const [timeStr, setTimeStr] = useState("");
  const [timeEditedManually, setTimeEditedManually] = useState(false);
  const [showDateRow, setShowDateRow] = useState(false);
  const [isUpfront, setIsUpfront] = useState(false);
  const [paidByMemberId, setPaidByMemberId] = useState(currentMember.id);
  const [splitType, setSplitType] = useState<SplitType>("EQUAL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [overriddenIds, setOverriddenIds] = useState<string[]>([]);
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [outsideExpanded, setOutsideExpanded] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const memberInputs: MemberInput[] = useMemo(
    () =>
      members.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        joinedAt: new Date(m.joinedAt),
        leftAt: m.leftAt ? new Date(m.leftAt) : null,
      })),
    [members]
  );

  const memberById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  // Initialize form when modal opens or editingExpense updates (e.g. after 409 refresh).
  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    setOutsideExpanded(false);

    if (editingExpense) {
      const zoned = isoToZonedDateAndTime(editingExpense.expenseAt, timezone);
      setAmountInput(
        minorToEditableInput(editingExpense.amountMinor, currency)
      );
      setTitle(editingExpense.title);
      setCategory(editingExpense.category);
      setDateStr(zoned.date);
      setTimeStr(zoned.time);
      setTimeEditedManually(true);
      setShowDateRow(true);
      setIsUpfront(editingExpense.isUpfront);
      setPaidByMemberId(editingExpense.paidByMemberId);
      setSplitType(editingExpense.splitType);
      setNotes(editingExpense.notes);

      const splitIds = editingExpense.splits.map((s) => s.memberId);
      const ovIds = editingExpense.splits
        .filter((s) => s.isOverride)
        .map((s) => s.memberId);
      setSelectedIds(splitIds);
      setOverriddenIds(ovIds);
      if (ovIds.length > 0) setOutsideExpanded(true);

      const nextExact: Record<string, string> = {};
      for (const s of editingExpense.splits) {
        nextExact[s.memberId] = minorToEditableInput(s.shareMinor, currency);
      }
      setExactInputs(nextExact);
    } else {
      const now = new Date();
      const zoned = isoToZonedDateAndTime(now, timezone);
      const initialEligible = memberInputs
        .filter((m) => isMemberTimeEligible(m, now))
        .map((m) => m.id);

      setAmountInput("");
      setTitle("");
      setCategory("food");
      setDateStr(zoned.date);
      setTimeStr(zoned.time);
      setTimeEditedManually(false);
      setShowDateRow(false);
      setIsUpfront(false);
      setPaidByMemberId(
        initialEligible.includes(currentMember.id)
          ? currentMember.id
          : (initialEligible[0] ?? currentMember.id)
      );
      setSplitType("EQUAL");
      setSelectedIds(initialEligible);
      setOverriddenIds([]);
      setExactInputs({});
      setNotes("");
    }
  }, [open, editingExpense, currency, timezone, currentMember.id, memberInputs]);

  const expenseAtIso = useMemo(() => {
    return (
      zonedDateAndTimeToIso(dateStr, timeStr, timezone) ??
      new Date().toISOString()
    );
  }, [dateStr, timeStr, timezone]);

  const expenseAtDate = useMemo(() => new Date(expenseAtIso), [expenseAtIso]);

  const { eligibleMembers, ineligibleMembers } = useMemo(() => {
    if (isUpfront) {
      return {
        eligibleMembers: members,
        ineligibleMembers: [] as MemberRecord[],
      };
    }
    const eligible: MemberRecord[] = [];
    const ineligible: MemberRecord[] = [];
    for (let i = 0; i < members.length; i++) {
      if (isMemberTimeEligible(memberInputs[i], expenseAtDate)) {
        eligible.push(members[i]);
      } else {
        ineligible.push(members[i]);
      }
    }
    return { eligibleMembers: eligible, ineligibleMembers: ineligible };
  }, [isUpfront, members, memberInputs, expenseAtDate]);

  const handleDateOrTimeChange = useCallback(
    (nextDate: string, nextTime: string, manualTime: boolean) => {
      setDateStr(nextDate);
      setTimeStr(nextTime);
      if (manualTime) setTimeEditedManually(true);

      const nextIso = zonedDateAndTimeToIso(nextDate, nextTime, timezone);
      if (!nextIso || isUpfront) return;
      const nextAt = new Date(nextIso);
      const nextEligibleSet = new Set(
        memberInputs
          .filter((m) => isMemberTimeEligible(m, nextAt))
          .map((m) => m.id)
      );
      const overrideSet = new Set(overriddenIds);

      setSelectedIds((prev) => {
        const kept = prev.filter(
          (id) => nextEligibleSet.has(id) || overrideSet.has(id)
        );
        if (!editingExpense) {
          for (const id of nextEligibleSet) {
            if (!kept.includes(id)) kept.push(id);
          }
        }
        return kept;
      });
      setOverriddenIds((prev) => prev.filter((id) => !nextEligibleSet.has(id)));
    },
    [editingExpense, isUpfront, memberInputs, overriddenIds, timezone]
  );

  const parsedAmountMinor = useMemo(() => {
    if (!amountInput.trim()) return null;
    try {
      return parseMajorToMinor(amountInput, currency);
    } catch {
      return null;
    }
  }, [amountInput, currency]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const overriddenIdSet = useMemo(
    () => new Set(overriddenIds),
    [overriddenIds]
  );

  const activeParticipantIds = useMemo(() => {
    const eligibleIdSet = new Set(eligibleMembers.map((m) => m.id));
    return selectedIds.filter(
      (id) => eligibleIdSet.has(id) || (!isUpfront && overriddenIdSet.has(id))
    );
  }, [eligibleMembers, isUpfront, overriddenIdSet, selectedIds]);

  const equalPreviewMap = useMemo(() => {
    const map = new Map<string, number>();
    if (
      splitType !== "EQUAL" ||
      parsedAmountMinor === null ||
      activeParticipantIds.length === 0 ||
      parsedAmountMinor < activeParticipantIds.length
    ) {
      return map;
    }
    try {
      const shares = calculateEqualSplit(
        parsedAmountMinor,
        activeParticipantIds
      );
      for (const s of shares) {
        map.set(s.memberId, s.shareMinor);
      }
    } catch {
      // Preview ignored when partial input is invalid.
    }
    return map;
  }, [splitType, parsedAmountMinor, activeParticipantIds]);

  const exactComputation = useMemo(() => {
    const visibleMemberIds = [
      ...eligibleMembers.map((m) => m.id),
      ...(!isUpfront ? overriddenIds : []),
    ];
    const items: Array<{ memberId: string; shareMinor: number }> = [];
    let hasInputError = false;
    let allocated = 0;

    for (const id of visibleMemberIds) {
      const raw = (exactInputs[id] ?? "").trim();
      if (!raw || raw === "0" || raw === "0.0" || raw === "0.00") continue;
      try {
        const minor = parseMajorToMinor(raw, currency);
        items.push({ memberId: id, shareMinor: minor });
        allocated += minor;
      } catch {
        hasInputError = true;
      }
    }

    const expected = parsedAmountMinor ?? 0;
    const remainingMinor = expected - allocated;
    return {
      items,
      allocated,
      remainingMinor,
      hasInputError,
      isBalanced:
        !hasInputError &&
        parsedAmountMinor !== null &&
        items.length > 0 &&
        remainingMinor === 0,
    };
  }, [
    currency,
    eligibleMembers,
    exactInputs,
    isUpfront,
    overriddenIds,
    parsedAmountMinor,
  ]);

  const toggleEligibleMember = useCallback((memberId: string) => {
    setSelectedIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  }, []);

  const toggleOverrideMember = useCallback(
    (memberId: string) => {
      if (!isAdmin) return;
      setOverriddenIds((prev) => {
        const exists = prev.includes(memberId);
        if (exists) {
          setSelectedIds((s) => s.filter((id) => id !== memberId));
          return prev.filter((id) => id !== memberId);
        }
        setSelectedIds((s) => (s.includes(memberId) ? s : [...s, memberId]));
        return [...prev, memberId];
      });
    },
    [isAdmin]
  );

  const handleExactInputChange = useCallback(
    (memberId: string, value: string) => {
      setExactInputs((prev) => ({ ...prev, [memberId]: value }));
    },
    []
  );

  const handleSubmit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setLocalError(null);

      let amountMinor: number;
      try {
        amountMinor = parseMajorToMinor(amountInput, currency);
      } catch (err) {
        setLocalError(
          err instanceof Error ? err.message : "Enter a valid expense amount."
        );
        return;
      }

      const trimmedTitle = title.trim();
      if (!trimmedTitle) {
        setLocalError("Expense title is required.");
        return;
      }

      if (splitType === "EQUAL") {
        if (activeParticipantIds.length === 0) {
          setLocalError("Select at least one participant.");
          return;
        }
        if (amountMinor < activeParticipantIds.length) {
          setLocalError(
            "Amount is too small to split across the selected members."
          );
          return;
        }
        await onSubmit({
          title: trimmedTitle,
          amountMinor,
          category,
          expenseAt: expenseAtIso,
          paidByMemberId,
          splitType: "EQUAL",
          isUpfront,
          notes,
          participantIds: activeParticipantIds,
          expectedVersion: editingExpense?.version,
        });
      } else {
        if (!exactComputation.isBalanced) {
          setLocalError("Exact shares must sum to the expense total.");
          return;
        }
        await onSubmit({
          title: trimmedTitle,
          amountMinor,
          category,
          expenseAt: expenseAtIso,
          paidByMemberId,
          splitType: "EXACT",
          isUpfront,
          notes,
          exactSplits: exactComputation.items,
          expectedVersion: editingExpense?.version,
        });
      }
    },
    [
      activeParticipantIds,
      amountInput,
      category,
      currency,
      editingExpense?.version,
      exactComputation.isBalanced,
      exactComputation.items,
      expenseAtIso,
      isUpfront,
      notes,
      onSubmit,
      paidByMemberId,
      splitType,
      title,
    ]
  );

  const submitDisabled =
    submitting ||
    parsedAmountMinor === null ||
    !title.trim() ||
    (splitType === "EQUAL"
      ? activeParticipantIds.length === 0 ||
        parsedAmountMinor < activeParticipantIds.length
      : !exactComputation.isBalanced);

  return {
    isAdmin,
    amountInput,
    setAmountInput,
    title,
    setTitle,
    category,
    setCategory,
    dateStr,
    timeStr,
    timeEditedManually,
    showDateRow,
    setShowDateRow,
    isUpfront,
    setIsUpfront,
    paidByMemberId,
    setPaidByMemberId,
    splitType,
    setSplitType,
    notes,
    setNotes,
    outsideExpanded,
    setOutsideExpanded,
    localError,
    memberById,
    expenseAtDate,
    eligibleMembers,
    ineligibleMembers,
    selectedIdSet,
    overriddenIds,
    overriddenIdSet,
    exactInputs,
    equalPreviewMap,
    exactComputation,
    submitDisabled,
    handleDateOrTimeChange,
    toggleEligibleMember,
    toggleOverrideMember,
    handleExactInputChange,
    handleSubmit,
  };
}

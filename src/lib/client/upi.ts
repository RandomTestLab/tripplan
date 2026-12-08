import { buildUpiDeepLink, isValidUpiVpa } from "@/lib/export";

const STORAGE_PREFIX = "wl_upi_";

export function isValidUpiId(value: string): boolean {
  return isValidUpiVpa(value);
}

function getStorageKey(tripId: string): string {
  return `${STORAGE_PREFIX}${tripId}`;
}

/**
 * Reads saved member UPI IDs for a trip from localStorage (`wl_upi_<tripId>`).
 */
export function getTripUpiMap(tripId: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(getStorageKey(tripId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string> = {};
    for (const [memberId, upi] of Object.entries(parsed)) {
      if (typeof upi === "string" && isValidUpiId(upi)) {
        clean[memberId] = upi.trim();
      }
    }
    return clean;
  } catch {
    return {};
  }
}

/**
 * Saves (or clears when empty) a member's UPI ID for a trip in localStorage.
 */
export function setMemberUpiId(
  tripId: string,
  memberId: string,
  upiId: string
): Record<string, string> {
  const current = getTripUpiMap(tripId);
  const trimmed = upiId.trim();

  if (!trimmed) {
    delete current[memberId];
  } else {
    if (!isValidUpiId(trimmed)) {
      throw new Error("Enter a valid UPI ID (e.g. name@okaxis).");
    }
    current[memberId] = trimmed;
  }

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(getStorageKey(tripId), JSON.stringify(current));
    } catch {
      // Ignore storage quota / privacy mode restrictions cleanly.
    }
  }
  return current;
}

/**
 * Builds an INR `upi://pay` deep link only when `upiId` is a valid non-empty VPA.
 */
export function buildValidatedUpiLink(params: {
  upiId: string;
  payeeName: string;
  amountMinor: number;
  tripName: string;
}): string | null {
  return buildUpiDeepLink(params);
}

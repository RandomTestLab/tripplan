import crypto from "node:crypto";
import { nanoid } from "nanoid";

const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const AVATAR_COLORS = [
  "#4F46E5",
  "#0EA5E9",
  "#059669",
  "#D97706",
  "#EC4899",
  "#7C3AED",
  "#0D9488",
  "#E11D48",
];

export function createPrefixedId(
  prefix: "trip" | "mem" | "stop" | "leg" | "exp" | "spl"
): string {
  return `${prefix}_${nanoid(12)}`;
}

export function generateJoinCode(length = 7): string {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += JOIN_CODE_ALPHABET[bytes[i] % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

export function pickAvatarColor(index: number): string {
  return AVATAR_COLORS[Math.abs(index) % AVATAR_COLORS.length];
}

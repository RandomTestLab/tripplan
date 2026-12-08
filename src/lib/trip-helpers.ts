import crypto from "node:crypto";
import { nanoid } from "nanoid";
import { AVATAR_COLORS, JOIN_CODE_ALPHABET } from "@/lib/constants";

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

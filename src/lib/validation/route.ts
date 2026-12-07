import { z } from "zod";
import { ApiError } from "@/lib/http";

export const TRAVEL_MODES = [
  "car",
  "bus",
  "train",
  "flight",
  "bike",
  "walking",
] as const;

export type TravelMode = (typeof TRAVEL_MODES)[number];

const TRAVEL_MODE_SET = new Set<string>(TRAVEL_MODES);

export function assertValidTravelMode(mode: string): TravelMode {
  if (!TRAVEL_MODE_SET.has(mode)) {
    throw new ApiError(
      400,
      "INVALID_MODE",
      `Invalid travel mode "${mode}". Allowed modes: ${TRAVEL_MODES.join(", ")}.`,
      { travelMode: mode }
    );
  }
  return mode as TravelMode;
}

const optionalIsoOrNull = z
  .union([
    z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid ISO timestamp."),
    z.null(),
  ])
  .optional();

export const createStopSchema = z.object({
  name: z.string().trim().min(1, "Stop name is required.").max(140),
  afterStopId: z.string().trim().min(1).optional(),
  beforeStopId: z.string().trim().min(1).optional(),
  plannedArrival: optionalIsoOrNull,
  plannedDeparture: optionalIsoOrNull,
  durationMinutes: z.number().int().nullable().optional(),
  notes: z.string().max(1000).optional().default(""),
  lat: z.number().finite().nullable().optional(),
  lng: z.number().finite().nullable().optional(),
  incomingMode: z.string().optional(),
  outgoingMode: z.string().optional(),
});

export const updateStopSchema = z.object({
  name: z.string().trim().min(1, "Stop name is required.").max(140).optional(),
  plannedArrival: optionalIsoOrNull,
  plannedDeparture: optionalIsoOrNull,
  durationMinutes: z.number().int().nullable().optional(),
  notes: z.string().max(1000).optional(),
  lat: z.number().finite().nullable().optional(),
  lng: z.number().finite().nullable().optional(),
  expectedVersion: z.number().int().positive(),
});

export const reorderStopsSchema = z.object({
  stopIds: z.array(z.string().trim().min(1)).min(2),
  expectedRouteVersion: z.number().int().positive(),
});

export const updateLegSchema = z.object({
  travelMode: z.string().optional(),
  notes: z.string().max(500).optional(),
  expectedVersion: z.number().int().positive(),
});

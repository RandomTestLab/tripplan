import { NextResponse } from "next/server";
import { ZodError, type ZodType, type ZodTypeDef } from "zod";
import { FinanceError, type FinanceErrorCode } from "@/lib/finance/types";

/**
 * Structured HTTP error carrying a Spec §11.1 error code and optional details.
 */
export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonOk<T>(
  data: T,
  status = 200,
  headers?: HeadersInit
): NextResponse<T> {
  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has("cache-control")) {
    mergedHeaders.set("cache-control", "no-store");
  }
  return NextResponse.json(data, { status, headers: mergedHeaders });
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    {
      error:
        details !== undefined
          ? { code, message, details }
          : { code, message },
    },
    { status, headers: { "cache-control": "no-store" } }
  );
}

export function financeErrorToStatus(code: FinanceErrorCode): number {
  switch (code) {
    case "FORBIDDEN_OVERRIDE":
      return 403;
    case "UNBALANCED_LEDGER":
      return 500;
    default:
      return 400;
  }
}

/**
 * Converts known application, validation, and financial errors into Spec §11.1 error envelopes.
 */
export function handleRouteError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return jsonError(err.status, err.code, err.message, err.details);
  }
  if (err instanceof FinanceError) {
    return jsonError(
      financeErrorToStatus(err.code),
      err.code,
      err.message,
      err.details
    );
  }
  if (err instanceof ZodError) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      err.issues[0]?.message ?? "Invalid request payload.",
      { issues: err.issues }
    );
  }
  if (err instanceof SyntaxError) {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  console.error("[API Error]", err);
  return jsonError(
    500,
    "INTERNAL_ERROR",
    "An unexpected server error occurred."
  );
}

/**
 * Parses and validates a JSON request body against a Zod schema.
 */
export async function parseJsonBody<T>(
  req: Request,
  schema: ZodType<T, ZodTypeDef, unknown>
): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid request payload.",
      { issues: parsed.error.issues }
    );
  }
  return parsed.data;
}

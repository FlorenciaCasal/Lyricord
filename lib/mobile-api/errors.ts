import { NextResponse } from "next/server";

export type MobileApiErrorCode =
  | "INVALID_REQUEST"
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "UNAUTHORIZED"
  | "ACCOUNT_DELETED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "LIMIT_REACHED"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export function mobileApiError(
  status: number,
  code: MobileApiErrorCode,
  message: string,
) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function mobileAccountDeleted(ownerUserId: string) {
  return NextResponse.json(
    { error: { code: "ACCOUNT_DELETED", message: "La cuenta fue eliminada.", ownerUserId } },
    { status: 410 },
  );
}

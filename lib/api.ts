import { NextResponse } from "next/server";
import { WorkflowError } from "./workflow";

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function handleError(err: unknown) {
  if (err instanceof WorkflowError) return fail(err.message, err.status);
  console.error(err);
  const message = err instanceof Error ? err.message : "Unexpected error";
  return fail(message, 500);
}

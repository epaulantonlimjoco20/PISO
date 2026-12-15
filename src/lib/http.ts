import "server-only";
import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/auth/config";
import { sameOrigin } from "@/lib/auth/validation";
import { recordOperationalError } from "@/lib/observability";

export class RequestError extends Error {
  status: number;
  fields?: Record<string, string>;
  retryAfter?: number;
  constructor(message: string, status = 400, fields?: Record<string, string>,retryAfter?:number) { super(message); this.status = status; this.fields = fields; this.retryAfter=retryAfter; }
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" } });
}
export async function readMutation(request: Request): Promise<Record<string, unknown>> {
  if (!sameOrigin(request.headers.get("origin"), appOrigin())) throw new RequestError("Please submit this form from PISO.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new RequestError("Send a valid form.", 415);
  // Bound the streamed body as well as Content-Length (which is not trustworthy).
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError("Send a valid form.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) { await reader.cancel(); throw new RequestError("This form is too large.", 413); }
    chunks.push(value);
  }
  try {
    const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
    return data as Record<string, unknown>;
  } catch { throw new RequestError("Send a valid form."); }
}
export function failure(error: unknown) {
  if(error instanceof RequestError){const response=json({error:error.message,fields:error.fields},error.status);if(error.status===429)response.headers.set("Retry-After",String(error.retryAfter??60));return response;}
  recordOperationalError("api",error);
  return json({ error: "We couldn’t save your changes. Check your connection and try again." }, 503);
}

import { NextRequest, NextResponse } from "next/server";
import {
  runAudit,
  Checklist,
  NotHomecareError,
  BotBlockedError,
  EmptyContentError,
} from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type FailureReason =
  | "invalid_json"
  | "missing_url"
  | "url_too_long"
  | "not_homecare"
  | "bot_blocked"
  | "empty_content"
  | "unreachable";

// Structured JSON log so Vercel captures each failed audit for later review.
// The Vercel dashboard → Logs tab can search by "audit_failed" or by any of
// the fields below. Keep the shape stable so a future BigQuery / spreadsheet
// export can rely on it.
function logAuditFailure(
  req: NextRequest,
  url: string,
  reason: FailureReason,
  detail?: string,
) {
  console.warn(
    JSON.stringify({
      event: "audit_failed",
      timestamp: new Date().toISOString(),
      reason,
      url,
      detail,
      referer: req.headers.get("referer") || null,
      userAgent: req.headers.get("user-agent") || null,
    }),
  );
}

function fail(
  req: NextRequest,
  url: string,
  reason: FailureReason,
  message: string,
  status: number,
  detail?: string,
) {
  logAuditFailure(req, url, reason, detail);
  return NextResponse.json({ error: message, reason }, { status });
}

export async function POST(req: NextRequest) {
  let body: { url?: string; checklist?: Checklist };
  try {
    body = await req.json();
  } catch {
    return fail(req, "", "invalid_json", "Invalid JSON", 400);
  }

  const url = (body.url || "").trim();
  if (!url) {
    return fail(req, url, "missing_url", "Please enter your website URL.", 400);
  }
  if (url.length > 500) {
    return fail(req, url, "url_too_long", "URL too long.", 400);
  }

  const checklist: Checklist = {
    hasPrivatePage: !!body.checklist?.hasPrivatePage,
    pricingVisible: !!body.checklist?.pricingVisible,
    recentPrivateTestimonials: !!body.checklist?.recentPrivateTestimonials,
    clearCtaAboveFold: !!body.checklist?.clearCtaAboveFold,
    publishesCoverageAreas: !!body.checklist?.publishesCoverageAreas,
  };

  try {
    const result = await runAudit(url, checklist);
    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof NotHomecareError) {
      return fail(req, url, "not_homecare", err.message, 422);
    }
    if (err instanceof BotBlockedError) {
      return fail(req, url, "bot_blocked", err.message, 422);
    }
    if (err instanceof EmptyContentError) {
      return fail(req, url, "empty_content", err.message, 422);
    }
    const detail = err instanceof Error ? err.message : "Unknown error";
    return fail(
      req,
      url,
      "unreachable",
      "We couldn't reach that site. Double-check the URL, or try again in a moment.",
      502,
      detail,
    );
  }
}

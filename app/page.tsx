"use client";

import { useEffect, useMemo, useState } from "react";
import type { Answer, AuditResult, CategoryReport, Checklist, Finding, Rag } from "@/lib/audit";

// Brand v10, website rules. Values live in app/globals.css; these two are the
// only ones the inline styles need by name.
const NAVY = "#00264D";
const NAVY_75 = "#405E7A";

type Stage = "hero" | "loading" | "gate" | "report";

const CHECKLIST_QUESTIONS: { key: keyof Checklist; label: string; help: string }[] = [
  { key: "hasPrivatePage", label: "Do you clearly state that you accept privately funded clients?", help: "Self-funders often look for this before anything else." },
  { key: "pricingVisible", label: "Are your prices or a price guide shown anywhere?", help: "Even a 'from £X/hour' builds trust with private payers." },
  { key: "recentPrivateTestimonials", label: "Do you show real reviews or testimonials from families?", help: "Social proof is the single biggest driver of enquiries." },
  { key: "clearCtaAboveFold", label: "Is there an obvious way to enquire on every page?", help: "Phone number, form or chat, visible without scrolling." },
  { key: "publishesCoverageAreas", label: "Have you published the towns or postcodes you cover?", help: "Families search for care in their area. Listing your coverage helps them, and helps local SEO." },
];

const ANSWER_OPTIONS: { value: Answer; label: string }[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "unsure", label: "Not sure" },
];

function ragFromScore(score: number): Rag {
  if (score >= 75) return "green";
  if (score >= 45) return "amber";
  return "red";
}
const RAG_LABEL: Record<Rag, string> = { green: "On track", amber: "Needs work", red: "Urgent" };
function findingRag(f: Finding): Rag {
  return f.status;
}
function normUrl(u: string) {
  return (u || "").replace(/^https?:\/\//, "").replace(/\/$/, "") || "your-website.co.uk";
}
function today() {
  const d = new Date();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

// Push an event into GTM's dataLayer. Safe to call before GTM has finished
// loading — the array exists as soon as the loader script runs (see the GTM
// snippet in app/layout.tsx). If GA4 is configured in GTM to listen for
// `audit_failed`, each failure becomes a GA4 event with the URL and reason.
type DataLayerEvent = Record<string, unknown> & { event: string };
function pushToDataLayer(payload: DataLayerEvent) {
  if (typeof window === "undefined") return;
  const w = window as unknown as { dataLayer?: DataLayerEvent[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push(payload);
}

/* ============================================================================
   PAGE
   ============================================================================ */
export default function Page() {
  // "unsure" by default: a skipped question lets the crawl decide rather
  // than counting as a no.
  const defaultChecklist: Checklist = {
    hasPrivatePage: "unsure",
    pricingVisible: "unsure",
    recentPrivateTestimonials: "unsure",
    clearCtaAboveFold: "unsure",
    publishesCoverageAreas: "unsure",
  };
  const [stage, setStage] = useState<Stage>("hero");
  const [url, setUrl] = useState("");
  const [checklist, setChecklist] = useState<Checklist>(defaultChecklist);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [stage]);

  async function runAudit() {
    setError(null);
    setStage("loading");
    try {
      const res = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, checklist }),
      });
      const data = await res.json();
      if (!res.ok) {
        // GTM event so failures show up in GA4 alongside the server-side
        // Vercel log. `reason` matches the FailureReason enum on the server.
        pushToDataLayer({
          event: "audit_failed",
          audit_url: url,
          audit_reason: (data && data.reason) || "unknown",
          audit_status: res.status,
        });
        throw new Error(data.error || "Something went wrong.");
      }
      setResult(data);
    } catch (err) {
      // Client-side network failures (fetch itself throws, e.g. offline) —
      // the block above already pushed for HTTP-level failures, so only log
      // here when the throw came from fetch itself (no res). Cheap: check if
      // dataLayer got the previous push by comparing lengths.
      if (err instanceof TypeError) {
        // TypeError from fetch = network failure (DNS, offline, CORS)
        pushToDataLayer({
          event: "audit_failed",
          audit_url: url,
          audit_reason: "network_error",
          audit_status: 0,
        });
      }
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStage("hero");
    }
  }

  function reset() {
    setStage("hero");
    setResult(null);
    setError(null);
    setUrl("");
    setChecklist(defaultChecklist);
  }

  if (stage === "hero") {
    // Wrap setUrl so any keystroke clears the previous API error — prevents
    // stacking ("Please enter a valid website address" plus a stale "not a
    // homecare site" message from the prior submit).
    const handleUrlChange = (v: string) => {
      setUrl(v);
      if (error) setError(null);
    };
    return (
      <Hero
        url={url}
        setUrl={handleUrlChange}
        checklist={checklist}
        setChecklist={setChecklist}
        onRun={runAudit}
        error={error}
      />
    );
  }
  if (stage === "loading") {
    return <Loading url={url} ready={!!result} onDone={() => setStage("gate")} />;
  }
  if (stage === "gate" && result) {
    return <LeadGate result={result} onUnlock={() => setStage("report")} onBack={reset} />;
  }
  if (stage === "report" && result) {
    return <Report result={result} onBack={reset} />;
  }
  return null;
}

/* ============================================================================
   Chrome
   ============================================================================ */
function Header({ right }: { right?: React.ReactNode }) {
  return (
    <div
      data-no-print
      style={{
        background: "#fff",
        borderBottom: "1px solid var(--birdie-rule)",
        padding: "18px 5vw",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
      }}
    >
      <img src="/birdie-logo-navy.svg" alt="Birdie" style={{ height: 30, width: "auto", display: "block" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <span className="hide-sm" style={{ color: NAVY_75, fontSize: 13, fontWeight: 500 }}>
          Free website audit for homecare agencies
        </span>
        {right}
      </div>
    </div>
  );
}
// The page's one Navy block.
function Footer() {
  return (
    <div
      data-no-print
      className="on-dark"
      style={{
        background: NAVY,
        padding: "26px 5vw",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <img src="/birdie-logo-white.svg" alt="Birdie" style={{ height: 30, width: "auto", display: "block" }} />
        <span style={{ color: "#fff", fontSize: 12.5, whiteSpace: "nowrap" }}>© 2026 Birdie Care Ltd</span>
      </div>
      <div style={{ display: "flex", gap: 22 }}>
        <a href="#" style={{ fontSize: 13, textUnderlineOffset: 3 }}>Privacy</a>
        <a href="https://www.birdie.care" style={{ fontSize: 13, textUnderlineOffset: 3 }}>birdie.care</a>
      </div>
    </div>
  );
}

/* ============================================================================
   Icons. Working glyphs only: 2px line, round ends, in the colour of the
   text beside them.
   ============================================================================ */
const PATHS: Record<string, string[]> = {
  check: ["M20 6 9 17l-5-5"],
  "chevron-down": ["m6 9 6 6 6-6"],
};

function Icon({
  name,
  size = 24,
  stroke = 2,
  color = "currentColor",
}: {
  name: string;
  size?: number;
  stroke?: number;
  color?: string;
}) {
  const d = PATHS[name] || [];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {d.map((p, i) => (
        <path key={i} d={p} />
      ))}
    </svg>
  );
}

/* ============================================================================
   Score visualisations
   ============================================================================ */
// A status is a word in its semantic colour: no pill behind it, no dot in front.
function Status({ rag }: { rag: Rag }) {
  return (
    <span className="bk-status" data-rag={rag}>
      {RAG_LABEL[rag]}
    </span>
  );
}
// One purple bar on a Stone track. The two white marks are the thresholds
// (45 and 75) and the labels underneath sit in their own bands.
function ScoreMeter({ score, width = 280 }: { score: number; width?: number | string }) {
  const pct = Math.max(0, Math.min(100, score));
  return (
    <div className="bk-meter" style={{ width, maxWidth: "100%" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 14 }}>
        <span className="bk-meter__figure">{score}</span>
        <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", color: NAVY_75 }}>/ 100</span>
        <span style={{ marginLeft: 6 }}>
          <Status rag={ragFromScore(score)} />
        </span>
      </div>
      <div className="bk-meter__track" role="img" aria-label={`Score ${score} out of 100`}>
        <div className="bk-meter__fill" style={{ width: `${pct}%` }} />
        <div className="bk-meter__mark" style={{ left: "45%" }} />
        <div className="bk-meter__mark" style={{ left: "75%" }} />
      </div>
      <div className="bk-meter__labels">
        <span style={{ width: "45%" }}>Urgent</span>
        <span style={{ width: "30%" }}>Needs work</span>
        <span style={{ width: "25%" }}>On track</span>
      </div>
    </div>
  );
}

/* ============================================================================
   1 · HERO: White, with the form in a White card on a Stone block
   ============================================================================ */
function Hero({
  url,
  setUrl,
  checklist,
  setChecklist,
  onRun,
  error,
}: {
  url: string;
  setUrl: (v: string) => void;
  checklist: Checklist;
  setChecklist: (c: Checklist) => void;
  onRun: () => void;
  error: string | null;
}) {
  const [touched, setTouched] = useState(false);
  // Separate "empty" from "malformed" so we can show a tailored message for
  // each (the previous unified message confused users who'd typed nothing).
  // normUrl falls back to a placeholder when empty, so it can't be used here.
  const trimmedUrl = url.trim();
  const isEmpty = trimmedUrl.length === 0;
  const looksValid = trimmedUrl.includes(".") && !/\s/.test(trimmedUrl);
  const valid = !isEmpty && looksValid;
  // When the URL changes (user typing), clear the format-error display so the
  // old red text disappears the moment they start correcting it.
  useEffect(() => {
    setTouched(false);
  }, [url]);
  return (
    <div className="bk stage-in" style={{ minHeight: "100vh", background: "#fff", display: "flex", flexDirection: "column" }}>
      <Header />
      <div style={{ width: "100%", maxWidth: 768, margin: "0 auto", padding: "56px 24px 44px" }}>
        <div className="bk-label-caps" style={{ marginBottom: 16 }}>
          For UK homecare agency owners
        </div>
        <h1
          style={{
            fontSize: "clamp(40px, 7.4vw, 64px)",
            lineHeight: 0.98,
            letterSpacing: "-0.025em",
            margin: "0 0 20px",
            fontWeight: 700,
          }}
        >
          The homecare website grader
        </h1>
        <p
          style={{
            fontSize: "clamp(19px, 2.6vw, 22px)",
            lineHeight: 1.3,
            letterSpacing: "-0.01em",
            margin: "0 0 12px",
            fontWeight: 600,
            color: NAVY,
            fontFamily: "var(--font-hero)",
          }}
        >
          Is your website actually winning private clients?
        </p>
        <p style={{ fontSize: 17, lineHeight: 1.6, color: NAVY, maxWidth: 540, margin: 0 }}>
          A free 60-second audit of the 6 things self-funding families look for, with a clear list of what to fix first.
        </p>
      </div>
      <div className="bk-stone hero-stone" style={{ flex: 1 }}>
        <div className="bk-card bk-perch-host" style={{ maxWidth: 720, margin: "0 auto", padding: 28 }}>
          {/* Cal, once on the page: the approved felt cut-out "Perching, looking
              down", mirrored so he looks into the form, as in the email kit. */}
          <img src="/cal-felt-perching-looking-down.png" alt="" className="bk-perch" />
          <label className="bk-label" htmlFor="audit-url">Your website address</label>
          <input
            id="audit-url"
            className="bk-field"
            data-err={touched && !valid ? "1" : "0"}
            value={url}
            spellCheck={false}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="oakwoodhomecare.co.uk"
          />
          {touched && !valid && (
            <div className="bk-error" style={{ marginTop: 7 }}>
              {isEmpty ? "Please enter your website address." : "Please enter a valid website address."}
            </div>
          )}
          {error && (
            <div className="bk-error" role="alert" style={{ marginTop: 10 }}>
              {error}
            </div>
          )}
          <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3, color: NAVY, margin: "26px 0 3px" }}>
            5 quick questions
          </div>
          <div className="bk-helper" style={{ marginBottom: 12 }}>
            Leave any you're not sure about and we'll go by what we find on your site.
          </div>
          <div className="bk-ledger">
          {CHECKLIST_QUESTIONS.map((q) => {
            const value = checklist[q.key];
            return (
              <div key={q.key} className="bk-q">
                <div className="bk-q__text">
                  <div className="bk-check__label" id={`q-${q.key}`}>{q.label}</div>
                  <div className="bk-check__help">{q.help}</div>
                </div>
                <div className="bk-seg" role="radiogroup" aria-labelledby={`q-${q.key}`}>
                  {ANSWER_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={value === o.value}
                      className="bk-seg__opt"
                      data-on={value === o.value ? "1" : "0"}
                      onClick={() => setChecklist({ ...checklist, [q.key]: o.value })}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          </div>
          <button
            className="bk-btn bk-btn--cta bk-btn--block"
            style={{ marginTop: 12 }}
            onClick={() => {
              setTouched(true);
              if (valid) onRun();
            }}
          >
            Run my audit
          </button>
          <div className="bk-helper" style={{ marginTop: 14 }}>
            No code. Instant results. No card needed.
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}

/* ============================================================================
   2 · LOADING: White, progress ring + signal checklist on ledger lines
   ============================================================================ */
function Loading({ url, ready, onDone }: { url: string; ready: boolean; onDone: () => void }) {
  const [pct, setPct] = useState(0);
  const PAGES = 8;
  useEffect(() => {
    const id = setInterval(() => {
      setPct((p) => {
        const cap = ready ? 100 : 92;
        const step = p < 72 ? 4 : 2.5;
        const next = Math.min(cap, p + step);
        if (next >= 100) {
          clearInterval(id);
          setTimeout(onDone, 700);
        }
        return next;
      });
    }, 70);
    return () => clearInterval(id);
  }, [ready, onDone]);

  const signals = [
    "Private-pay readiness",
    "Services & specialisms",
    "Trust & credibility",
    "Clarity & messaging",
    "Contactability",
    "Mobile & speed",
  ];
  const done = Math.min(signals.length, Math.floor((pct / 100) * signals.length + 0.001));
  const page = Math.min(PAGES, Math.max(1, Math.ceil((pct / 100) * PAGES)));

  return (
    <div
      className="bk stage-in"
      style={{ minHeight: "100vh", background: "#fff", display: "grid", placeItems: "center", padding: "40px 24px" }}
    >
      <div style={{ textAlign: "center", width: "min(480px, 100%)" }}>
        <div
          className="bk-ring"
          style={{
            width: 132,
            height: 132,
            margin: "0 auto",
            background: `conic-gradient(var(--birdie-flock-purple) ${pct * 3.6}deg, var(--birdie-stone-200) 0)`,
          }}
        >
          <div className="bk-ring__hole" style={{ width: 108, height: 108, background: "#fff" }}>
            <div className="bk-scorebadge" style={{ fontSize: 30 }}>
              {Math.round(pct)}%
            </div>
          </div>
        </div>
        <div style={{ fontFamily: "var(--font-hero)", fontWeight: 600, fontSize: 21, lineHeight: 1.3, color: NAVY, marginTop: 22 }}>
          {pct < 100 ? `Crawling page ${page} of ${PAGES}` : "Building your report"}
        </div>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, lineHeight: 1.4, color: NAVY_75, marginTop: 4 }}>
          {normUrl(url)}
        </div>
        <div className="bk-ledger" style={{ marginTop: 26, textAlign: "left", borderBottom: "2px solid var(--birdie-stone-200)" }}>
          {signals.map((s, i) => {
            const ok = i < done;
            return (
              <div
                key={s}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 0",
                  fontSize: 15,
                  lineHeight: 1.3,
                  fontWeight: ok ? 500 : 400,
                  color: ok ? NAVY : NAVY_75,
                }}
              >
                {ok ? <Icon name="check" size={16} /> : <span className="bk-tick" />}
                {s}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   3 · LEAD GATE: a Stone block; the score and the form are White cells
   ============================================================================ */
function NativeField({
  label,
  ph,
  value,
  onChange,
  err,
  required,
  type = "text",
}: {
  label: string;
  ph: string;
  value: string;
  onChange: (v: string) => void;
  err?: boolean;
  required?: boolean;
  type?: string;
}) {
  return (
    <div>
      <label className="bk-label">
        {label}
        {required && <span className="bk-req">*</span>}
        <input
          className="bk-field"
          type={type}
          placeholder={ph}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-err={err ? "1" : "0"}
          aria-invalid={err || undefined}
          style={{ marginTop: 6, fontWeight: 400 }}
        />
      </label>
    </div>
  );
}

const HUBSPOT_PORTAL_ID = "4789280";
const HUBSPOT_FORM_ID = "3182ee67-ea33-4945-b1be-1da4d67a9980";
// We submit directly to HubSpot's public Forms API rather than using their
// embed scripts. Both forms/embed/<portalId>.js and forms/v2.js now render
// the form inside a cross-origin iframe, which can't be styled from the
// parent page. Submitting via the API lets us build a native form with
// Birdie styling while still sending leads to the same HubSpot form.
const HUBSPOT_SUBMIT_URL = `https://api.hsforms.com/submissions/v3/integration/submit/${HUBSPOT_PORTAL_ID}/${HUBSPOT_FORM_ID}`;

function LeadGate({
  result,
  onUnlock,
  onBack,
}: {
  result: AuditResult;
  onUnlock: () => void;
  onBack: () => void;
}) {
  const weakest = useMemo(
    () => [...result.categories].sort((a, b) => a.score - b.score)[0],
    [result],
  );

  // Count actual actionable fixes (findings with a 'fix' field). The lead-gate
  // teaser used to hardcode "12 specific fixes" — now it reflects reality.
  const fixCount = useMemo(
    () =>
      result.categories.reduce(
        (n, c) => n + c.findings.filter((f) => f.fix).length,
        0,
      ),
    [result],
  );

  const inside: [string, string][] = [
    ["Your weakest category", `Right now that is ${weakest.name.toLowerCase()}.`],
    [`${fixCount} specific ${fixCount === 1 ? "fix" : "fixes"}`, "Ranked by impact, tagged quick win or dev needed."],
    ["A shareable PDF", "Hand it straight to your web person."],
  ];

  const [f, setF] = useState({ first: "", last: "", email: "", title: "", agency: "", crs: "" });
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  const emailOk = /.+@.+\..+/.test(f.email);
  // number_of_crs is required by HubSpot. Allow integers only; treat empty/0 as missing.
  const crsNum = Number(f.crs);
  const crsOk = Number.isInteger(crsNum) && crsNum > 0;
  // HubSpot's form has firstname, lastname, email, jobtitle, company, number_of_crs
  // all as required. Mirror that in the UI so users see field-level errors
  // BEFORE submission rather than a raw HubSpot error after.
  const firstOk = !!f.first.trim();
  const lastOk = !!f.last.trim();
  const titleOk = !!f.title.trim();
  const agencyOk = !!f.agency.trim();
  const formOk = firstOk && lastOk && emailOk && titleOk && agencyOk && crsOk && consent;

  async function submit() {
    setTouched(true);
    if (!formOk) return;
    setSubmitting(true);
    setErr(null);
    try {
      const res = await fetch(HUBSPOT_SUBMIT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fields: [
            { name: "firstname", value: f.first.trim() },
            { name: "lastname", value: f.last.trim() },
            { name: "email", value: f.email.trim() },
            { name: "jobtitle", value: f.title.trim() },
            { name: "company", value: f.agency.trim() },
            { name: "website", value: result.url },
            { name: "number_of_crs", value: String(crsNum) },
          ],
          context: {
            pageUri: window.location.href,
            pageName: document.title,
          },
          // GDPR consent — recorded in HubSpot's legalConsentOptions block.
          // Lawful basis owner should confirm wording / policy version.
          legalConsentOptions: {
            consent: {
              consentToProcess: true,
              text: "I agree to allow Birdie to store and process my personal data so they can contact me about my audit results and Birdie products.",
            },
          },
        }),
      });
      if (!res.ok) {
        // HubSpot returns raw, internal field names ("Required field 'company' is
        // missing") on validation failure. Never leak those to users — show a
        // single friendly message. Our client-side validation should have caught
        // this anyway, so getting here means an unexpected HubSpot config change
        // or a network/server issue.
        setErr("Something went wrong sending your details. Please check the form and try again.");
        return;
      }
      onUnlock();
    } catch {
      setErr("Something went wrong sending your details. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bk bk-stone stage-in" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header
        right={
          <button className="bk-btn bk-btn--text" onClick={onBack}>
            Start over
          </button>
        }
      />
      <div className="gate-grid" style={{ width: "100%", maxWidth: 1024, margin: "0 auto", padding: "56px 5vw 64px", alignItems: "start", flex: 1 }}>
        <div>
          <h2 style={{ fontSize: "clamp(30px, 4.4vw, 38px)", margin: "0 0 14px", letterSpacing: "-0.02em", lineHeight: 1.07 }}>
            Your report is ready
          </h2>
          <p style={{ fontSize: 16, color: NAVY, lineHeight: 1.6, margin: "0 0 24px", maxWidth: 460 }}>
            We audited <b style={{ fontWeight: 600 }}>{normUrl(result.url)}</b> across 6 categories. Here's what's in the full report:
          </p>
          <div className="bk-card" style={{ padding: "26px 26px 10px" }}>
            <ScoreMeter score={result.overallScore} width="100%" />
            <div className="bk-ledger" style={{ marginTop: 22 }}>
              {inside.map(([t, d]) => (
                <div key={t} style={{ padding: "14px 0" }}>
                  <div style={{ fontWeight: 600, fontSize: 15, lineHeight: 1.3 }}>{t}</div>
                  <div className="bk-helper" style={{ marginTop: 2 }}>{d}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="bk-card" style={{ padding: 28 }}>
          <div style={{ fontFamily: "var(--font-hero)", fontWeight: 600, fontSize: 20, lineHeight: 1.3, letterSpacing: "-0.01em", marginBottom: 18 }}>
            Unlock your full report
          </div>
          {/* Native form. Fields styled with .bk-field; submission POSTs to
              HubSpot's Forms API so the lead still lands in the same HubSpot
              form ID. This is the only way to keep full styling control —
              HubSpot's embed scripts render inside a cross-origin iframe
              that can't be styled by the parent page. */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
            <NativeField label="First name" ph="Jane" value={f.first} onChange={set("first")} err={touched && !firstOk} required />
            <NativeField label="Last name" ph="Okafor" value={f.last} onChange={set("last")} err={touched && !lastOk} required />
          </div>
          <div style={{ marginBottom: 14 }}>
            <NativeField label="Work email" ph="jane@oakwoodhomecare.co.uk" type="email" value={f.email} onChange={set("email")} err={touched && !emailOk} required />
          </div>
          <div style={{ marginBottom: 14 }}>
            <NativeField label="Job title" ph="Registered Manager" value={f.title} onChange={set("title")} err={touched && !titleOk} required />
          </div>
          <div style={{ marginBottom: 14 }}>
            <NativeField label="Agency name" ph="Oakwood Home Care" value={f.agency} onChange={set("agency")} err={touched && !agencyOk} required />
          </div>
          <div style={{ marginBottom: 18 }}>
            <NativeField
              label="Number of clients you support"
              ph="e.g. 45"
              type="number"
              value={f.crs}
              onChange={set("crs")}
              err={touched && !crsOk}
              required
            />
          </div>
          {/* GDPR consent — explicit, unticked by default. HubSpot lawful-basis
              owner should confirm copy + policy version before launch. */}
          <div
            className="bk-check"
            data-on={consent ? "1" : "0"}
            style={{ padding: "14px 0 4px", borderTop: "2px solid var(--birdie-stone-200)" }}
            onClick={() => setConsent((c) => !c)}
            role="checkbox"
            aria-checked={consent}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                setConsent((c) => !c);
              }
            }}
          >
            <span className="bk-check__box"><Icon name="check" size={14} stroke={3} /></span>
            <div className="bk-check__label" style={{ fontWeight: 400, fontSize: 13, lineHeight: 1.5 }}>
              I agree to allow Birdie to store and process my personal data so they can contact me about my audit results and Birdie products.
            </div>
          </div>
          {touched && !consent && (
            <div className="bk-error" style={{ marginTop: 6 }}>Please tick the consent box to continue.</div>
          )}
          {err && (
            <div className="bk-error" style={{ marginTop: 10, marginBottom: 4 }} role="alert">{err}</div>
          )}
          <button
            className="bk-btn bk-btn--cta bk-btn--block"
            disabled={submitting}
            onClick={submit}
            style={{ marginTop: 16 }}
          >
            {submitting ? "Sending…" : "Show me my results"}
          </button>
          <div className="bk-helper" style={{ marginTop: 14 }}>
            We won't spam you. Unsubscribe any time.
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}

/* ============================================================================
   4 · REPORT: White page. Score header, a Stone block for the top fixes,
   category cards, and the one purple block for the next step.
   ============================================================================ */
function MeterHeader({ result }: { result: AuditResult }) {
  const PAGES = result.pagesCrawled || 8;
  return (
    <div className="audit-head" style={{ background: "#fff", padding: "48px 5vw 8px" }}>
      <div style={{ maxWidth: 1024, margin: "0 auto" }}>
        <div className="mh-row" style={{ display: "flex", gap: 40, alignItems: "center" }}>
          <div className="bk-panel" style={{ padding: "26px 28px", width: 372, flex: "0 0 auto" }}>
            <ScoreMeter score={result.overallScore} width="100%" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2
              style={{
                fontSize: "clamp(28px, 3.6vw, 38px)",
                margin: "0 0 12px",
                letterSpacing: "-0.02em",
                lineHeight: 1.07,
              }}
            >
              {result.headline}
            </h2>
            <p style={{ color: NAVY, fontSize: 16, lineHeight: 1.6, margin: 0, maxWidth: 560 }}>
              {result.summary}
            </p>
            <div
              style={{
                color: NAVY_75,
                fontSize: 12.5,
                lineHeight: 1.4,
                marginTop: 16,
                fontFamily: "var(--font-mono)",
                display: "flex",
                flexWrap: "wrap",
                columnGap: 20,
                rowGap: 2,
              }}
            >
              <span>Audited {normUrl(result.url)}</span>
              <span>{PAGES} pages crawled</span>
              <span>{today()}</span>
            </div>
          </div>
        </div>
        <div className="mh-mini" style={{ marginTop: 36 }}>
          {result.categories.map((c) => (
            <div key={c.key} className="bk-mini">
              <div className="bk-mini__name">{c.name}</div>
              <div className="bk-mini__score">{c.score}</div>
              <Status rag={ragFromScore(c.score)} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FindingItem({ f }: { f: Finding }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bk-finding">
      <div className="bk-finding__top">
        <span className="bk-finding__label">{f.label}</span>
        {f.easyWin && <span className="bk-tag bk-tag--win">Quick win</span>}
        {f.techHelp && <span className="bk-tag bk-tag--dev">Dev needed</span>}
        <span style={{ marginLeft: "auto" }}>
          <Status rag={findingRag(f)} />
        </span>
      </div>
      <div className="bk-finding__detail">{f.detail}</div>
      {f.fix && (
        <div className="bk-fix">
          <b>Fix: </b>
          {f.fix}
        </div>
      )}
      {f.howTo && (
        <>
          <button
            className="bk-howto-btn"
            data-open={open ? "1" : "0"}
            data-no-print
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            How to do this <Icon name="chevron-down" size={16} />
          </button>
          {open && (
            <div className="bk-howto" data-no-print>
              <ol>
                {f.howTo.split(/\n+/).filter(Boolean).map((s, i) => (
                  <li key={i}>{s.replace(/^\d+[\.\)]\s*/, "")}</li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CategoryCardView({ cat }: { cat: CategoryReport }) {
  return (
    <div className="bk-card bk-card--line" style={{ padding: "26px 28px 8px" }}>
      <div className="bk-cat__head" style={{ paddingBottom: 18 }}>
        <div>
          <div className="bk-cat__name">{cat.name}</div>
          <div className="bk-cat__blurb">{cat.blurb}</div>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, flex: "0 0 auto" }}>
          <div className="bk-scorebadge" style={{ fontSize: 30 }}>{cat.score}</div>
          <Status rag={ragFromScore(cat.score)} />
        </div>
      </div>
      <div className="bk-ledger">
        {cat.findings.map((f) => (
          <FindingItem key={f.id} f={f} />
        ))}
      </div>
    </div>
  );
}

// All three Private-Pay Hub resources. Order in the list is chosen by
// resourceOrderByCategory below, picking which one leads based on the user's
// weakest audit category.
const RESOURCES = {
  rates: { title: "Rates calculator", blurb: "Work out what to charge private clients in your area." },
  map: { title: "Interactive growth map", blurb: "See where private demand is highest near you." },
  webinar: { title: "Webinar series", blurb: "Practical sessions on winning and keeping private clients." },
} as const;
type ResourceKey = keyof typeof RESOURCES;

// Map weakest-category key to the resource that helps most with that gap.
// The first key listed leads; the others trail in a sensible default order.
const RESOURCE_ORDER_BY_CATEGORY: Record<string, ResourceKey[]> = {
  private: ["rates", "webinar", "map"],
  trust:   ["rates", "webinar", "map"],
  services: ["webinar", "rates", "map"],
  clarity:  ["webinar", "rates", "map"],
  contact:  ["map", "webinar", "rates"],
  mobile:   ["map", "rates", "webinar"],
};

// Score-band copy. The headline + intro inside the mint card adapt to the
// user's overall score band — congratulations for green, action for amber,
// reassurance for red.
const NEXT_STEP_COPY: Record<"green" | "amber" | "red", { heading: string; intro: string }> = {
  green: {
    heading: "You're already winning private clients",
    intro: "Use the Private-Pay Hub to benchmark your rates against your area and find the next pocket of demand.",
  },
  amber: {
    heading: "Close the gaps — win more enquiries",
    intro: "Birdie's Private-Pay Hub gives you the tools to act on this report — no agency needed.",
  },
  red: {
    heading: "Build your private-pay foundations",
    intro: "Start with the basics. The Private-Pay Hub walks you through it, step by step.",
  },
};

function NextStep({ result }: { result: AuditResult }) {
  const weakest = [...result.categories].sort((a, b) => a.score - b.score)[0];
  const band = ragFromScore(result.overallScore);
  const copy = NEXT_STEP_COPY[band];
  const order = RESOURCE_ORDER_BY_CATEGORY[weakest.key] || (["rates", "map", "webinar"] as ResourceKey[]);
  return (
    <div className="bk-purple on-dark" style={{ padding: 32 }}>
      <div className="bk-label-caps">Your next step</div>
      <h3
        style={{
          color: "#fff",
          fontSize: "clamp(26px, 3.4vw, 34px)",
          lineHeight: 1.07,
          margin: "16px 0 24px",
          letterSpacing: "-0.02em",
        }}
      >
        Start with {weakest.name.toLowerCase()}
      </h3>
      {/* One White card on the purple block. Headline + intro adapt by score
          band; resource order is reshuffled so the most relevant tool leads
          based on the weakest audit category. */}
      <div className="bk-card" style={{ padding: 28, color: NAVY }}>
        <div style={{ fontFamily: "var(--font-hero)", fontWeight: 600, fontSize: 20, lineHeight: 1.3, letterSpacing: "-0.01em", color: NAVY }}>
          {copy.heading}
        </div>
        <p style={{ fontSize: 15, color: NAVY, lineHeight: 1.6, margin: "8px 0 18px", maxWidth: "65ch" }}>
          {copy.intro}
        </p>
        <ul
          className="bk-ledger"
          style={{
            listStyle: "none",
            padding: 0,
            margin: "0 0 12px",
            borderBottom: "2px solid var(--birdie-stone-200)",
          }}
        >
          {order.map((key) => {
            const { title, blurb } = RESOURCES[key];
            return (
              <li key={key} className="bk-resource">
                <b>{title}</b>
                <span style={{ marginLeft: 10 }}>{blurb}</span>
              </li>
            );
          })}
        </ul>
        {/* A light-ground button: it sits on the White card, so it keeps its ring. */}
        <button
          className="bk-btn bk-btn--cta"
          style={{ marginTop: 12 }}
          onClick={() => window.open("https://www.birdie.care/private-pay-hub", "_blank")}
        >
          Visit the Private-Pay Hub
        </button>
      </div>
    </div>
  );
}

// Rank every finding that carries a fix: confirmed problems (red) before
// partial ones (amber), then the weaker category first, then quick wins
// first. The top three open the report so the most useful advice is seen
// before the scroll, not at the bottom.
type RankedFix = { finding: Finding; cat: CategoryReport };
function topFixes(categories: CategoryReport[], n = 3): RankedFix[] {
  const sev = (r: Rag) => (r === "red" ? 0 : r === "amber" ? 1 : 2);
  return categories
    .flatMap((cat) => cat.findings.filter((f) => f.fix).map((finding) => ({ finding, cat })))
    .sort(
      (a, b) =>
        sev(a.finding.status) - sev(b.finding.status) ||
        a.cat.score - b.cat.score ||
        Number(!!b.finding.easyWin) - Number(!!a.finding.easyWin),
    )
    .slice(0, n);
}

function FixFirst({ fixes }: { fixes: RankedFix[] }) {
  if (fixes.length === 0) return null;
  return (
    <div className="bk-panel" style={{ padding: 28 }}>
      <h3 style={{ fontSize: "clamp(22px, 2.8vw, 26px)", lineHeight: 1.07, letterSpacing: "-0.02em" }}>Fix these first</h3>
      <div className="bk-cat__blurb" style={{ marginTop: 8 }}>
        The {fixes.length === 1 ? "change" : `${fixes.length} changes`} most likely to win you more private enquiries.
      </div>
      <ol className="bk-fixfirst">
        {fixes.map(({ finding, cat }, i) => (
          <li key={finding.id} className="bk-fixfirst__item">
            <span className="bk-fixfirst__num">{i + 1}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="bk-finding__top">
                <span className="bk-finding__label">{finding.label}</span>
                {finding.easyWin && <span className="bk-tag bk-tag--win">Quick win</span>}
                {finding.techHelp && <span className="bk-tag bk-tag--dev">Dev needed</span>}
              </div>
              <div className="bk-finding__detail">{finding.fix}</div>
              <a className="bk-fixfirst__link" href={`#cat-${cat.key}`} data-no-print>
                See it in {cat.name.toLowerCase()}
              </a>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Report({ result: raw, onBack }: { result: AuditResult; onBack: () => void }) {
  // Weakest category first, everywhere on the report.
  const result = useMemo(
    () => ({ ...raw, categories: [...raw.categories].sort((a, b) => a.score - b.score) }),
    [raw],
  );
  const fixes = useMemo(() => topFixes(result.categories), [result]);
  return (
    <div className="bk audit-app stage-in" style={{ minHeight: "100vh", background: "#fff" }}>
      <div data-no-print>
        <Header
          right={
            <button className="bk-btn bk-btn--text" onClick={onBack}>
              Start over
            </button>
          }
        />
      </div>
      <div className="print-only print-head">
        <img src="/birdie-logo-navy.svg" alt="Birdie" style={{ height: 24, width: "auto", display: "block" }} />
        <span style={{ fontSize: 10, color: NAVY_75, fontFamily: "var(--font-mono)", display: "flex", gap: 14 }}>
          <span>Website audit</span>
          <span>{normUrl(result.url)}</span>
          <span>{today()}</span>
        </span>
      </div>
      <MeterHeader result={result} />
      <div
        style={{
          maxWidth: 1024,
          margin: "0 auto",
          padding: "30px 5vw 48px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div className="report-card">
          <FixFirst fixes={fixes} />
        </div>
        {result.categories.map((c) => (
          <div key={c.key} id={`cat-${c.key}`} className="report-card" style={{ scrollMarginTop: 16 }}>
            <CategoryCardView cat={c} />
          </div>
        ))}
        <div className="report-card">
          <NextStep result={result} />
        </div>
        <div
          className="bk-card bk-card--line"
          data-no-print
          style={{
            padding: "22px 28px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 20,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontFamily: "var(--font-hero)", fontWeight: 600, fontSize: 19, lineHeight: 1.3, letterSpacing: "-0.01em" }}>Save this report</div>
            <div style={{ fontSize: 14, lineHeight: 1.6, color: NAVY, marginTop: 2 }}>
              Download a PDF to keep, print or hand to your web person.
            </div>
          </div>
          <button className="bk-btn bk-btn--second" onClick={() => {
            // Defer print so the browser paints the (re-styled) page before the
            // synchronous print dialog blocks. Without this, the dialog can fire
            // mid-render and leave the tab unresponsive on some browsers.
            requestAnimationFrame(() => setTimeout(() => window.print(), 0));
          }}>
            Download as PDF
          </button>
        </div>
      </div>
      <Footer />
    </div>
  );
}

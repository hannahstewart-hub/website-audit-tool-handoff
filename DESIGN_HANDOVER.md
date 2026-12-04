# Design Handover — Birdie Website Audit Tool

## What this is

A free lead-gen web app for UK homecare agency owners. The tool crawls a submitted website URL, combines crawl signals with a 5-question self-assessment checklist, and produces a personalised red/amber/green audit report. Users must submit a contact form before seeing their results. Built in Next.js 14 / Tailwind CSS / TypeScript.

Live dev server: `http://localhost:3000`

---

## Brand & design system

Restyled on 4 December 2026 to Birdie brand v10, following the website rules (section 10, Web). All values are CSS variables at the top of `app/globals.css`.

### Colours

| Token | Hex | Usage |
|---|---|---|
| White | `#FFFFFF` | The page, cards, form fields |
| Navy | `#00264D` | All text, selected answers, the footer (the page's one Navy block) |
| Navy 75 | `#405E7A` | Helper text, captions and placeholders only |
| Stone 100 | `#F3F1ED` | Blocks and panels: the form block, the lead gate, "Fix these first", fix notes |
| Stone 200 | `#E9E7E2` | Ledger lines between rows, card edges on White, bar tracks |
| Border | `#857F73` | The 1px edge on fields and unselected answers |
| Rule | `#BAB2A2` | The hairline under the header |
| Flock purple | `#78468C` | Score bar, loading ring, list numbers, keyboard focus, the "next step" block |
| Flock lilac | `#DED6F2` | "Quick win" tag, focus outline on Navy and purple |
| Sunflower | `#FFC533` | The main button only, with its edge `#A87700` |
| Link | `#1164B8` | Text links on light grounds (`#88C3FD` on Navy) |
| Status text | `#136E34`, `#885500`, `#BB2626` | On track, Needs work, Urgent, and form errors |

Teal, blue, mint and orange are not used on the page. Do not reintroduce them.

### Typography

| Role | Font | Notes |
|---|---|---|
| Page headline (the one `h1`) | Poppins 700 | 40 to 64px, line height 0.98 |
| Other headings | Poppins 600 | 1.07 at 26px and over, 1.3 below |
| Body, labels, helper text | Inter 400, 500, 600 | Body line height 1.6 |
| URL and date line | System monospace | Line height 1.4 |

Only Poppins 600 and 700 and Inter 400, 500 and 600 are loaded.

### Shape and detail

- Cards and panels: `4px 22px 22px 22px`. Fields and small panels: `4px 14px 14px 14px`. Answer chips and tags are fully round. Buttons are 10px.
- No shadows. A card on a Stone block has no edge; a card on White has a 1px Stone 200 line.
- Lists and questions sit on 2px Stone 200 ledger lines, on White only.
- One Sunflower button per screen: 52px tall, Navy label, text only. A second action uses the outline button.
- A status is a word in its status colour. No pill behind it and no dot in front.
- Icons are the check and the chevron only.
- Keyboard focus is a 2px Flock purple outline, 3px out. It is never removed.
- Motion: 180ms for hover and press, 320ms for a screen entering, inside a reduced-motion guard.

### Cal

Cal appears once, on the first screen: the approved felt cut-out "Perching, looking down" from the Cal library, mirrored so he looks into the form, perched on the form card's top edge. His perch line is 69.8% down the image (`.bk-perch`). Do not add him to any other screen, and use only renders from the approved Cal library.

---

## User flow

```
1. HERO (White, form on a Stone block)
   URL input + 5-question checklist → "Run my audit"

2. LOADING (White)
   Progress ring and six-signal checklist while the audit API runs

3. LEAD GATE (Stone block)
   Score meter as a teaser + form
   Fields: First name*, Last name*, Work email*, Job title*, Agency name*, Number of clients*
   → HubSpot Forms API → unlock

4. REPORT (White)
   Score header + "Fix these first" + 6 category cards + next step
   PDF download via window.print()
```

---

## Screen-by-screen breakdown

### 1. Header (persistent)
- White bar, Navy Birdie lockup left, tagline right, Rule hairline below
- "Start over" text button on the lead gate and report
- Hidden on print

### 2. Hero
- White, left-aligned, 720px column
- Capitals label "For UK homecare agency owners", then the `h1`, a Poppins 600 subheading and one line of body
- Stone block below, holding a White card with:
  - URL field
  - 5 checklist questions on ledger lines, each with a Yes / No / Not sure control (`.bk-seg`). "Not sure" is the default and lets the crawl decide; only an explicit "No" is reported back as "You told us…"
  - Sunflower "Run my audit" button
- Cal perched on the card's top edge, right

### 3. Loading
- White, centred
- Flock purple ring on a Stone 200 track, with the percentage in Navy
- Six signals on ledger lines: a Navy check when done, a spinner while waiting

### 4. Lead gate
- Stone block, two columns (one on a phone)
- Left: "Your report is ready", then a White card with the score meter and the three things in the report
- Right: White card with the form, consent tick box and Sunflower "Show me my results" button

### 5. Report

#### 5a. Score header (`.audit-head`)
- Score meter on a Stone panel: one purple bar with the two thresholds (45 and 75) marked
- Headline + summary paragraph
- "Audited [url]", pages crawled and the date, in monospace
- 6 category scores on ledger lines: name, Navy score, status word. 3 columns on a phone

#### 5b. Fix these first (Stone panel, `.bk-fixfirst`)
- The top 3 findings that carry a fix: red before amber, then the weakest category, then quick wins
- Each is a White cell with a purple number, and links down to its category card (`#cat-<key>`)

#### 5c. Category cards (White, 1px Stone 200 line)
Six cards, one per audit category, sorted weakest score first (the list below is the default order in `lib/audit.ts`):
1. Private-pay readiness
2. Services & specialisms
3. Trust & credibility
4. Clarity & messaging
5. Contactability
6. Mobile & speed

Each card contains:
- Category name + blurb, with the score and its status word on the right
- Findings on ledger lines, each with:
  - Finding label, then its status word on the right
  - "Quick win" tag (lilac) for easy non-developer fixes
  - "Dev needed" tag (outline) when a fix needs a developer
  - Detail text
  - Fix note on a Stone panel, shown for non-green findings
  - Collapsible "How to do this" steps, hidden on print

#### 5d. Next step (the one Flock purple block)
- "Start with [weakest category]"
- A White card: heading and intro by score band, the three Private-Pay Hub resources on ledger lines, and a Sunflower button to `https://www.birdie.care/private-pay-hub`

#### 5e. PDF download prompt (White card, screen only)
- "Save this report" + outline "Download as PDF" button → `window.print()`

### 6. Footer (persistent)
- Navy bar, white Birdie lockup + copyright left
- Privacy + birdie.care links right
- Hidden on print

---

## Scoring

| Status | Word | Text colour | Score range |
|---|---|---|---|
| Green | On track | `#136E34` | ≥ 75 |
| Amber | Needs work | `#885500` | ≥ 45 |
| Red | Urgent | `#BB2626` | < 45 |

Scores are always Navy figures; the status word carries the colour. Overall score = weighted average across 6 categories (equal weight).

---

## PDF / print layout

Print styles in `app/globals.css` (`@media print`). Key behaviours:
- Page size: A4, 14mm margins
- Print-only header: Navy Birdie lockup left, "Website audit", the URL and the date right, Navy rule below
- Header, footer, "Start over", "How to do this" and the PDF prompt are hidden (`data-no-print`)
- Cards are compacted and never split across pages
- Stone, purple and status colours are kept

---

## Assets

| File | Description |
|---|---|
| `public/birdie-logo-navy.svg` | Navy Birdie lockup, for White and Stone |
| `public/birdie-logo-white.svg` | White Birdie lockup, for the Navy footer |
| `public/cal-felt-perching-looking-down.png` | Felt Cal, 560px copy of the approved cut-out, used on the hero |
| `public/cal*.png` (the others), `public/logo-birdie-*.png` | Old flat Cal and PNG logos, no longer used |

---

## Key files

| File | Purpose |
|---|---|
| `app/page.tsx` | Entire frontend — all components in one file |
| `app/globals.css` | Global styles + full print/PDF stylesheet |
| `tailwind.config.ts` | Brand colour/font tokens |
| `lib/audit.ts` | Crawl engine + scoring logic + all finding definitions |
| `app/api/audit/route.ts` | POST endpoint — runs audit, returns `AuditResult` |
| `app/api/lead/route.ts` | POST endpoint — saves lead locally + submits to HubSpot |
| `data/leads.json` | Runtime lead store (gitignored) |

---

## Pending / known TODOs

- **HubSpot form embed** — the lead gate currently uses a custom form. A HubSpot embed code is to be dropped in, replacing the `<form>` block. The marker is in `LeadGate` in `app/page.tsx`. The `/api/lead` endpoint (server-side HS submission) can be retired once the embed is live.
- **Em-dashes** — removed from all visible copy; check any new copy additions.

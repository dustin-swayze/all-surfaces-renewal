# Design brief: All Surfaces Renewal site, visual pass (Dec 2026)

**For:** the Claude Code session improving the All Surfaces Renewal website (allsurfacefix.com, repo `all-surfaces-renewal`).
**From:** the brand work done for dswayze.dev on Dec 9–10, 2026, plus accessibility and motion research.
**Scope:** how the site should *look and feel*. This brief does not change the business's colours, logo or copy facts. ASR keeps its own brand. Borrow the principles, not the dswayze.dev palette.

---

## 1. What we learned the hard way

These came from several rounds of feedback on the dswayze.dev redesign. Treat them as rules.

1. **Don't look AI-generated.** That means no indigo or purple accents and no gradient washes. No glowing blobs or glassmorphism, and no emoji as icons. No cards with a coloured left border, no generic three-column "feature" grid with icons, and no stock photos of handshakes or laptops.
2. **Show real work.** For a refinishing company, the best design asset is real before-and-after photos of real tubs, counters and sinks. Lead with them. One real photo beats any illustration.
3. **Editorial, work-first layout.** Big confident serif or slab headline, real photos large, short text beside them, generous white space. Think "a printed brochure from a good local trade", not "a SaaS landing page".
4. **One accent colour, used sparingly.** Roughly 3–5% of the page. It marks the one thing to notice (a highlighted phrase, the main button), and nothing else.
5. **Depth comes from layering, not effects.** What worked:
   - a solid offset colour block behind photos (about 32px down and to the side);
   - soft, layered shadows on photos and cards (a tight 2px shadow plus a wide soft one);
   - one section on a dark band, so the page has a rhythm of light, dark, light;
   - a card that overlaps the edge of the dark band;
   - a simple motif from the place or the trade, drawn as flat SVG layers (for dswayze.dev it was Blue Ridge ridgelines; for ASR it could be a clean surface line or a subtle tile pattern).
6. **Copy must never sound like the owner is failing.** Rejected lines: "Local businesses, better run." and "Where is your business leaking?" They read as judgmental. What landed: "More time for the work you want to do. Less on the work you don't." Speak to what the customer gets, in plain words.
7. **The highlight stroke should be thin.** A marker-style underline 0.34em tall overpowered the phrase. About 0.14em, sitting just under the baseline, looks intentional and lets the words lead.
8. **Colour choices:** stay away from defaults. Test every text colour against its background (see section 3).

## 2. Motion: four moves, nothing else

Every animation sits inside `@media (prefers-reduced-motion: no-preference)`. If the visitor's device asks for less motion, nothing moves and everything is visible.

| Move | Spec | Where |
|---|---|---|
| Press & hover | 160ms ease-out; buttons lift 2px; link arrows nudge 4px | buttons, "see more" links |
| Highlight draws | 700ms, once on load, left to right | the one highlighted headline phrase |
| Sections rise | 20px + fade, tied to scroll with CSS `animation-timeline: view()` | photos, cards, testimonial |
| Background drift | 14px max, back layer only, `animation-timeline: scroll()` | decorative SVG layer in the hero |

Never: autoplaying carousels, video with sound, looping or bouncing motion, scroll-jacking, parallax over 20px, flashing, or text that stays invisible until an animation runs.

CSS scroll-driven animations became Baseline across all major browsers in October 2026 (Firefox 159), so no JavaScript library is needed. Wrap them in `@supports (animation-timeline: view())` so older browsers simply show the content.

```css
@media (prefers-reduced-motion: no-preference) {
  .btn { transition: transform 160ms ease-out, box-shadow 160ms ease-out; }
  .btn:hover { transform: translateY(-2px); }
  .arrow-link .arr { display: inline-block; transition: transform 160ms ease-out; }
  .arrow-link:hover .arr { transform: translateX(4px); }

  .hl { animation: hl-draw 700ms cubic-bezier(.2,.7,.2,1) 300ms both; }
  @keyframes hl-draw { from { background-size: 0% 0.14em; } }

  @supports (animation-timeline: view()) {
    .reveal { animation: rise linear both; animation-timeline: view(); animation-range: entry 0% entry 45%; }
    @keyframes rise { from { opacity: 0; transform: translateY(20px); } }
  }
}
/* the thin highlight itself, no motion needed */
.hl { background: linear-gradient(var(--accent), var(--accent)) no-repeat 0 94% / 100% 0.14em; }
```

## 3. Accessibility: WCAG 2.2 AA, designed in

Why it matters for this client: accessibility lawsuits against small businesses kept rising through 2025–2026, and courts use WCAG 2.1/2.2 AA as the yardstick. Low-contrast text is still the most common failure on the web.

- **Contrast:** body text at least 4.5:1, large text (24px+) and UI borders at least 3:1. Check every pair, including small grey labels and text on photos (put text on a solid panel, not straight on a photo).
- **Focus:** custom `:focus-visible` ring, 3px solid, 3px offset, dark ring on light backgrounds and a light ring on dark ones. Never `outline: none` without a replacement. A sticky header must not cover the focused element (WCAG 2.4.11).
- **Targets:** every link and button at least 44px tall (WCAG minimum is 24px; 44px is the comfortable target for phones). Phone numbers are `tel:` links with big tap areas.
- **Before/after sliders (if you add one):** dragging can't be the only way to use one (WCAG 2.5.7). Build it on a native `<input type="range">` so arrow keys work, or offer two buttons ("Before" / "After"). Label it, for example "Before and after: refinished bathtub".
- **Images:** real alt text that says what changed ("Chipped beige tub refinished to glossy white"), empty `alt=""` for decoration.
- **Forms:** visible labels (not placeholder-only), errors in text next to the field and announced, `autocomplete` attributes (name, tel, email, street-address), no CAPTCHA puzzles.
- **Structure:** skip link, `<header> <nav> <main> <footer>`, one `<h1>`, headings in order, `lang="en"`.
- **Reading:** body 17–18px, line-height about 1.6, about 65 characters per line, left-aligned, links in sentences underlined.
- **Reflow:** works at 200% zoom and 320px wide with no sideways scrolling.
- **State:** selected chips and toggles show a ✓ or text change, not just a colour change, and use `aria-pressed`.

## 4. Things that will bite during the visual pass

- **There is a strict Content Security Policy** on branch `security/2026-12-pass` (in `vercel.json`). It only allows the site itself and the Supabase project. If the visual work adds Google Fonts, an analytics script, a map, a video embed or a review widget, its host must be added to the CSP, or the browser will block it. Better: self-host fonts (for example through `@fontsource/*` packages), which avoids the CSP change and is faster and more private.
- That branch also changed the two form handlers in `/api` (validation, rate limits, honeypot). Merge it first, or expect small conflicts in the form files.
- Use `transform` and `opacity` for animation only (never animate layout properties), and keep the hero image optimised (AVIF/WebP, explicit width and height) so the page doesn't jump.

## 5. Before it ships

- [ ] Skip link and landmarks present
- [ ] Alt text on every real image
- [ ] Every field has a visible label and a text error state
- [ ] Full keyboard pass, focus always visible and never hidden
- [ ] 200% zoom and 320px width
- [ ] Reduced-motion check (macOS: Accessibility → Display → Reduce motion; Windows: Settings → Accessibility → Visual effects → Animation effects off)
- [ ] Automated scan (axe DevTools or WAVE) with zero errors
- [ ] Contrast checked for every text colour
- [ ] Short accessibility statement linked in the footer

## 6. Prompt to start the session with

> Read `docs/design-brief-2026-12.md`. Do a visual pass on the site following it: keep the ASR brand colours and content, apply the layering and depth ideas, the thin-highlight treatment, the four motion moves (all inside prefers-reduced-motion), and the accessibility rules. Start by listing what you'd change page by page and wait for my OK before editing. Make sure any new font, script or embed host is added to the CSP in `vercel.json` on the security branch, or self-host it.

/**
 * Shared dark marketing chrome CSS for static HTML hosts (Hono MCP, etc.).
 *
 * Mirrors limetry.org / `@limetry/ui` dark tokens so sibling landings share
 * header, hero, footer spacing, typography, and color without importing React.
 */

/**
 * Inline stylesheet for Limetry marketing chrome on non-Tailwind hosts.
 *
 * Page-specific sections (playground, consent) may append after this string.
 */
export const marketingChromeCss = `
@import url("https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800;900&family=Geist+Mono:wght@400;500&display=swap");

:root {
  color-scheme: dark;
  --background: 222 47% 6%;
  --foreground: 210 40% 98%;
  --card: 222 47% 9%;
  --card-foreground: 210 40% 98%;
  --muted: 217 33% 14%;
  --muted-foreground: 215 20% 65%;
  --border: 217 33% 18%;
  --primary: 160 84% 39%;
  --primary-foreground: 222 47% 6%;
  --surface: 222 47% 9%;
  --font-sans: "Geist", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, Menlo, monospace;
}

* { box-sizing: border-box; }

html, body {
  margin: 0;
  min-height: 100%;
  background: hsl(var(--background));
  color: hsl(var(--foreground));
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}

a { color: hsl(var(--primary)); text-decoration: none; }
a:hover { text-decoration: underline; }

.page {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.page-main { flex: 1; }

/* ── Header ─────────────────────────────────────────────────────────────── */
.site-header {
  position: sticky;
  top: 0;
  z-index: 40;
  border-bottom: 1px solid hsl(var(--border));
  background: color-mix(in srgb, hsl(var(--background)) 85%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.site-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: min(80rem, 100%);
  margin: 0 auto;
  padding: 0.75rem 1rem;
}

@media (min-width: 640px) {
  .site-header-inner { padding-left: 1.5rem; padding-right: 1.5rem; }
}

@media (min-width: 1024px) {
  .site-header-inner { padding-left: 2rem; padding-right: 2rem; }
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  color: inherit;
  text-decoration: none;
  flex-shrink: 0;
  height: 2rem;
}

.brand:hover { text-decoration: none; }

.brand-icon {
  width: 2rem;
  height: 2rem;
  object-fit: contain;
  flex-shrink: 0;
}

.brand-wordmark {
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: -0.02em;
  background: linear-gradient(90deg, #21b263, #27A1D2);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.site-nav {
  display: none;
  align-items: center;
  gap: 0.15rem;
  flex: 1;
  margin-left: 1.25rem;
}

@media (min-width: 900px) {
  .site-nav { display: flex; }
}

.site-nav a {
  color: hsl(var(--muted-foreground));
  font-size: 0.875rem;
  font-weight: 500;
  white-space: nowrap;
  padding: 0.4rem 0.7rem;
  border-radius: 0.5rem;
  text-decoration: none;
}

.site-nav a:hover {
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  text-decoration: none;
}

.site-nav a[aria-current="page"] {
  color: hsl(var(--primary));
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}

.header-ghost {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border-radius: 0.5rem;
  padding: 0.4rem 0.75rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: hsl(var(--muted-foreground));
  text-decoration: none;
  white-space: nowrap;
}

.header-ghost:hover {
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  text-decoration: none;
}

.header-cloud {
  display: inline-flex;
  align-items: center;
  border-radius: 0.5rem;
  padding: 0.4rem 1rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: #fff;
  white-space: nowrap;
  text-decoration: none;
  background: linear-gradient(90deg, #10b981, #06b6d4);
  box-shadow: 0 1px 2px rgba(0,0,0,0.2);
}

.header-cloud:hover {
  background: linear-gradient(90deg, #34d399, #22d3ee);
  text-decoration: none;
}

.header-icon {
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

/* ── Mobile nav (details/summary; no JS) ─────────────────────────────────── */
.site-header-shell {
  position: relative;
  z-index: 40;
}

.mobile-nav-checkbox {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.mobile-nav-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.5rem;
  border-radius: 0.5rem;
  border: none;
  background: transparent;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
}

@media (min-width: 900px) {
  .mobile-nav-toggle { display: none; }
  .mobile-nav-panel { display: none !important; }
}

.mobile-nav-toggle:hover {
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
}

.mobile-nav-icon {
  display: block;
  width: 1.25rem;
  height: 1.25rem;
}

.mobile-nav-checkbox:checked ~ .site-header .mobile-nav-icon-menu {
  display: none;
}

.mobile-nav-checkbox:not(:checked) ~ .site-header .mobile-nav-icon-close {
  display: none;
}

.mobile-nav-panel {
  position: fixed;
  top: 3.8125rem;
  right: 0;
  bottom: 0;
  z-index: 50;
  display: none;
  flex-direction: column;
  gap: 0.25rem;
  width: 18rem;
  max-width: 85vw;
  padding: 1rem;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  border-left: 1px solid hsl(var(--border));
  background: hsl(var(--card));
  box-shadow: -12px 0 32px rgba(0, 0, 0, 0.35);
}

.mobile-nav-checkbox:checked ~ .mobile-nav-panel {
  display: flex;
}

.mobile-nav-panel a {
  display: block;
  padding: 0.55rem 0.75rem;
  border-radius: 0.5rem;
  color: hsl(var(--muted-foreground));
  font-size: 0.875rem;
  font-weight: 500;
  text-decoration: none;
}

.mobile-nav-panel a:hover {
  background: hsl(var(--muted));
  color: hsl(var(--foreground));
  text-decoration: none;
}

.mobile-nav-cloud {
  margin-top: 0.25rem;
  background: linear-gradient(90deg, #10b981, #06b6d4);
  color: #fff !important;
  font-weight: 600 !important;
  text-align: center;
}

.mobile-nav-cloud:hover {
  background: linear-gradient(90deg, #34d399, #22d3ee) !important;
  color: #fff !important;
}

@media (max-width: 899px) {
  .header-ghost span { display: none; }
}

/* ── Hero ───────────────────────────────────────────────────────────────── */
.gradient-mesh {
  position: relative;
  overflow: hidden;
  background:
    radial-gradient(ellipse 80% 50% at 20% 0%, rgba(16, 185, 129, 0.12) 0%, transparent 60%),
    radial-gradient(ellipse 60% 40% at 80% 100%, rgba(6, 182, 212, 0.08) 0%, transparent 60%);
}

.hero-inner {
  position: relative;
  width: min(80rem, 100%);
  margin: 0 auto;
  padding: 5rem 1rem 6rem;
}

@media (min-width: 640px) {
  .hero-inner {
    padding-left: 1.5rem;
    padding-right: 1.5rem;
    padding-top: 7rem;
    padding-bottom: 8rem;
  }
}

@media (min-width: 1024px) {
  .hero-inner { padding-left: 2rem; padding-right: 2rem; }
}

.hero-copy {
  max-width: 56rem;
  margin: 0 auto;
  text-align: center;
}

.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 1.5rem;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent);
  background: color-mix(in srgb, hsl(var(--primary)) 10%, transparent);
  padding: 0.375rem 1rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: hsl(var(--primary));
}

.hero-badge-dot {
  width: 0.375rem;
  height: 0.375rem;
  border-radius: 999px;
  background: hsl(var(--primary));
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}

.hero-title {
  margin: 0;
  font-size: clamp(2.25rem, 5vw, 3.5rem);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.1;
  color: hsl(210 40% 92%);
}

.hero-emphasis {
  background: linear-gradient(90deg, hsl(var(--primary)), #22d3ee);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.hero-lede {
  margin: 1.25rem auto 0;
  max-width: 40rem;
  color: hsl(var(--muted-foreground));
  font-size: 1.125rem;
  line-height: 1.6;
}

.hero-cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  margin-top: 2.5rem;
}

@media (min-width: 640px) {
  .hero-cta { flex-direction: row; }
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border: 0;
  border-radius: 0.75rem;
  padding: 0.75rem 1.5rem;
  font: inherit;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  transition: transform 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.btn:hover { text-decoration: none; }

.btn-primary {
  background: hsl(var(--primary));
  color: hsl(var(--primary-foreground));
  box-shadow: 0 10px 25px color-mix(in srgb, hsl(var(--primary)) 25%, transparent);
}

.btn-primary:hover {
  background: color-mix(in srgb, hsl(var(--primary)) 90%, white);
  transform: translateY(-1px);
}

.btn-secondary {
  background: hsl(var(--background));
  color: hsl(var(--foreground));
  border: 1px solid hsl(var(--border));
  box-shadow: 0 1px 2px rgba(0,0,0,0.2);
}

.btn-secondary:hover {
  background: hsl(var(--muted));
}

.hero-stats {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 2rem;
  margin-top: 3.5rem;
  font-size: 0.875rem;
  color: hsl(var(--muted-foreground));
}

.hero-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.125rem;
}

.hero-stat-value {
  font-size: 1.5rem;
  font-weight: 900;
  color: hsl(var(--foreground));
}

.hero-footnote {
  margin: 2.5rem auto 0;
  max-width: 36rem;
  text-align: center;
  font-size: 0.75rem;
  line-height: 1.6;
  color: hsl(var(--muted-foreground));
}

/* ── Content width helpers ──────────────────────────────────────────────── */
.content {
  width: min(80rem, 100%);
  margin: 0 auto;
  padding: 0 1rem;
}

@media (min-width: 640px) {
  .content { padding-left: 1.5rem; padding-right: 1.5rem; }
}

@media (min-width: 1024px) {
  .content { padding-left: 2rem; padding-right: 2rem; }
}

.section {
  padding: 3.5rem 0;
}

.section-title {
  margin: 0 0 0.75rem;
  font-size: 1.5rem;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.section-lede {
  margin: 0 0 1.5rem;
  max-width: 40rem;
  color: hsl(var(--muted-foreground));
  font-size: 1rem;
  line-height: 1.6;
}

.card-grid {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
}

.card {
  background: color-mix(in srgb, hsl(var(--card)) 92%, transparent);
  border: 1px solid hsl(var(--border));
  border-radius: 1rem;
  padding: 1.15rem 1.2rem;
}

.card h3 {
  margin: 0 0 0.55rem;
  font-size: 1rem;
  letter-spacing: -0.01em;
}

.card p, .card li {
  color: hsl(var(--muted-foreground));
  line-height: 1.5;
  font-size: 0.92rem;
}

.card ol, .card ul {
  margin: 0;
  padding-left: 1.1rem;
}

code, .mono {
  font-family: var(--font-mono);
  font-size: 0.84em;
}

pre {
  margin: 0.75rem 0 0;
  padding: 0.85rem 0.95rem;
  overflow: auto;
  border-radius: 0.7rem;
  background: hsl(222 47% 4%);
  border: 1px solid hsl(var(--border));
  color: #d1fae5;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  line-height: 1.45;
}

.table-wrap {
  overflow: auto;
  border: 1px solid hsl(var(--border));
  border-radius: 1rem;
  background: hsl(var(--card));
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

th, td {
  text-align: left;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid hsl(var(--border));
  vertical-align: top;
}

th {
  color: hsl(var(--muted-foreground));
  font-weight: 500;
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

tr:last-child td { border-bottom: 0; }

.pill {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 0.15rem 0.55rem;
  background: color-mix(in srgb, hsl(var(--primary)) 14%, transparent);
  color: #6ee7b7;
  font-size: 0.72rem;
  font-weight: 600;
}

.playground {
  display: grid;
  gap: 1rem;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
}

@media (max-width: 860px) {
  .playground { grid-template-columns: 1fr; }
}

label {
  display: block;
  font-size: 0.82rem;
  color: hsl(var(--muted-foreground));
  margin-bottom: 0.35rem;
}

input, select, textarea {
  width: 100%;
  border-radius: 0.65rem;
  border: 1px solid hsl(var(--border));
  background: hsl(222 47% 4%);
  color: hsl(var(--foreground));
  padding: 0.7rem 0.8rem;
  font: inherit;
}

textarea {
  min-height: 9rem;
  font-family: var(--font-mono);
  font-size: 0.8rem;
  resize: vertical;
}

.field { margin-bottom: 0.85rem; }

.stack { display: grid; gap: 0.75rem; }

.cta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.status {
  min-height: 1.25rem;
  font-size: 0.85rem;
  color: hsl(var(--muted-foreground));
}

.status.error { color: #fca5a5; }
.status.ok { color: #6ee7b7; }

.consent-shell {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 1.5rem;
}

.consent-card {
  width: min(28rem, 100%);
}

/* ── Footer ─────────────────────────────────────────────────────────────── */
.site-footer {
  border-top: 1px solid hsl(217 33% 18%);
  background: hsl(222 47% 4%);
}

.site-footer-inner {
  width: min(80rem, 100%);
  margin: 0 auto;
  padding: 3rem 1rem;
}

@media (min-width: 640px) {
  .site-footer-inner { padding-left: 1.5rem; padding-right: 1.5rem; }
}

@media (min-width: 1024px) {
  .site-footer-inner { padding-left: 2rem; padding-right: 2rem; }
}

.footer-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2rem;
}

@media (min-width: 768px) {
  .footer-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

.footer-blurb {
  margin: 0.75rem 0 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.875rem;
  line-height: 1.6;
}

.footer-meta-links {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 1rem;
}

.footer-meta-links a,
.footer-col a {
  color: hsl(var(--muted-foreground));
  font-size: 0.875rem;
  text-decoration: none;
}

.footer-meta-links a:hover,
.footer-col a:hover {
  color: hsl(var(--foreground));
  text-decoration: none;
}

.footer-col h3 {
  margin: 0;
  color: hsl(var(--foreground));
  font-size: 0.875rem;
  font-weight: 600;
}

.footer-col ul {
  list-style: none;
  margin: 1rem 0 0;
  padding: 0;
  display: grid;
  gap: 0.5rem;
}

.footer-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: 2.5rem;
  padding-top: 2rem;
  border-top: 1px solid hsl(var(--border));
}

@media (min-width: 640px) {
  .footer-bar { flex-direction: row; }
}

.footer-bar p,
.footer-bar span {
  margin: 0;
  color: hsl(var(--muted-foreground));
  font-size: 0.875rem;
}

.footer-legal {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.footer-legal a {
  color: hsl(var(--muted-foreground));
  font-size: 0.875rem;
  text-decoration: none;
}

.footer-legal a:hover {
  color: hsl(var(--foreground));
  text-decoration: none;
}
`

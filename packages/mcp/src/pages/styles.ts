/**
 * Shared Limetry brand CSS for MCP HTML surfaces.
 *
 * @packageDocumentation
 */

/**
 * Inline stylesheet matching `@limetry/ui` / limetry.org dark brand tokens.
 */
export const brandStyles = `
@import url("https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap");

:root {
  color-scheme: dark;
  --background: #070d1a;
  --foreground: #f1f5f9;
  --card: #0d1525;
  --card-border: #1e293b;
  --muted: #94a3b8;
  --primary: #10b981;
  --primary-strong: #059669;
  --primary-soft: rgba(16, 185, 129, 0.14);
  --danger: #ef4444;
  --font-sans: "Geist", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, Menlo, monospace;
}

* { box-sizing: border-box; }

html, body {
  margin: 0;
  min-height: 100%;
  background:
    radial-gradient(1200px 600px at 10% -10%, rgba(16, 185, 129, 0.16), transparent 55%),
    radial-gradient(900px 500px at 90% 0%, rgba(56, 189, 248, 0.08), transparent 50%),
    var(--background);
  color: var(--foreground);
  font-family: var(--font-sans);
  -webkit-font-smoothing: antialiased;
}

a { color: var(--primary); text-decoration: none; }
a:hover { text-decoration: underline; }

.shell {
  width: min(68rem, calc(100% - 2rem));
  margin: 0 auto;
  padding: 1.5rem 0 3rem;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 2rem;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.65rem;
  color: inherit;
  text-decoration: none;
  font-weight: 600;
  letter-spacing: -0.02em;
}

.brand-mark {
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.4rem;
  background: linear-gradient(145deg, #34d399, #059669);
  display: grid;
  place-items: center;
  color: #042f2e;
  font-size: 0.95rem;
  font-weight: 700;
}

.nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.85rem 1.1rem;
  color: var(--muted);
  font-size: 0.9rem;
}

.hero {
  display: grid;
  gap: 1rem;
  margin-bottom: 2rem;
}

.eyebrow {
  color: var(--primary);
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

h1 {
  margin: 0;
  font-size: clamp(2rem, 4vw, 2.75rem);
  line-height: 1.1;
  letter-spacing: -0.03em;
}

.lede {
  margin: 0;
  max-width: 40rem;
  color: var(--muted);
  font-size: 1.05rem;
  line-height: 1.55;
}

.cta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-top: 0.35rem;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  border: 0;
  border-radius: 0.65rem;
  padding: 0.7rem 1rem;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
}

.btn-primary {
  background: var(--primary);
  color: #042f2e;
}

.btn-primary:hover { background: #34d399; text-decoration: none; }

.btn-ghost {
  background: transparent;
  color: var(--foreground);
  border: 1px solid var(--card-border);
}

.btn-ghost:hover { border-color: var(--primary); text-decoration: none; }

.grid {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(17rem, 1fr));
  margin: 1.5rem 0 2rem;
}

.card {
  background: color-mix(in srgb, var(--card) 92%, transparent);
  border: 1px solid var(--card-border);
  border-radius: 1rem;
  padding: 1.15rem 1.2rem;
  backdrop-filter: blur(8px);
}

.card h2, .card h3 {
  margin: 0 0 0.55rem;
  font-size: 1rem;
  letter-spacing: -0.01em;
}

.card p, .card li {
  color: var(--muted);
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
  background: #050a14;
  border: 1px solid var(--card-border);
  color: #d1fae5;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  line-height: 1.45;
}

.section-title {
  margin: 2rem 0 0.75rem;
  font-size: 1.2rem;
  letter-spacing: -0.02em;
}

.table-wrap {
  overflow: auto;
  border: 1px solid var(--card-border);
  border-radius: 1rem;
  background: var(--card);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

th, td {
  text-align: left;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--card-border);
  vertical-align: top;
}

th { color: var(--muted); font-weight: 500; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
tr:last-child td { border-bottom: 0; }

.pill {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 0.15rem 0.55rem;
  background: var(--primary-soft);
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
  color: var(--muted);
  margin-bottom: 0.35rem;
}

input, select, textarea {
  width: 100%;
  border-radius: 0.65rem;
  border: 1px solid var(--card-border);
  background: #050a14;
  color: var(--foreground);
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

.status {
  min-height: 1.25rem;
  font-size: 0.85rem;
  color: var(--muted);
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

.footer {
  margin-top: 2.5rem;
  color: var(--muted);
  font-size: 0.85rem;
}
`

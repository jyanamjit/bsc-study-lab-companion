# B.Sc. Study & Lab Companion

A clean, responsive, single-page academic AI study partner built for undergraduate B.Sc. students — **zero backend, zero tracking, 100% Bring Your Own Key (BYOK)**.

Anyone can open the live site, paste their own Gemini API key from Google AI Studio, attach lecture PDFs or raw lab CSVs, and immediately study with verified Python calculations.

> **Live Demo:** `https://jyanamjit.github.io/bsc-study-lab-companion/`

---

## Features

- **Privacy-First BYOK Auth**
  - No API key is hardcoded anywhere in this repository.
  - Keys are stored strictly in browser `sessionStorage` and sent directly from your browser to Google's API (`https://generativelanguage.googleapis.com/v1beta/interactions`).
  - Closing the browser tab or clicking **Clear Key** immediately removes it.
- **Dual Gemini Interactions API Engines**
  - **Gemini Helium (`gemini-helium`)** *(default, free & paid tiers)* — supports configurable `thinking_level` (`medium` / `high`), native PDF input, thought summaries, and Google's Python `code_execution` sandbox (with `numpy`, `scipy`, `pandas`, `matplotlib`, `sympy`, etc.).
  - **Antigravity Managed Agent (`antigravity-preview-09-2026`)** — provisions a remote Linux sandbox (`environment="remote"`). Because the managed agent adjusts reasoning dynamically and accepts text/images directly, PDF text is extracted locally in the browser using **PDF.js**, and Balanced/Deep Analysis maps to `gemini-4-hydrogen` / `gemini-4-neon`.
- **Subject Focus Selector** — `General B.Sc.`, `Biotechnology & Life Sciences`, `Chemistry`, `Physics`, `Computer Science & Data`.
- **5 One-Click Preset Modes**
  1. **5-Line Exam Revision** — Crisp high-yield points, definitions, formulas, and exam traps.
  2. **Viva Simulator** — External examiner mode that asks **one** question at a time, grades your reply `/10`, gives the ideal answer, and advances.
  3. **Lab & Data Analyzer** — Python-verified means, SD/SEM, curve fits, Matplotlib plots, troubleshooting, and reagent/step roles. Includes a **Try sample CSV** button (enzyme kinetics) so visitors can test immediately!
  4. **Paper to Seminar** — Objective, Methodology, Key Results, Limitations, Future Scope, and probable faculty Q&A.
  5. **Explain Simply First** — Everyday analogy first, followed by full B.Sc. university exam-level rigor.
- **Academic-Grade Rendering & Exports**
  - GFM tables, syntax-highlighted code blocks (with Copy button), LaTeX math via **KaTeX**, collapsible Reasoning Summary & Python execution drawers, and inline Matplotlib plots.
  - **Copy Response**, **Download as Markdown (`.md`)** on every reply, and **Export Full Notes (`.md`)** for the whole session.
  - Light (**Warm Paper & Lab Teal**) and Dark (**Night Lab**) themes + mobile-friendly drawer layout + clean browser print-to-PDF support.
- **Full Appearance & Settings Customizer** (gear icon in top bar)
  - **Theme Mode:** Light, Dark, or System (follows OS preference).
  - **6 Surface Looks:** Warm Paper, Crisp Pure, Sepia Reader, Midnight Lab, Obsidian Ink, and Soft Glass.
  - **Accent Color:** 8 curated science-inspired swatches plus a custom hex color picker with automatic contrast calculation.
  - **Typography:** 6 body fonts (`Inter`, `DM Sans`, `Plus Jakarta Sans`, `Lexend`, `Source Serif 4`, `JetBrains Mono`), 5 heading fonts (`Instrument Serif`, `Newsreader`, `Space Grotesk`, `Plus Jakarta Sans`, `Inter`), font size slider (`13–18px`), and line spacing.
  - **Layout & Comfort:** Reading width (`Focused` / `Default` / `Wide` / `Full`), corner roundness (`Sharp` / `Balanced` / `Soft`), message style (`Cards` / `Outlined` / `Minimal`), UI density (`Compact` / `Default` / `Relaxed`), visibility toggles, and 1-click Reset. Visual preferences save locally in `localStorage` while API keys remain strictly in `sessionStorage`.
- **My Notes & Q&A Vault** (private `localStorage` + `IndexedDB` workspace tab)
  - Switch between **Tutor Chat** and **My Notes & Q&A** anytime (with a live total item counter badge).
  - Save any tutor reply directly with **Save Note** or **Save Q&A**, or create/edit entries manually with Markdown, tables, code, and LaTeX math (`$...$`).
  - **Persistent PDF & File Storage (`IndexedDB`):** Upload `.pdf`, `.csv`, `.txt`, and `.md` files (up to `20 MB` each) from either the sidebar or **+ Store PDF / File** in the Vault. Files persist across page reloads with **Open PDF**, **Download**, **Ask Tutor** (1-click re-attach to chat), and **Delete**.
  - **Active Recall Q&A Bank:** Answers collapse behind a **Show / Hide Answer** toggle (plus **Toggle all answers**) for viva and exam self-quizzing.
  - Organize by **Subject**, **Type** (`All` / `Notes` / `Q&A Bank` / `PDFs & Files` / `Pinned`), **#tags**, and instant search.
  - Export filtered/all notes & Q&As as formatted **Markdown (`.md`)**, download a **JSON backup (`.json`)**, and **Import (`.json`)** anytime across devices.

---

## How to Host & Share It for Free

### Option 1: GitHub Pages (Recommended — Zero Build Step)
1. Fork or clone this repository into your own GitHub account.
2. Go to your repository's **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. After ~1 minute, your live link will be ready at:
   ```
   https://<your-username>.github.io/<repo-name>/
   ```
6. Share that URL with classmates or on LinkedIn!

### Option 2: Vercel
1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repo.
2. Leave Framework Preset as **Other** (no build command or output directory needed).
3. Click **Deploy**.

### Option 3: Netlify
1. Go to [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project**.
2. Select your GitHub repo, leave build command blank, and set publish directory to `.`.
3. Click **Deploy site**.

---

## Running Locally

Because this is pure HTML/CSS/JavaScript with zero build step, any static server works:

```bash
git clone https://github.com/jyanamjit/bsc-study-lab-companion.git
cd bsc-study-lab-companion
python3 -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

---

## Getting a Gemini API Key (For Users)

1. Visit **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)**.
2. Sign in with your Google account and click **Create API key**.
3. **Recommended safety step:** Use a free-tier key or set a monthly spending cap in Google AI Studio / Google Cloud Billing before pasting it into any browser app.
4. Paste your key into the top bar of the app and click **Save Key**.

---

## Privacy & Security

- **100% client-side:** There is no backend server, database, telemetry, or analytics script.
- **No key persistence across tabs:** Keys are saved only in `sessionStorage` (never `localStorage` or cookies).
- **Direct API calls:** Prompts and uploaded files go straight from your browser to `generativelanguage.googleapis.com`.
- **XSS protection:** Rendered Markdown is sanitized with DOMPurify before display.

---

## Project Structure

```text
bsc-study-lab-companion/
├── index.html   # App shell, BYOK bar, sidebar controls & CDN libraries
├── style.css    # Light/Dark academic design system & responsive styles
├── app.js       # Interactions API client, preset modes, file handling & rendering
├── .nojekyll    # Ensures clean static serving on GitHub Pages
├── LICENSE      # MIT License
└── README.md    # Setup, deployment & user guide
```

---

## License

Released under the [MIT License](LICENSE).

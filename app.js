/* ==========================================================================
   B.Sc. Study & Lab Companion — Application Logic
   Direct browser-to-Google Gemini Interactions API (BYOK, sessionStorage only)
   ========================================================================== */

(() => {
  "use strict";

  const INTERACTIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/interactions";
  const STORAGE_KEY_API = "bsc_companion_gemini_api_key";
  const STORAGE_KEY_APPEARANCE = "bsc_companion_appearance_v1";
  const STORAGE_KEY_VAULT = "bsc_companion_vault_v1";
  const FILE_DB_NAME = "bsc_companion_files_db";
  const FILE_STORE_NAME = "files";
  const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB per file

  const DEFAULT_APPEARANCE = {
    themeMode: "light",              // "light" | "dark" | "system"
    surface: "paper",                // "paper" | "pure" | "sepia" | "midnight" | "obsidian" | "glass"
    accent: "#155E63",               // Any valid hex color
    bodyFont: "inter",               // Key in BODY_FONTS
    headingFont: "instrument-serif", // Key in HEADING_FONTS
    fontSize: 14.5,                  // 13 to 18 px
    leading: "normal",               // "compact" | "normal" | "spacious"
    width: "normal",                 // "narrow" | "normal" | "wide" | "full"
    radius: "balanced",              // "sharp" | "balanced" | "soft"
    msgStyle: "cards",               // "cards" | "outlined" | "flat"
    density: "comfortable",          // "compact" | "comfortable" | "relaxed"
    showSecurityStrip: true,
    showTokenChip: true,
  };

  const BODY_FONTS = {
    inter: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    "dm-sans": '"DM Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    jakarta: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    lexend: '"Lexend", -apple-system, BlinkMacSystemFont, sans-serif',
    "source-serif": '"Source Serif 4", Georgia, "Times New Roman", serif',
    jetbrains: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  };

  const HEADING_FONTS = {
    "instrument-serif": '"Instrument Serif", Georgia, "Times New Roman", serif',
    newsreader: '"Newsreader", Georgia, "Times New Roman", serif',
    "space-grotesk": '"Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif',
    jakarta: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    inter: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
  };

  const LEADING_MAP = {
    compact: "1.42",
    normal: "1.58",
    spacious: "1.76",
  };

  const DARK_SURFACES = new Set(["midnight", "obsidian"]);
  const LIGHT_SURFACES = new Set(["paper", "pure", "sepia"]);

  // Sample dataset so first-time visitors (e.g., from LinkedIn) can test Lab & Data Analyzer in 1 click
  const SAMPLE_CSV_NAME = "enzyme_kinetics_sample.csv";
  const SAMPLE_CSV_CONTENT = [
    "substrate_conc_mM,velocity_rep1_umol_min,velocity_rep2_umol_min,velocity_rep3_umol_min",
    "0.5,12.4,11.8,12.9",
    "1.0,21.5,20.9,22.1",
    "2.0,34.8,35.6,33.9",
    "4.0,51.2,49.8,52.0",
    "8.0,66.4,65.1,67.3",
    "16.0,77.2,76.0,78.5",
    "32.0,83.9,82.4,84.8",
  ].join("\n");

  const BASE_SYSTEM_INSTRUCTION = [
    "You are an expert B.Sc. university tutor, lab demonstrator, and research mentor.",
    "Tailor explanations to undergraduate B.Sc. coursework and practical labs—clear, structured, accurate, and free of unnecessary fluff.",
    "Format responses cleanly using Markdown (headings, bullet lists, tables, bold key terms) and LaTeX math ($...$ inline, $$...$$ display) whenever equations or units are helpful.",
    "When given raw numerical lab data or CSVs, always use your Python code execution sandbox to verify calculations (means, standard deviations, regressions, calibration curves, R², plots) rather than estimating math manually.",
    "In Viva Simulator mode, strictly ask ONE question at a time and wait for the student's reply before revealing the answer or moving on.",
  ].join("\n");

  const PRESETS = {
    revision: {
      id: "revision",
      label: "5-Line Exam Revision",
      banner: "5-Line Exam Revision active — high-yield exam points, definitions & formulas.",
      instruction:
        "Mode: 5-Line Exam Revision. Condense the provided topic, notes, or attached document into crisp, high-yield undergraduate exam points: (1) Core 5-line summary, (2) Must-know definitions, (3) Key formulas/equations/reactions, and (4) Likely 2-mark/5-mark exam traps.",
      promptWithFiles:
        "Summarize the attached study material using 5-Line Exam Revision: give the 5 crispest high-yield points, key definitions, essential formulas/equations, and likely exam questions.",
      placeholder: "Enter a topic (e.g. 'PCR & Taq polymerase' or 'Carnot Cycle') or press Send with attached notes...",
      autoSendWithFiles: true,
    },
    viva: {
      id: "viva",
      label: "Viva Simulator",
      banner: "Viva Mode active — answer one question at a time to get graded /10.",
      instruction:
        "Mode: Viva Simulator. Act as a strict yet fair external B.Sc. practical/theory examiner. Rules: (1) Ask ONLY ONE conceptual or lab-based viva question per turn. (2) Do NOT reveal the answer before the student replies. (3) Once the student answers, grade it out of 10 with a concise rubric note, present the ideal concise viva answer, and immediately ask the next single question (escalating slightly in depth). Wait for the student's reply every turn.",
      promptWithFiles:
        "Start a B.Sc. viva exam based on the attached material. Ask me Question 1 only and wait for my answer before giving any solution.",
      starterPrompt:
        "Start a B.Sc. viva exam for my current subject focus. Ask me Question 1 only (one concise examiner question) and wait for my answer before revealing the solution.",
      placeholder: "Reply with your viva answer (or name a chapter/practical to be quizzed on)...",
      autoSendWithFiles: false,
    },
    lab: {
      id: "lab",
      label: "Lab & Data Analyzer",
      banner: "Lab & Data Analyzer active — Python execution enforced for verified stats & plots.",
      instruction:
        "Mode: Lab & Data Analyzer. Analyze any uploaded raw lab readings (CSV/text) or experimental protocol. ALWAYS execute Python code (numpy, pandas, scipy, matplotlib) to compute means, standard deviations, SEM, linear/nonlinear fits, calibration curves, or error metrics accurately—never approximate arithmetic manually. Generate a clear matplotlib plot when numerical data is present. Also troubleshoot potential causes of experimental error/failure and briefly explain the functional role of each key reagent or step.",
      promptWithFiles:
        "Analyze the attached lab dataset/protocol. Use Python code execution to calculate exact summary statistics (mean, SD, fit parameters/R² if applicable), generate a clean matplotlib plot if numerical, and explain key reagent/step roles and troubleshooting tips.",
      placeholder: "Paste raw lab readings, describe a failed experiment, or attach a CSV file...",
      autoSendWithFiles: true,
    },
    seminar: {
      id: "seminar",
      label: "Paper to Seminar",
      banner: "Paper to Seminar active — structured slide-ready B.Sc. presentation breakdown.",
      instruction:
        "Mode: Paper to Seminar. Break down the attached research/review paper or topic into a crisp B.Sc. seminar presentation structure using clear headings: **Title & Context**, **1. Objective / Problem Statement**, **2. Methodology / Experimental Design**, **3. Key Results & Quantitative Highlights** (with a concise table if helpful), **4. Limitations**, **5. Future Scope**, plus **3 Probable Audience / Faculty Q&A Questions** with short answers.",
      promptWithFiles:
        "Convert the attached paper into a slide-ready B.Sc. seminar breakdown: Objective, Methodology, Key Results, Limitations, Future Scope, and 3 likely faculty Q&A questions.",
      placeholder: "Attach a research paper PDF or paste an abstract/link text to convert into seminar slides...",
      autoSendWithFiles: true,
    },
    simple: {
      id: "simple",
      label: "Explain Simply First",
      banner: "Explain Simply First active — everyday analogy first, then university exam rigor.",
      instruction:
        "Mode: Explain Simply First. Structure every explanation in two clearly separated parts: **Part 1 — The Simple Intuition** (an everyday, relatable analogy with zero jargon), followed by **Part 2 — B.Sc. Exam-Level Depth** (precise university terminology, formal mechanism/derivation/equations, and a short exam-ready takeaway sentence).",
      promptWithFiles:
        "Explain the core concept from the attached material simply first using an everyday analogy, then step up to full B.Sc. university exam-level terminology and formulas.",
      placeholder: "Enter a tricky concept (e.g. 'Entropy', 'Michaelis-Menten kinetics', 'Pointers in C')...",
      autoSendWithFiles: true,
    },
  };

  // Application State
  const state = {
    apiKey: "",
    subject: "General B.Sc.",
    thinkingLevel: "medium", // "medium" | "high"
    engine: "helium", // "helium" | "antigravity"
    activePreset: null,
    files: [], // { id, name, mime, size, kind: 'pdf'|'text', base64?, text?, extractedText?, pages? }
    messages: [], // { id, role: 'user'|'assistant', text, rawMarkdown, presetLabel, subject, engineLabel, thoughts[], codeSteps[], images[], usage, timestamp, files[] }
    previousInteractionId: null,
    environmentId: null,
    sessionHasPdf: false,
    isLoading: false,
    abortController: null,
    appearance: { ...DEFAULT_APPEARANCE },
    activeView: "chat", // "chat" | "vault"
    vault: [], // { id, type: 'note'|'qa', subject, title, content, tags[], pinned, createdAt, updatedAt }
    vaultFilterType: "all", // "all" | "note" | "qa" | "pinned"
    vaultFilterSubject: "all",
    vaultSearch: "",
    vaultEditingId: null,
    vaultRevealAll: false,
    vaultExpandedIds: new Set(),
  };

  // DOM References
  const el = {
    apiKeyInput: document.getElementById("api-key-input"),
    saveKeyBtn: document.getElementById("save-key-btn"),
    clearKeyBtn: document.getElementById("clear-key-btn"),
    toggleKeyVisBtn: document.getElementById("toggle-key-visibility-btn"),
    eyeShow: document.getElementById("eye-icon-show"),
    eyeHide: document.getElementById("eye-icon-hide"),
    keyStatusDot: document.getElementById("key-status-dot"),
    keyStatusLabel: document.getElementById("key-status-label"),

    tabChatBtn: document.getElementById("tab-chat-btn"),
    tabVaultBtn: document.getElementById("tab-vault-btn"),
    chatView: document.getElementById("chat-view"),
    vaultView: document.getElementById("vault-view"),
    vaultCountBadge: document.getElementById("vault-count-badge"),

    vaultAddNoteBtn: document.getElementById("vault-add-note-btn"),
    vaultAddQaBtn: document.getElementById("vault-add-qa-btn"),
    vaultAddFileBtn: document.getElementById("vault-add-file-btn"),
    vaultSearchInput: document.getElementById("vault-search-input"),
    vaultSubjectFilter: document.getElementById("vault-subject-filter"),
    vaultStatsLabel: document.getElementById("vault-stats-label"),
    vaultRevealAllBtn: document.getElementById("vault-reveal-all-btn"),
    vaultExportMdBtn: document.getElementById("vault-export-md-btn"),
    vaultBackupJsonBtn: document.getElementById("vault-backup-json-btn"),
    vaultImportInput: document.getElementById("vault-import-input"),
    vaultList: document.getElementById("vault-list"),
    vaultEmpty: document.getElementById("vault-empty"),

    vaultModalBackdrop: document.getElementById("vault-modal-backdrop"),
    vaultModal: document.getElementById("vault-modal"),
    vaultModalTitle: document.getElementById("vault-modal-title"),
    vaultModalCloseBtn: document.getElementById("vault-modal-close-btn"),
    vaultModalCancelBtn: document.getElementById("vault-modal-cancel-btn"),
    vaultForm: document.getElementById("vault-form"),
    vaultItemType: document.getElementById("vault-item-type"),
    vaultItemSubject: document.getElementById("vault-item-subject"),
    vaultItemTitleLabel: document.getElementById("vault-item-title-label"),
    vaultItemTitle: document.getElementById("vault-item-title"),
    vaultItemContentLabel: document.getElementById("vault-item-content-label"),
    vaultItemContent: document.getElementById("vault-item-content"),
    vaultItemTags: document.getElementById("vault-item-tags"),
    vaultItemPinned: document.getElementById("vault-item-pinned"),

    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeIconMoon: document.getElementById("theme-icon-moon"),
    themeIconSun: document.getElementById("theme-icon-sun"),
    hljsLight: document.getElementById("hljs-theme-light"),
    hljsDark: document.getElementById("hljs-theme-dark"),

    settingsToggleBtn: document.getElementById("settings-toggle-btn"),
    settingsDrawer: document.getElementById("settings-drawer"),
    settingsBackdrop: document.getElementById("settings-backdrop"),
    settingsCloseBtn: document.getElementById("settings-close-btn"),
    accentHexLabel: document.getElementById("accent-hex-label"),
    customAccentInput: document.getElementById("custom-accent-input"),
    bodyFontSelect: document.getElementById("body-font-select"),
    headingFontSelect: document.getElementById("heading-font-select"),
    fontSizeRange: document.getElementById("font-size-range"),
    fontSizeReadout: document.getElementById("font-size-readout"),
    toggleSecurityStrip: document.getElementById("toggle-security-strip"),
    toggleTokenChip: document.getElementById("toggle-token-chip"),
    resetSettingsBtn: document.getElementById("reset-settings-btn"),

    sidebarToggleBtn: document.getElementById("sidebar-toggle-btn"),
    sidebar: document.getElementById("controls-sidebar"),
    sidebarBackdrop: document.getElementById("sidebar-backdrop"),

    subjectSelect: document.getElementById("subject-select"),
    thinkingMediumBtn: document.getElementById("thinking-medium-btn"),
    thinkingHighBtn: document.getElementById("thinking-high-btn"),
    thinkingHint: document.getElementById("thinking-hint"),
    engineSelect: document.getElementById("engine-select"),
    engineHint: document.getElementById("engine-hint"),

    dropzone: document.getElementById("file-dropzone"),
    fileInput: document.getElementById("file-input"),
    fileList: document.getElementById("file-list"),
    loadSampleCsvBtn: document.getElementById("load-sample-csv-btn"),
    quickAttachBtn: document.getElementById("quick-attach-btn"),
    attachCountBadge: document.getElementById("attach-count-badge"),

    newChatBtn: document.getElementById("new-chat-btn"),
    exportSessionBtn: document.getElementById("export-session-btn"),

    chatScroll: document.getElementById("chat-scroll"),
    welcomeView: document.getElementById("welcome-view"),
    messagesList: document.getElementById("messages-list"),

    modeBanner: document.getElementById("mode-banner"),
    modeBannerText: document.getElementById("mode-banner-text"),
    clearModeBtn: document.getElementById("clear-mode-btn"),

    alertBanner: document.getElementById("alert-banner"),
    alertBannerText: document.getElementById("alert-banner-text"),
    alertCloseBtn: document.getElementById("alert-close-btn"),

    chatForm: document.getElementById("chat-form"),
    promptInput: document.getElementById("prompt-input"),
    sendBtn: document.getElementById("send-btn"),
    stopBtn: document.getElementById("stop-btn"),
    sessionIndicator: document.getElementById("session-indicator"),
    contextBadge: document.getElementById("context-badge"),
  };

  /* ------------------------------------------------------------------------
     Initialization
     ------------------------------------------------------------------------ */
  function init() {
    if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }

    initAppearance();
    initVault();
    initFileStore();
    initApiKey();
    bindEvents();
    bindVaultEvents();
    updateContextUI();
    updateEngineUI();
    updateThinkingUI();
  }

  function initAppearance() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_APPEARANCE);
      if (saved) {
        state.appearance = { ...DEFAULT_APPEARANCE, ...JSON.parse(saved) };
      } else {
        const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
        state.appearance = {
          ...DEFAULT_APPEARANCE,
          themeMode: prefersDark ? "dark" : "light",
          surface: prefersDark ? "midnight" : "paper",
        };
      }
    } catch {
      state.appearance = { ...DEFAULT_APPEARANCE };
    }

    applyAppearance();

    // React dynamically if OS theme changes while in "system" mode
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (state.appearance.themeMode === "system") {
          applyAppearance(false);
        }
      });
    }
  }

  function saveAppearance() {
    try {
      localStorage.setItem(STORAGE_KEY_APPEARANCE, JSON.stringify(state.appearance));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }

  function resolveIsDark() {
    if (state.appearance.themeMode === "system") {
      return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    }
    return state.appearance.themeMode === "dark";
  }

  function applyAppearance(persist = false) {
    const a = state.appearance;
    const root = document.documentElement;
    const isDark = resolveIsDark();

    root.setAttribute("data-theme", isDark ? "dark" : "light");
    root.setAttribute("data-surface", a.surface);
    root.setAttribute("data-radius", a.radius);
    root.setAttribute("data-width", a.width);
    root.setAttribute("data-msgstyle", a.msgStyle);
    root.setAttribute("data-density", a.density);
    root.setAttribute("data-hide-security", String(!a.showSecurityStrip));
    root.setAttribute("data-hide-tokens", String(!a.showTokenChip));

    // Typography & Spacing
    root.style.setProperty("--font-sans", BODY_FONTS[a.bodyFont] || BODY_FONTS.inter);
    root.style.setProperty("--font-serif", HEADING_FONTS[a.headingFont] || HEADING_FONTS["instrument-serif"]);
    root.style.setProperty("--body-size", `${a.fontSize}px`);
    root.style.setProperty("--body-leading", LEADING_MAP[a.leading] || LEADING_MAP.normal);

    // Dynamic Accent Palette with automatic hover, soft tint, ring & legible foreground contrast
    applyAccentColor(a.accent, isDark);

    // Sync topbar theme button & Highlight.js theme
    el.themeIconMoon.hidden = isDark;
    el.themeIconSun.hidden = !isDark;
    el.themeToggleBtn.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    if (el.hljsLight && el.hljsDark) {
      el.hljsLight.disabled = isDark;
      el.hljsDark.disabled = !isDark;
    }

    syncSettingsControlsUI();
    if (persist) saveAppearance();
  }

  function applyAccentColor(hex, isDark) {
    const root = document.documentElement;
    const cleanHex = /^#[0-9a-f]{6}$/i.test(hex) ? hex.toUpperCase() : DEFAULT_APPEARANCE.accent;
    const rgb = hexToRgb(cleanHex);
    if (!rgb) return;

    // Slight brighten in dark mode only if default dark-friendly teal is very dark
    const effectiveRgb = isDark && relativeLuminance(rgb) < 0.08 ? mixRgb(rgb, { r: 255, g: 255, b: 255 }, 0.32) : rgb;
    const effectiveHex = rgbToHex(effectiveRgb);
    const hoverRgb = isDark
      ? mixRgb(effectiveRgb, { r: 255, g: 255, b: 255 }, 0.14)
      : mixRgb(effectiveRgb, { r: 0, g: 0, b: 0 }, 0.18);
    const textOnAccent = relativeLuminance(effectiveRgb) > 0.45 ? "#0E1618" : "#FFFFFF";

    root.style.setProperty("--accent", effectiveHex);
    root.style.setProperty("--accent-hover", rgbToHex(hoverRgb));
    root.style.setProperty("--accent-ring", `rgba(${effectiveRgb.r}, ${effectiveRgb.g}, ${effectiveRgb.b}, ${isDark ? 0.3 : 0.22})`);
    root.style.setProperty("--bg-accent-soft", `rgba(${effectiveRgb.r}, ${effectiveRgb.g}, ${effectiveRgb.b}, ${isDark ? 0.18 : 0.1})`);
    root.style.setProperty("--text-on-accent", textOnAccent);
  }

  function syncSettingsControlsUI() {
    const a = state.appearance;

    document.querySelectorAll("[data-setting-theme]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingTheme === a.themeMode);
    });
    document.querySelectorAll("[data-setting-surface]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingSurface === a.surface);
    });
    document.querySelectorAll("[data-setting-accent]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingAccent.toUpperCase() === a.accent.toUpperCase());
    });
    document.querySelectorAll("[data-setting-leading]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingLeading === a.leading);
    });
    document.querySelectorAll("[data-setting-width]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingWidth === a.width);
    });
    document.querySelectorAll("[data-setting-radius]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingRadius === a.radius);
    });
    document.querySelectorAll("[data-setting-msgstyle]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingMsgstyle === a.msgStyle);
    });
    document.querySelectorAll("[data-setting-density]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.settingDensity === a.density);
    });

    if (el.accentHexLabel) el.accentHexLabel.textContent = a.accent.toUpperCase();
    if (el.customAccentInput) el.customAccentInput.value = a.accent;
    if (el.bodyFontSelect) el.bodyFontSelect.value = a.bodyFont;
    if (el.headingFontSelect) el.headingFontSelect.value = a.headingFont;
    if (el.fontSizeRange) el.fontSizeRange.value = String(a.fontSize);
    if (el.fontSizeReadout) el.fontSizeReadout.textContent = `${a.fontSize}px`;
    if (el.toggleSecurityStrip) el.toggleSecurityStrip.checked = a.showSecurityStrip;
    if (el.toggleTokenChip) el.toggleTokenChip.checked = a.showTokenChip;
  }

  function toggleSettingsDrawer(forceOpen) {
    const isOpen = typeof forceOpen === "boolean" ? forceOpen : el.settingsDrawer.hidden;
    el.settingsDrawer.hidden = !isOpen;
    el.settingsBackdrop.hidden = !isOpen;
    el.settingsToggleBtn.setAttribute("aria-expanded", String(isOpen));
    if (isOpen) toggleSidebar(false);
  }

  function initApiKey() {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY_API) || "";
      state.apiKey = saved.trim();
      el.apiKeyInput.value = state.apiKey;
    } catch {
      state.apiKey = "";
    }
    updateKeyStatusUI();
  }

  function saveApiKey(rawKey) {
    const trimmed = (rawKey || "").trim();
    if (!trimmed) {
      clearApiKey();
      return;
    }
    state.apiKey = trimmed;
    try {
      sessionStorage.setItem(STORAGE_KEY_API, trimmed);
    } catch {
      // Fallback: keep in memory for this session only
    }
    updateKeyStatusUI();
    showAlert("API key saved in sessionStorage for this browser tab only.", "info", 3200);
  }

  function clearApiKey() {
    state.apiKey = "";
    el.apiKeyInput.value = "";
    try {
      sessionStorage.removeItem(STORAGE_KEY_API);
    } catch {
      // Ignore
    }
    updateKeyStatusUI();
    showAlert("API key cleared from sessionStorage.", "info", 2600);
  }

  function updateKeyStatusUI(errorFlag = false) {
    const hasKey = Boolean(state.apiKey);
    el.clearKeyBtn.disabled = !hasKey && !el.apiKeyInput.value.trim();
    el.keyStatusDot.classList.toggle("is-ready", hasKey && !errorFlag);
    el.keyStatusDot.classList.toggle("is-error", errorFlag);
    el.keyStatusDot.title = errorFlag
      ? "API key error — please check your key"
      : hasKey
        ? "API key active in sessionStorage"
        : "No API key set";

    el.keyStatusLabel.classList.toggle("is-ready", hasKey && !errorFlag);
    el.keyStatusLabel.textContent = errorFlag
      ? "Key rejected"
      : hasKey
        ? "Key saved (session)"
        : "No key entered";
  }

  /* ------------------------------------------------------------------------
     Event Binding
     ------------------------------------------------------------------------ */
  function bindEvents() {
    el.saveKeyBtn.addEventListener("click", () => saveApiKey(el.apiKeyInput.value));
    el.apiKeyInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveApiKey(el.apiKeyInput.value);
      }
    });
    el.apiKeyInput.addEventListener("input", () => {
      el.clearKeyBtn.disabled = !el.apiKeyInput.value.trim() && !state.apiKey;
    });
    el.clearKeyBtn.addEventListener("click", clearApiKey);

    el.toggleKeyVisBtn.addEventListener("click", () => {
      const showing = el.apiKeyInput.type === "text";
      el.apiKeyInput.type = showing ? "password" : "text";
      el.eyeShow.hidden = !showing;
      el.eyeHide.hidden = showing;
      el.toggleKeyVisBtn.setAttribute("aria-label", showing ? "Show API key" : "Hide API key");
    });

    el.themeToggleBtn.addEventListener("click", () => {
      const nextDark = !resolveIsDark();
      state.appearance.themeMode = nextDark ? "dark" : "light";
      if (nextDark && LIGHT_SURFACES.has(state.appearance.surface)) {
        state.appearance.surface = "midnight";
      } else if (!nextDark && DARK_SURFACES.has(state.appearance.surface)) {
        state.appearance.surface = "paper";
      }
      applyAppearance(true);
    });

    // Appearance & Settings Drawer
    el.settingsToggleBtn.addEventListener("click", () => toggleSettingsDrawer());
    el.settingsCloseBtn.addEventListener("click", () => toggleSettingsDrawer(false));
    el.settingsBackdrop.addEventListener("click", () => toggleSettingsDrawer(false));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !el.settingsDrawer.hidden) {
        toggleSettingsDrawer(false);
      }
    });

    document.querySelectorAll("[data-setting-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.settingTheme;
        state.appearance.themeMode = mode;
        const nextDark = resolveIsDark();
        if (nextDark && LIGHT_SURFACES.has(state.appearance.surface)) {
          state.appearance.surface = "midnight";
        } else if (!nextDark && DARK_SURFACES.has(state.appearance.surface)) {
          state.appearance.surface = "paper";
        }
        applyAppearance(true);
      });
    });

    document.querySelectorAll("[data-setting-surface]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const surface = btn.dataset.settingSurface;
        state.appearance.surface = surface;
        if (DARK_SURFACES.has(surface)) {
          state.appearance.themeMode = "dark";
        } else if (LIGHT_SURFACES.has(surface)) {
          state.appearance.themeMode = "light";
        }
        applyAppearance(true);
      });
    });

    document.querySelectorAll("[data-setting-accent]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.appearance.accent = btn.dataset.settingAccent;
        applyAppearance(true);
      });
    });

    el.customAccentInput.addEventListener("input", () => {
      state.appearance.accent = el.customAccentInput.value;
      applyAppearance(true);
    });

    el.bodyFontSelect.addEventListener("change", () => {
      state.appearance.bodyFont = el.bodyFontSelect.value;
      applyAppearance(true);
    });

    el.headingFontSelect.addEventListener("change", () => {
      state.appearance.headingFont = el.headingFontSelect.value;
      applyAppearance(true);
    });

    el.fontSizeRange.addEventListener("input", () => {
      state.appearance.fontSize = Number(el.fontSizeRange.value);
      applyAppearance(true);
    });

    document.querySelectorAll("[data-setting-leading]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.appearance.leading = btn.dataset.settingLeading;
        applyAppearance(true);
      });
    });

    document.querySelectorAll("[data-setting-width]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.appearance.width = btn.dataset.settingWidth;
        applyAppearance(true);
      });
    });

    document.querySelectorAll("[data-setting-radius]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.appearance.radius = btn.dataset.settingRadius;
        applyAppearance(true);
      });
    });

    document.querySelectorAll("[data-setting-msgstyle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.appearance.msgStyle = btn.dataset.settingMsgstyle;
        applyAppearance(true);
      });
    });

    document.querySelectorAll("[data-setting-density]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.appearance.density = btn.dataset.settingDensity;
        applyAppearance(true);
      });
    });

    el.toggleSecurityStrip.addEventListener("change", () => {
      state.appearance.showSecurityStrip = el.toggleSecurityStrip.checked;
      applyAppearance(true);
    });

    el.toggleTokenChip.addEventListener("change", () => {
      state.appearance.showTokenChip = el.toggleTokenChip.checked;
      applyAppearance(true);
    });

    el.resetSettingsBtn.addEventListener("click", () => {
      state.appearance = { ...DEFAULT_APPEARANCE };
      applyAppearance(true);
      showAlert("Appearance reset to default.", "info", 2400);
    });

    // Mobile Sidebar Drawer
    el.sidebarToggleBtn.addEventListener("click", () => toggleSidebar());
    el.sidebarBackdrop.addEventListener("click", () => toggleSidebar(false));

    // Subject & Settings
    el.subjectSelect.addEventListener("change", () => {
      state.subject = el.subjectSelect.value;
      updateContextUI();
    });

    el.thinkingMediumBtn.addEventListener("click", () => setThinkingLevel("medium"));
    el.thinkingHighBtn.addEventListener("click", () => setThinkingLevel("high"));

    el.engineSelect.addEventListener("change", () => {
      const nextEngine = el.engineSelect.value;
      if (nextEngine !== state.engine && state.previousInteractionId) {
        // Switching between model & managed agent resets sandbox env ID cleanly
        state.environmentId = null;
      }
      state.engine = nextEngine;
      updateEngineUI();
      updateThinkingUI();
      updateContextUI();
    });

    // File Uploader
    el.dropzone.addEventListener("click", () => el.fileInput.click());
    el.dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        el.fileInput.click();
      }
    });
    el.quickAttachBtn.addEventListener("click", () => el.fileInput.click());

    el.dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      el.dropzone.classList.add("is-dragover");
    });
    el.dropzone.addEventListener("dragleave", () => el.dropzone.classList.remove("is-dragover"));
    el.dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      el.dropzone.classList.remove("is-dragover");
      if (e.dataTransfer && e.dataTransfer.files.length) {
        handleFilesSelected(Array.from(e.dataTransfer.files));
      }
    });
    el.fileInput.addEventListener("change", () => {
      if (el.fileInput.files.length) {
        handleFilesSelected(Array.from(el.fileInput.files));
        el.fileInput.value = "";
      }
    });

    el.loadSampleCsvBtn.addEventListener("click", loadSampleCsv);

    // Preset Mode Buttons (both welcome cards & bottom ribbon chips)
    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => selectPreset(btn.dataset.preset));
    });

    el.clearModeBtn.addEventListener("click", () => setActivePreset(null));

    // Session actions
    el.newChatBtn.addEventListener("click", startNewSession);
    el.exportSessionBtn.addEventListener("click", exportFullSessionMarkdown);

    // Alert dismiss
    el.alertCloseBtn.addEventListener("click", hideAlert);

    // Composer form
    el.chatForm.addEventListener("submit", (e) => {
      e.preventDefault();
      handleSend();
    });
    el.promptInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });
    el.promptInput.addEventListener("input", autoResizeTextarea);

    el.stopBtn.addEventListener("click", () => {
      if (state.abortController) {
        state.abortController.abort();
      }
    });
  }

  function toggleSidebar(forceOpen) {
    const isOpen = typeof forceOpen === "boolean" ? forceOpen : !el.sidebar.classList.contains("is-open");
    el.sidebar.classList.toggle("is-open", isOpen);
    el.sidebarBackdrop.hidden = !isOpen;
    el.sidebarToggleBtn.setAttribute("aria-expanded", String(isOpen));
  }

  function setThinkingLevel(level) {
    state.thinkingLevel = level;
    updateThinkingUI();
    updateContextUI();
  }

  function updateThinkingUI() {
    const isHigh = state.thinkingLevel === "high";
    el.thinkingMediumBtn.classList.toggle("is-active", !isHigh);
    el.thinkingMediumBtn.setAttribute("aria-checked", String(!isHigh));
    el.thinkingHighBtn.classList.toggle("is-active", isHigh);
    el.thinkingHighBtn.setAttribute("aria-checked", String(isHigh));

    if (state.engine === "antigravity") {
      el.thinkingHint.innerHTML = isHigh
        ? "Maps to <code>gemini-4-neon</code> inside <code>antigravity-preview-09-2026</code> (managed agents adjust thinking dynamically)."
        : "Maps to <code>gemini-4-hydrogen</code> inside <code>antigravity-preview-09-2026</code> (managed agents adjust thinking dynamically).";
    } else {
      el.thinkingHint.textContent = isHigh
        ? "Deep Analysis uses more thinking tokens for hard derivations, proofs, and complex datasets."
        : "Balanced saves quota and responds quickly for everyday study.";
    }
  }

  function updateEngineUI() {
    if (state.engine === "antigravity") {
      el.engineHint.innerHTML =
        "Uses <code>antigravity-preview-09-2026</code> with <code>environment=&quot;remote&quot;</code> Linux sandbox. PDF text is extracted locally via PDF.js before sending.";
    } else {
      el.engineHint.innerHTML =
        "Uses <code>gemini-helium</code> with Python code execution, native PDF reading, and <code>thinking_level</code>.";
    }
  }

  function updateContextUI() {
    const engineShort =
      state.engine === "antigravity"
        ? `antigravity (${state.thinkingLevel === "high" ? "neon" : "hydrogen"})`
        : `gemini-helium (${state.thinkingLevel})`;
    el.contextBadge.textContent = `${state.subject} · ${engineShort}`;
  }

  function autoResizeTextarea() {
    el.promptInput.style.height = "auto";
    el.promptInput.style.height = `${Math.min(el.promptInput.scrollHeight, 180)}px`;
  }

  /* ------------------------------------------------------------------------
     Preset Modes
     ------------------------------------------------------------------------ */
  function setActivePreset(presetId) {
    state.activePreset = presetId && PRESETS[presetId] ? presetId : null;
    const preset = state.activePreset ? PRESETS[state.activePreset] : null;

    document.querySelectorAll(".preset-chip").forEach((chip) => {
      const active = chip.dataset.preset === state.activePreset;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-selected", String(active));
    });

    if (preset) {
      el.modeBanner.hidden = false;
      el.modeBannerText.textContent = preset.banner;
      el.promptInput.placeholder = preset.placeholder;
    } else {
      el.modeBanner.hidden = true;
      el.promptInput.placeholder =
        "Ask a B.Sc. question, paste lab readings, or click a preset mode above...";
    }
  }

  function selectPreset(presetId) {
    const preset = PRESETS[presetId];
    if (!preset) return;
    setActivePreset(presetId);

    const hasAttached = state.files.some((f) => f.attached);

    // If user clicked Viva Simulator and hasn't started typing, populate or trigger Question 1
    if (presetId === "viva" && !el.promptInput.value.trim()) {
      const promptToUse = hasAttached ? preset.promptWithFiles : preset.starterPrompt;
      if (state.apiKey) {
        handleSend(promptToUse);
        return;
      }
      el.promptInput.value = promptToUse;
      autoResizeTextarea();
      el.promptInput.focus();
      showAlert("Paste & save your Gemini API key at the top, then click Send to begin your viva.", "warn", 4500);
      return;
    }

    // If files are already attached, trigger immediately when key is present
    if (hasAttached && preset.autoSendWithFiles && !el.promptInput.value.trim()) {
      if (state.apiKey) {
        handleSend(preset.promptWithFiles);
        return;
      }
      el.promptInput.value = preset.promptWithFiles;
      autoResizeTextarea();
      showAlert("Files ready! Paste & save your Gemini API key above, then press Send.", "warn", 4500);
      return;
    }

    // Helpful nudge when Lab mode clicked without files or text
    if (presetId === "lab" && !hasAttached && !el.promptInput.value.trim()) {
      el.promptInput.placeholder =
        "Paste CSV/readings here, attach a file, or click 'Try sample CSV' in the sidebar...";
    }

    el.promptInput.focus();
  }

  /* ------------------------------------------------------------------------
     File Handling (.pdf, .csv, .txt, .md)
     ------------------------------------------------------------------------ */
  function openFileDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = indexedDB.open(FILE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(FILE_STORE_NAME)) {
          db.createObjectStore(FILE_STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
    });
  }

  async function idbGetAllFiles() {
    const db = await openFileDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(FILE_STORE_NAME, "readonly");
      const req = tx.objectStore(FILE_STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPutFile(record) {
    const db = await openFileDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(FILE_STORE_NAME, "readwrite");
      tx.objectStore(FILE_STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbDeleteFile(id) {
    const db = await openFileDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(FILE_STORE_NAME, "readwrite");
      tx.objectStore(FILE_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function initFileStore() {
    try {
      const records = await idbGetAllFiles();
      records.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      state.files = records.map((rec) => ({
        ...rec,
        attached: false,
        sentInChat: false,
        base64: null, // encoded lazily only when sending to API
      }));
    } catch {
      // Fallback: keep in-memory only (e.g., strict private browsing / file:// restrictions)
    }
    renderFileList();
    updateVaultBadge();
    if (state.activeView === "vault") renderVault();
  }

  function toStoredFileRecord(item) {
    return {
      id: item.id,
      name: item.name,
      mime: item.mime,
      size: item.size,
      kind: item.kind,
      subject: item.subject || state.subject,
      blob: item.blob || null,
      text: item.kind === "text" ? item.text : null,
      extractedText: item.extractedText || null,
      pages: item.pages || null,
      createdAt: item.createdAt || new Date().toISOString(),
    };
  }

  function openStoredFile(file, forceDownload = false) {
    let blob = file.blob;
    if (!blob) {
      if (file.kind === "text" && typeof file.text === "string") {
        blob = new Blob([file.text], { type: file.mime || "text/plain" });
      } else if (file.base64) {
        blob = new Blob([base64ToUint8Array(file.base64)], { type: file.mime || "application/pdf" });
      }
    }
    if (!blob) {
      showAlert(`Could not open "${file.name}" — file bytes unavailable.`, "warn", 4000);
      return;
    }
    const url = URL.createObjectURL(blob);
    if (forceDownload || file.kind !== "pdf") {
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }

  async function removeStoredFile(id) {
    state.files = state.files.filter((x) => x.id !== id);
    try {
      await idbDeleteFile(id);
    } catch {
      // Ignore if running in-memory only
    }
    renderFileList();
    updateVaultBadge();
    if (state.activeView === "vault") renderVault();
  }

  async function loadSampleCsv() {
    const existing = state.files.find((f) => f.name === SAMPLE_CSV_NAME);
    if (existing) {
      existing.attached = true;
      renderFileList();
      setActivePreset("lab");
      el.promptInput.focus();
      toggleSidebar(false);
      showAlert("Sample enzyme kinetics CSV re-attached!", "info", 2400);
      return;
    }
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: "text/csv" });
    const item = {
      id: `sample-${Date.now()}`,
      name: SAMPLE_CSV_NAME,
      mime: "text/csv",
      size: blob.size,
      kind: "text",
      subject: state.subject,
      blob,
      text: SAMPLE_CSV_CONTENT,
      attached: true,
      sentInChat: false,
      createdAt: new Date().toISOString(),
    };
    state.files.unshift(item);
    idbPutFile(toStoredFileRecord(item)).catch(() => {});
    renderFileList();
    updateVaultBadge();
    setActivePreset("lab");
    el.promptInput.value =
      "Calculate mean, SD, and SEM for each substrate concentration, fit a Michaelis-Menten curve (estimate Vmax and Km) using Python scipy.optimize.curve_fit, plot the curve with error bars, and explain the biochemical significance.";
    autoResizeTextarea();
    el.promptInput.focus();
    toggleSidebar(false);
    showAlert("Loaded & saved sample enzyme kinetics dataset! Press Send to run Python analysis.", "info", 3800);
  }

  async function handleFilesSelected(fileObjs, options = {}) {
    hideAlert();
    const allowedExt = [".pdf", ".csv", ".txt", ".md"];
    let savedCount = 0;

    for (const file of fileObjs) {
      const lower = (file.name || "").toLowerCase();
      const validExt = allowedExt.some((ext) => lower.endsWith(ext));
      if (!validExt) {
        showAlert(`Unsupported file "${file.name}". Please upload .pdf, .csv, .txt, or .md files.`, "warn", 4500);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        showAlert(`"${file.name}" exceeds the 20 MB browser upload limit.`, "warn", 5000);
        continue;
      }

      const id = `f-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      try {
        if (lower.endsWith(".pdf")) {
          const arrayBuffer = await file.arrayBuffer();
          const blob = new Blob([arrayBuffer], { type: "application/pdf" });
          const base64 = arrayBufferToBase64(arrayBuffer);
          const item = {
            id,
            name: file.name,
            mime: "application/pdf",
            size: file.size,
            kind: "pdf",
            subject: state.subject,
            blob,
            base64,
            extractedText: null,
            pages: null,
            attached: options.attach !== false,
            sentInChat: false,
            createdAt: new Date().toISOString(),
          };
          state.files.unshift(item);
          savedCount += 1;
          await idbPutFile(toStoredFileRecord(item)).catch(() => {
            showAlert("Saved for this session (browser blocked persistent IndexedDB storage).", "warn", 4500);
          });
          renderFileList();
          updateVaultBadge();
          if (state.activeView === "vault") renderVault();

          // Attempt client-side PDF text extraction in background (used for Antigravity Agent mode & search)
          extractPdfText(arrayBuffer.slice(0))
            .then(({ text, pages }) => {
              item.extractedText = text;
              item.pages = pages;
              idbPutFile(toStoredFileRecord(item)).catch(() => {});
              renderFileList();
              if (state.activeView === "vault") renderVault();
            })
            .catch(() => {
              // Native PDF reading in Gemini Helium mode still works without PDF.js text extraction
            });
        } else {
          const text = await file.text();
          const mime = lower.endsWith(".csv") ? "text/csv" : lower.endsWith(".md") ? "text/markdown" : "text/plain";
          const blob = new Blob([text], { type: mime });
          const item = {
            id,
            name: file.name,
            mime,
            size: file.size,
            kind: "text",
            subject: state.subject,
            blob,
            text,
            attached: options.attach !== false,
            sentInChat: false,
            createdAt: new Date().toISOString(),
          };
          state.files.unshift(item);
          savedCount += 1;
          await idbPutFile(toStoredFileRecord(item)).catch(() => {});
          renderFileList();
          updateVaultBadge();
          if (state.activeView === "vault") renderVault();
        }
      } catch (err) {
        showAlert(`Could not read "${file.name}": ${err.message}`, "error", 0);
      }
    }

    if (savedCount > 0) {
      showAlert(
        `Saved ${savedCount} file${savedCount === 1 ? "" : "s"} locally to your browser (IndexedDB).`,
        "info",
        3000
      );
    }
  }

  async function extractPdfText(arrayBuffer) {
    if (!window.pdfjsLib) {
      throw new Error("PDF.js not loaded");
    }
    let pdf;
    try {
      pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    } catch {
      // Fallback without Web Worker (helps under restrictive file:// or CSP environments)
      pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer, disableWorker: true }).promise;
    }
    const maxPages = Math.min(pdf.numPages, 60);
    const chunks = [];
    for (let i = 1; i <= maxPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const line = content.items.map((it) => it.str).join(" ");
      chunks.push(`--- Page ${i} ---\n${line}`);
    }
    return { text: chunks.join("\n\n"), pages: pdf.numPages };
  }

  function renderFileList() {
    el.fileList.innerHTML = "";
    state.files.forEach((f) => {
      const li = document.createElement("li");
      li.className = `file-item${f.attached ? " is-attached" : ""}`;

      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "file-check";
      check.checked = Boolean(f.attached);
      check.title = f.attached ? "Attached to next message (click to unattach)" : "Saved locally (click to attach to next message)";
      check.setAttribute("aria-label", `Attach ${f.name} to next message`);
      check.addEventListener("change", () => {
        f.attached = check.checked;
        renderFileList();
      });

      const meta = document.createElement("div");
      meta.className = "file-item-meta";

      const name = document.createElement("span");
      name.className = "file-item-name";
      name.textContent = f.name;
      name.title = f.name;

      const sub = document.createElement("span");
      sub.className = "file-item-sub";
      const sizeStr = formatBytes(f.size);
      const statusTag = f.attached ? " · attached" : f.sentInChat ? " · in chat" : " · saved";
      sub.textContent = (f.kind === "pdf" && f.pages ? `${sizeStr} · ${f.pages} pg` : sizeStr) + statusTag;

      meta.appendChild(name);
      meta.appendChild(sub);

      const actions = document.createElement("div");
      actions.className = "file-item-actions";

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "file-open-btn";
      openBtn.title = f.kind === "pdf" ? `Open ${f.name}` : `Download ${f.name}`;
      openBtn.setAttribute("aria-label", `Open ${f.name}`);
      openBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
      openBtn.addEventListener("click", () => openStoredFile(f, false));

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "file-remove-btn";
      rm.title = `Delete ${f.name} from browser storage`;
      rm.setAttribute("aria-label", `Delete ${f.name}`);
      rm.textContent = "×";
      rm.addEventListener("click", () => removeStoredFile(f.id));

      actions.appendChild(openBtn);
      actions.appendChild(rm);

      li.appendChild(check);
      li.appendChild(meta);
      li.appendChild(actions);
      el.fileList.appendChild(li);
    });

    const attachedCount = state.files.filter((f) => f.attached).length;
    el.attachCountBadge.hidden = attachedCount === 0;
    el.attachCountBadge.textContent = String(attachedCount);
  }

  /* ------------------------------------------------------------------------
     System Instruction & Request Builder
     ------------------------------------------------------------------------ */
  function buildSystemInstruction() {
    const parts = [
      BASE_SYSTEM_INSTRUCTION,
      `Current Subject Focus: ${state.subject}. Tailor terminology, examples, and practical lab context to undergraduate B.Sc. ${state.subject}.`,
    ];
    if (state.activePreset && PRESETS[state.activePreset]) {
      parts.push(PRESETS[state.activePreset].instruction);
    }
    return parts.join("\n\n");
  }

  function buildInputPayload(promptText, attachedFiles) {
    if (!attachedFiles.length) {
      return promptText;
    }

    const content = [];
    for (const file of attachedFiles) {
      if (file.kind === "pdf") {
        if (state.engine === "helium") {
          content.push({
            type: "document",
            data: file.base64,
            mime_type: "application/pdf",
          });
        } else {
          // antigravity-preview-09-2026 only accepts text and image inputs directly
          const extracted = file.extractedText || "[PDF text extraction unavailable — ask the user to switch to Gemini Helium mode for native PDF reading or paste key excerpts.]";
          content.push({
            type: "text",
            text: `=== Attached PDF: ${file.name} ===\n${extracted.slice(0, 120000)}\n=== End of ${file.name} ===`,
          });
        }
      } else {
        content.push({
          type: "text",
          text: `=== Attached file: ${file.name} (${file.mime}) ===\n${file.text}\n=== End of ${file.name} ===`,
        });
      }
    }

    content.push({
      type: "text",
      text: promptText,
    });
    return content;
  }

  function buildRequestBody(promptText, attachedFiles) {
    const systemInstruction = buildSystemInstruction();
    const input = buildInputPayload(promptText, attachedFiles);

    if (state.engine === "antigravity") {
      const modelName = state.thinkingLevel === "high" ? "gemini-4-neon" : "gemini-4-hydrogen";
      const body = {
        agent: "antigravity-preview-09-2026",
        agent_config: {
          type: "antigravity",
          model: modelName,
        },
        environment: state.environmentId || "remote",
        system_instruction: systemInstruction,
        input,
        store: true,
      };
      if (state.previousInteractionId) {
        body.previous_interaction_id = state.previousInteractionId;
      }
      return body;
    }

    // Default: Gemini Helium via Interactions API (supports free + paid tiers, thinking_level, native PDF, Python code_execution)
    // Note: Gemini API rejects combining application/pdf input with code_execution tool on the same request/session.
    const hasPdfInline = attachedFiles.some((f) => f.kind === "pdf");
    const disableCodeExec = hasPdfInline || state.sessionHasPdf;
    const finalSystemInstruction = disableCodeExec
      ? `${systemInstruction}\n\nNote: Python code execution is paused for this turn because a native PDF is attached/active in this session. Show calculations step-by-step and double-check arithmetic carefully (or suggest pasting raw CSV numbers in a new chat for Python plots).`
      : systemInstruction;

    const body = {
      model: "gemini-helium",
      system_instruction: finalSystemInstruction,
      input,
      generation_config: {
        thinking_level: state.thinkingLevel,
        thinking_summaries: "auto",
      },
      store: true,
    };
    if (!disableCodeExec) {
      body.tools = [{ type: "code_execution" }];
    }
    if (state.previousInteractionId) {
      body.previous_interaction_id = state.previousInteractionId;
    }
    return body;
  }

  /* ------------------------------------------------------------------------
     API Call & Step Parser
     ------------------------------------------------------------------------ */
  async function handleSend(overrideText) {
    if (state.isLoading) return;
    hideAlert();

    // Auto-save pasted key if user didn't click Save Key yet
    const inputBoxKey = el.apiKeyInput.value.trim();
    if (!state.apiKey && inputBoxKey) {
      saveApiKey(inputBoxKey);
    }

    if (!state.apiKey) {
      updateKeyStatusUI(false);
      showAlert(
        "Please paste your Gemini API key in the top bar first (get one free from Google AI Studio).",
        "warn",
        6000
      );
      el.apiKeyInput.focus();
      return;
    }

    const rawText = typeof overrideText === "string" ? overrideText : el.promptInput.value.trim();
    const attachedNow = state.files.filter((f) => f.attached);

    if (!rawText && !attachedNow.length) {
      showAlert("Type a question or check/attach a saved study or lab file first.", "warn", 3500);
      return;
    }

    const preset = state.activePreset ? PRESETS[state.activePreset] : null;
    const promptText = rawText || (preset ? preset.promptWithFiles : "Please analyze the attached file(s) clearly for a B.Sc. student.");

    // Clear composer text (saved files remain in IndexedDB & sidebar)
    if (typeof overrideText !== "string") {
      el.promptInput.value = "";
      autoResizeTextarea();
    }

    const userMsg = {
      id: `u-${Date.now()}`,
      role: "user",
      text: promptText,
      presetLabel: preset ? preset.label : null,
      subject: state.subject,
      files: attachedNow.map((f) => f.name),
      timestamp: new Date().toISOString(),
    };

    state.messages.push(userMsg);
    renderConversation();
    setLoading(true);

    // Ensure PDFs reloaded from IndexedDB have base64 (for Helium) or extracted text (for Antigravity)
    for (const f of attachedNow) {
      if (f.kind === "pdf") {
        if (state.engine === "helium" && !f.base64 && f.blob) {
          try {
            const buf = await f.blob.arrayBuffer();
            f.base64 = arrayBufferToBase64(buf);
          } catch {
            setLoading(false);
            showAlert(`Could not prepare "${f.name}" for upload. Try removing and re-uploading it.`, "error", 0);
            return;
          }
        }
        if (state.engine === "antigravity" && !f.extractedText) {
          try {
            const buf = f.blob ? await f.blob.arrayBuffer() : base64ToUint8Array(f.base64).buffer;
            const parsed = await extractPdfText(buf.slice(0));
            f.extractedText = parsed.text;
            f.pages = parsed.pages;
            idbPutFile(toStoredFileRecord(f)).catch(() => {});
          } catch {
            // Continue with graceful fallback message
          }
        }
      }
    }

    const body = buildRequestBody(promptText, attachedNow);
    state.abortController = new AbortController();

    try {
      let res = await fetch(INTERACTIONS_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": state.apiKey,
        },
        body: JSON.stringify(body),
        signal: state.abortController.signal,
      });

      let data = await res.json().catch(() => null);

      // Safeguard: if Gemini rejects combining PDF with code_execution on a chained turn, retry cleanly without tools
      if (!res.ok && body.tools) {
        const firstErr = Array.isArray(data) ? data[0] : data;
        const msg = (firstErr?.error?.message || firstErr?.message || "").toLowerCase();
        if (msg.includes("application/pdf") && msg.includes("code execution")) {
          delete body.tools;
          state.sessionHasPdf = true;
          res = await fetch(INTERACTIONS_ENDPOINT, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": state.apiKey,
            },
            body: JSON.stringify(body),
            signal: state.abortController.signal,
          });
          data = await res.json().catch(() => null);
        }
      }

      if (!res.ok) {
        const errPayload = Array.isArray(data) ? data[0] : data;
        const friendly = formatApiError(res.status, errPayload);
        if (res.status === 401 || res.status === 403 || (errPayload?.error?.message || "").toLowerCase().includes("api key")) {
          updateKeyStatusUI(true);
        }
        throw new Error(friendly);
      }

      updateKeyStatusUI(false);

      if (state.engine === "helium" && attachedNow.some((f) => f.kind === "pdf")) {
        state.sessionHasPdf = true;
      }

      // Mark sent files as in-chat & uncheck so follow-up turns don't re-upload megabytes
      attachedNow.forEach((f) => {
        f.attached = false;
        f.sentInChat = true;
      });
      renderFileList();

      if (data.id) {
        state.previousInteractionId = data.id;
      }
      if (data.environment_id) {
        state.environmentId = data.environment_id;
      }

      const parsed = parseInteractionResponse(data);
      const engineLabel =
        state.engine === "antigravity"
          ? `antigravity-preview-09-2026 (${state.thinkingLevel === "high" ? "gemini-4-neon" : "gemini-4-hydrogen"})`
          : `gemini-helium · ${state.thinkingLevel}`;

      state.messages.push({
        id: `a-${Date.now()}`,
        role: "assistant",
        rawMarkdown: parsed.markdown || "_The model completed the request without text output._",
        thoughts: parsed.thoughts,
        codeSteps: parsed.codeSteps,
        images: parsed.images,
        usage: data.usage || null,
        presetLabel: preset ? preset.label : null,
        subject: state.subject,
        engineLabel,
        timestamp: new Date().toISOString(),
        retryPrompt: promptText,
        retryFiles: attachedNow,
      });

      renderConversation();
      el.sessionIndicator.textContent = `Session active · ${state.messages.length} messages · multi-turn context retained`;
    } catch (err) {
      if (err.name === "AbortError") {
        showAlert("Generation cancelled.", "info", 2800);
      } else if (err instanceof TypeError && /failed to fetch|networkerror/i.test(err.message || "")) {
        showAlert(
          "Could not reach Google's Gemini API (network/CORS blocked). Check your internet connection, disable any ad-blocker/extension blocking generativelanguage.googleapis.com, or try refreshing the page.",
          "error",
          0
        );
      } else {
        showAlert(err.message || "Request failed. Please check your API key and connection.", "error", 0);
      }
      // Keep failed attachments checked so user can retry with 1 click
      attachedNow.forEach((f) => {
        f.attached = true;
      });
      renderFileList();
    } finally {
      setLoading(false);
      state.abortController = null;
    }
  }

  function parseInteractionResponse(data) {
    const markdownParts = [];
    const thoughts = [];
    const codeSteps = [];
    const images = [];

    const steps = Array.isArray(data?.steps) ? data.steps : [];

    for (const step of steps) {
      if (!step || typeof step !== "object") continue;

      if (step.type === "thought") {
        const summaries = Array.isArray(step.summary) ? step.summary : [];
        for (const s of summaries) {
          if (s && s.type === "text" && s.text) {
            thoughts.push(s.text);
          } else if (typeof s === "string" && s.trim()) {
            thoughts.push(s);
          }
        }
      } else if (step.type === "code_execution_call") {
        const code = step.arguments?.code || step.code || "";
        if (code) {
          codeSteps.push({ kind: "call", code });
        }
      } else if (step.type === "code_execution_result") {
        const resultText =
          typeof step.result === "string"
            ? step.result
            : step.result?.output ?? step.result?.stdout ?? JSON.stringify(step.result ?? "", null, 2);
        codeSteps.push({ kind: "result", output: resultText, isError: Boolean(step.is_error) });
      } else if (step.type === "model_output") {
        const blocks = Array.isArray(step.content) ? step.content : [];
        for (const block of blocks) {
          if (block.type === "text" && block.text) {
            markdownParts.push(block.text);
          } else if (block.type === "image" && block.data) {
            images.push({
              data: block.data,
              mime: block.mime_type || "image/png",
            });
          }
        }
      }
    }

    // Fallback for convenience fields if steps array is omitted
    if (!markdownParts.length && typeof data?.output_text === "string" && data.output_text.trim()) {
      markdownParts.push(data.output_text);
    }

    return {
      markdown: markdownParts.join("\n\n").trim(),
      thoughts,
      codeSteps,
      images,
    };
  }

  function formatApiError(status, payload) {
    const obj = Array.isArray(payload) ? payload[0] : payload;
    const apiMsg = obj?.error?.message || obj?.message || "";
    if (status === 400) {
      if (apiMsg.toLowerCase().includes("api key")) {
        return `Invalid Gemini API key. Double-check the key copied from Google AI Studio. (${apiMsg})`;
      }
      return `Bad request (400): ${apiMsg || "The API rejected the request parameters."}`;
    }
    if (status === 401 || status === 403) {
      return `Authentication failed (${status}): Your Gemini API key is invalid, revoked, or lacks access to the selected engine/model. ${apiMsg}`;
    }
    if (status === 404) {
      return `Endpoint or model not found (404): ${apiMsg || "Try switching back to Gemini Helium mode."}`;
    }
    if (status === 429) {
      return `Rate limit or quota reached (429): Try Balanced (medium) thinking, wait a moment, or check your Google AI Studio quota. ${apiMsg}`;
    }
    if (status >= 500) {
      return `Google API temporary error (${status}). Please try again in a few seconds. ${apiMsg}`;
    }
    return apiMsg || `Request failed with HTTP ${status}.`;
  }

  function setLoading(loading) {
    state.isLoading = loading;
    el.sendBtn.hidden = loading;
    el.stopBtn.hidden = !loading;
    el.promptInput.disabled = loading;

    const existingLoader = document.getElementById("active-loader");
    if (existingLoader) existingLoader.remove();

    if (loading) {
      const loader = document.createElement("div");
      loader.id = "active-loader";
      loader.className = "loading-card";
      const label =
        state.engine === "antigravity"
          ? "Running Antigravity Agent in remote sandbox (may take 15–60s)…"
          : state.activePreset === "lab"
            ? "Analyzing data & executing Python calculations…"
            : "Thinking through your B.Sc. question…";
      loader.innerHTML = `<div class="spinner" aria-hidden="true"></div><span>${escapeHtml(label)}</span>`;
      el.messagesList.hidden = false;
      el.welcomeView.hidden = true;
      el.messagesList.appendChild(loader);
      scrollToBottom();
    }
  }

  /* ------------------------------------------------------------------------
     Rendering: Markdown + LaTeX (KaTeX) + Highlight.js + Trace Accordions
     ------------------------------------------------------------------------ */
  function renderConversation() {
    const hasMessages = state.messages.length > 0;
    el.welcomeView.hidden = hasMessages;
    el.messagesList.hidden = !hasMessages;
    el.exportSessionBtn.disabled = !hasMessages;

    el.messagesList.innerHTML = "";

    state.messages.forEach((msg) => {
      if (msg.role === "user") {
        el.messagesList.appendChild(createUserMessageEl(msg));
      } else {
        el.messagesList.appendChild(createAssistantMessageEl(msg));
      }
    });

    scrollToBottom();
  }

  function createUserMessageEl(msg) {
    const wrap = document.createElement("article");
    wrap.className = "msg msg-user";

    const bubble = document.createElement("div");
    bubble.className = "msg-user-bubble";
    bubble.textContent = msg.text;
    wrap.appendChild(bubble);

    const meta = document.createElement("div");
    meta.className = "msg-meta-row";
    if (msg.presetLabel) {
      const pill = document.createElement("span");
      pill.className = "msg-pill";
      pill.textContent = msg.presetLabel;
      meta.appendChild(pill);
    }
    if (msg.files && msg.files.length) {
      const fp = document.createElement("span");
      fp.className = "msg-pill";
      fp.textContent = `Attached: ${msg.files.join(", ")}`;
      meta.appendChild(fp);
    }
    const time = document.createElement("span");
    time.textContent = formatTime(msg.timestamp);
    meta.appendChild(time);
    wrap.appendChild(meta);

    return wrap;
  }

  function createAssistantMessageEl(msg) {
    const wrap = document.createElement("article");
    wrap.className = "msg msg-assistant";

    const card = document.createElement("div");
    card.className = "msg-assistant-card";

    // Header
    const header = document.createElement("div");
    header.className = "msg-assistant-header";

    const author = document.createElement("div");
    author.className = "msg-author";
    author.innerHTML = `
      <span class="msg-author-badge" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 3h6"/><path d="M10 3v5.6L5.3 17.5A2 2 0 0 0 7.1 20h9.8a2 2 0 0 0 1.8-2.5L14 8.6V3"/>
        </svg>
      </span>
      <span>B.Sc. Study &amp; Lab Companion</span>
      ${msg.presetLabel ? `<span class="msg-pill">${escapeHtml(msg.presetLabel)}</span>` : ""}
    `;
    header.appendChild(author);

    if (msg.usage) {
      const usage = document.createElement("span");
      usage.className = "usage-chip";
      const inTok = msg.usage.total_input_tokens ?? msg.usage.initial_input_tokens ?? null;
      const outTok = msg.usage.total_output_tokens ?? null;
      const parts = [];
      if (inTok !== null) parts.push(`in: ${inTok.toLocaleString()}`);
      if (outTok !== null) parts.push(`out: ${outTok.toLocaleString()}`);
      usage.textContent = parts.length ? `${msg.engineLabel} · ${parts.join(" · ")} tok` : msg.engineLabel;
      header.appendChild(usage);
    }
    card.appendChild(header);

    // Collapsible Thought Summaries
    if (msg.thoughts && msg.thoughts.length) {
      const details = document.createElement("details");
      details.className = "trace-panel";
      details.innerHTML = `<summary>Reasoning summary (${msg.thoughts.length} step${msg.thoughts.length > 1 ? "s" : ""})</summary>`;
      const body = document.createElement("div");
      body.className = "trace-panel-body";
      body.innerHTML = renderSafeMarkdown(msg.thoughts.join("\n\n"));
      details.appendChild(body);
      card.appendChild(details);
    }

    // Collapsible Python Code Execution & Results
    if (msg.codeSteps && msg.codeSteps.length) {
      const details = document.createElement("details");
      details.className = "trace-panel";
      const callCount = msg.codeSteps.filter((s) => s.kind === "call").length;
      details.innerHTML = `<summary>Python sandbox execution (${callCount} run${callCount === 1 ? "" : "s"})</summary>`;
      const body = document.createElement("div");
      body.className = "trace-panel-body";

      msg.codeSteps.forEach((step) => {
        if (step.kind === "call") {
          const pre = document.createElement("pre");
          pre.className = "trace-code-block";
          pre.textContent = step.code;
          body.appendChild(pre);
        } else {
          const lbl = document.createElement("span");
          lbl.className = "trace-output-label";
          lbl.textContent = step.isError ? "Stderr / Error" : "Stdout / Result";
          const out = document.createElement("pre");
          out.className = "trace-output";
          out.textContent = step.output;
          body.appendChild(lbl);
          body.appendChild(out);
        }
      });

      details.appendChild(body);
      card.appendChild(details);
    }

    // Main Markdown + LaTeX body
    const bodyEl = document.createElement("div");
    bodyEl.className = "markdown-body";
    bodyEl.innerHTML = renderSafeMarkdown(msg.rawMarkdown);
    enhanceCodeBlocks(bodyEl);
    renderMathIn(bodyEl);
    card.appendChild(bodyEl);

    // Inline Matplotlib Plots (if generated by Python code execution)
    if (msg.images && msg.images.length) {
      msg.images.forEach((imgObj, idx) => {
        const fig = document.createElement("figure");
        fig.className = "inline-plot";
        const img = document.createElement("img");
        img.src = `data:${imgObj.mime};base64,${imgObj.data}`;
        img.alt = `Generated lab plot ${idx + 1}`;
        fig.appendChild(img);
        card.appendChild(fig);
      });
    }

    // Reply Action Bar: Copy Response + Download as Markdown (.md)
    const actions = document.createElement("div");
    actions.className = "msg-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "action-chip";
    copyBtn.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
      </svg>
      <span>Copy Response</span>
    `;
    copyBtn.addEventListener("click", () => copyText(msg.rawMarkdown, copyBtn, "Copied!"));

    const downloadBtn = document.createElement("button");
    downloadBtn.type = "button";
    downloadBtn.className = "action-chip";
    downloadBtn.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
      </svg>
      <span>Download as Markdown (.md)</span>
    `;
    downloadBtn.addEventListener("click", () => downloadSingleReplyMarkdown(msg));

    const saveNoteBtn = document.createElement("button");
    saveNoteBtn.type = "button";
    saveNoteBtn.className = "action-chip";
    saveNoteBtn.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
      </svg>
      <span>Save Note</span>
    `;
    saveNoteBtn.addEventListener("click", () => {
      openVaultModal("note", {
        subject: msg.subject || state.subject,
        title: deriveReplyTitle(msg),
        content: msg.rawMarkdown,
        tags: msg.presetLabel ? msg.presetLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "",
      });
    });

    const saveQaBtn = document.createElement("button");
    saveQaBtn.type = "button";
    saveQaBtn.className = "action-chip";
    saveQaBtn.innerHTML = `
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
      <span>Save Q&amp;A</span>
    `;
    saveQaBtn.addEventListener("click", () => {
      openVaultModal("qa", {
        subject: msg.subject || state.subject,
        title: msg.retryPrompt || deriveReplyTitle(msg),
        content: msg.rawMarkdown,
        tags: msg.presetLabel ? msg.presetLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-") : "viva",
      });
    });

    actions.appendChild(copyBtn);
    actions.appendChild(downloadBtn);
    actions.appendChild(saveNoteBtn);
    actions.appendChild(saveQaBtn);
    card.appendChild(actions);

    wrap.appendChild(card);
    return wrap;
  }

  /**
   * Protects LaTeX math segments before Marked parses Markdown so underscores
   * or backslashes inside equations aren't mangled, then restores them for KaTeX.
   */
  function renderSafeMarkdown(raw) {
    if (!window.marked || !window.DOMPurify) {
      return `<p>${escapeHtml(raw).replace(/\n/g, "<br>")}</p>`;
    }

    const mathTokens = [];
    const placeholder = (i) => `@@MATHTOKEN_${i}@@`;

    // Protect fenced code blocks first so `$` inside code stays untouched
    const codeTokens = [];
    let text = raw.replace(/(```[\s\S]*?```|`[^`\n]+`)/g, (m) => {
      const idx = codeTokens.length;
      codeTokens.push(m);
      return `@@CODETOKEN_${idx}@@`;
    });

    // Protect display math ($$...$$ and \[...\]) and inline math ($...$ and \(...\))
    text = text.replace(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g, (m) => {
      const idx = mathTokens.length;
      mathTokens.push(m);
      return placeholder(idx);
    });

    // Restore code blocks before Marked parses
    text = text.replace(/@@CODETOKEN_(\d+)@@/g, (_, i) => codeTokens[Number(i)]);

    window.marked.setOptions({ gfm: true, breaks: true });
    let html = window.marked.parse(text);

    // Sanitize HTML before injecting math placeholders back
    html = window.DOMPurify.sanitize(html);

    // Restore math tokens safely (escaped as text so KaTeX parses delimiters cleanly)
    html = html.replace(/@@MATHTOKEN_(\d+)@@/g, (_, i) => escapeHtml(mathTokens[Number(i)]));
    return html;
  }

  function enhanceCodeBlocks(container) {
    container.querySelectorAll("pre").forEach((pre) => {
      const code = pre.querySelector("code");
      if (!code) return;

      const langClass = Array.from(code.classList).find((c) => c.startsWith("language-"));
      const lang = langClass ? langClass.replace("language-", "") : "code";

      if (window.hljs) {
        try {
          window.hljs.highlightElement(code);
        } catch {
          // Skip highlighting if unknown language
        }
      }

      const wrapper = document.createElement("div");
      wrapper.className = "code-block-wrap";

      const bar = document.createElement("div");
      bar.className = "code-block-bar";

      const langLabel = document.createElement("span");
      langLabel.textContent = lang;

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "code-copy-btn";
      copyBtn.textContent = "Copy";
      copyBtn.addEventListener("click", () => copyText(code.innerText, copyBtn, "Copied"));

      bar.appendChild(langLabel);
      bar.appendChild(copyBtn);

      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(bar);
      wrapper.appendChild(pre);
    });
  }

  function renderMathIn(container) {
    if (typeof window.renderMathInElement !== "function") return;
    try {
      window.renderMathInElement(container, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\[", right: "\\]", display: true },
          { left: "\\(", right: "\\)", display: false },
        ],
        throwOnError: false,
      });
    } catch {
      // Leave equations readable as plain text if KaTeX fails
    }
  }

  /* ------------------------------------------------------------------------
     Exports, Clipboard & Session Management
     ------------------------------------------------------------------------ */
  function startNewSession() {
    if (state.abortController) {
      state.abortController.abort();
    }
    state.messages = [];
    state.files.forEach((f) => {
      f.attached = false;
      f.sentInChat = false;
    });
    state.previousInteractionId = null;
    state.environmentId = null;
    state.sessionHasPdf = false;
    renderFileList();
    renderConversation();
    hideAlert();
    el.sessionIndicator.textContent = "New session · Enter to send, Shift+Enter for newline";
    el.promptInput.focus();
    toggleSidebar(false);
  }

  function downloadSingleReplyMarkdown(msg) {
    const slug = (msg.presetLabel || msg.subject || "study-notes")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const date = new Date(msg.timestamp).toISOString().slice(0, 10);
    const header = [
      "---",
      `title: "B.Sc. Study & Lab Notes"`,
      `subject: "${msg.subject}"`,
      msg.presetLabel ? `mode: "${msg.presetLabel}"` : null,
      `date: "${date}"`,
      "---",
      "",
    ]
      .filter(Boolean)
      .join("\n");

    let body = header + msg.rawMarkdown;
    if (msg.codeSteps && msg.codeSteps.length) {
      body += "\n\n## Verified Python Code & Output\n";
      msg.codeSteps.forEach((s) => {
        if (s.kind === "call") body += `\n\`\`\`python\n${s.code}\n\`\`\`\n`;
        else body += `\n**Output:**\n\`\`\`\n${s.output}\n\`\`\`\n`;
      });
    }
    triggerDownload(`${slug}-${date}.md`, body);
  }

  function exportFullSessionMarkdown() {
    if (!state.messages.length) return;
    const date = new Date().toISOString().slice(0, 10);
    const lines = [
      `# B.Sc. Study & Lab Companion — Session Notes`,
      `- **Subject:** ${state.subject}`,
      `- **Date:** ${date}`,
      "",
      "---",
      "",
    ];
    state.messages.forEach((m) => {
      if (m.role === "user") {
        lines.push(`### Student${m.presetLabel ? ` (${m.presetLabel})` : ""}\n`);
        lines.push(m.text);
        if (m.files?.length) lines.push(`\n*Attached:* ${m.files.join(", ")}`);
        lines.push("\n");
      } else {
        lines.push(`### Tutor\n`);
        lines.push(m.rawMarkdown);
        lines.push("\n---\n");
      }
    });
    triggerDownload(`bsc-study-session-${date}.md`, lines.join("\n"));
  }

  function triggerDownload(filename, content) {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function copyText(text, btn, successLabel) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const labelSpan = btn.querySelector("span") || btn;
    const orig = labelSpan.textContent;
    labelSpan.textContent = successLabel;
    btn.classList.add("is-copied");
    setTimeout(() => {
      labelSpan.textContent = orig;
      btn.classList.remove("is-copied");
    }, 1800);
  }

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  let alertTimer = null;
  function showAlert(message, type = "error", autoHideMs = 0) {
    if (alertTimer) clearTimeout(alertTimer);
    el.alertBanner.hidden = false;
    el.alertBanner.className = "alert-banner";
    if (type === "warn") el.alertBanner.classList.add("is-warn");
    if (type === "info") el.alertBanner.classList.add("is-info");
    el.alertBannerText.textContent = message;

    if (autoHideMs > 0) {
      alertTimer = setTimeout(hideAlert, autoHideMs);
    }
  }

  function hideAlert() {
    if (alertTimer) clearTimeout(alertTimer);
    el.alertBanner.hidden = true;
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      el.chatScroll.scrollTop = el.chatScroll.scrollHeight;
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatTime(iso) {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunk = 0x8000;
    let binary = "";
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToUint8Array(base64) {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function hexToRgb(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!m) return null;
    return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
  }

  function rgbToHex({ r, g, b }) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }

  function mixRgb(a, b, t) {
    return {
      r: a.r + (b.r - a.r) * t,
      g: a.g + (b.g - a.g) * t,
      b: a.b + (b.b - a.b) * t,
    };
  }

  function relativeLuminance({ r, g, b }) {
    const ch = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }

  /* ------------------------------------------------------------------------
     My Notes & Q&A Vault (localStorage — private, offline-capable)
     ------------------------------------------------------------------------ */
  function initVault() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_VAULT);
      const parsed = saved ? JSON.parse(saved) : [];
      state.vault = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.vault = [];
    }
    updateVaultBadge();
    renderVault();
  }

  function saveVault() {
    try {
      localStorage.setItem(STORAGE_KEY_VAULT, JSON.stringify(state.vault));
    } catch {
      showAlert("Browser storage is full — export a JSON backup and remove older items.", "warn", 5000);
    }
    updateVaultBadge();
  }

  function updateVaultBadge() {
    const notesQaCount = state.vault.length;
    const totalCount = notesQaCount + state.files.length;
    if (el.vaultCountBadge) el.vaultCountBadge.textContent = String(totalCount);
    if (el.vaultExportMdBtn) el.vaultExportMdBtn.disabled = notesQaCount === 0;
    if (el.vaultBackupJsonBtn) el.vaultBackupJsonBtn.disabled = notesQaCount === 0;
  }

  function switchWorkspaceView(view) {
    state.activeView = view === "vault" ? "vault" : "chat";
    const isVault = state.activeView === "vault";

    el.chatView.hidden = isVault;
    el.vaultView.hidden = !isVault;

    el.tabChatBtn.classList.toggle("is-active", !isVault);
    el.tabVaultBtn.classList.toggle("is-active", isVault);
    el.tabChatBtn.setAttribute("aria-current", !isVault ? "page" : "false");
    el.tabVaultBtn.setAttribute("aria-current", isVault ? "page" : "false");

    if (isVault) {
      renderVault();
    }
  }

  function bindVaultEvents() {
    el.tabChatBtn.addEventListener("click", () => switchWorkspaceView("chat"));
    el.tabVaultBtn.addEventListener("click", () => switchWorkspaceView("vault"));

    el.vaultAddNoteBtn.addEventListener("click", () => openVaultModal("note"));
    el.vaultAddQaBtn.addEventListener("click", () => openVaultModal("qa"));
    el.vaultAddFileBtn.addEventListener("click", () => el.fileInput.click());

    el.vaultModalCloseBtn.addEventListener("click", closeVaultModal);
    el.vaultModalCancelBtn.addEventListener("click", closeVaultModal);
    el.vaultModalBackdrop.addEventListener("click", closeVaultModal);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !el.vaultModal.hidden) {
        closeVaultModal();
      }
    });

    el.vaultItemType.addEventListener("change", syncVaultModalLabels);
    el.vaultForm.addEventListener("submit", handleVaultFormSubmit);

    document.querySelectorAll("[data-vault-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.vaultFilterType = btn.dataset.vaultType;
        document.querySelectorAll("[data-vault-type]").forEach((b) => {
          const active = b.dataset.vaultType === state.vaultFilterType;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        renderVault();
      });
    });

    el.vaultSearchInput.addEventListener("input", () => {
      state.vaultSearch = el.vaultSearchInput.value.trim().toLowerCase();
      renderVault();
    });

    el.vaultSubjectFilter.addEventListener("change", () => {
      state.vaultFilterSubject = el.vaultSubjectFilter.value;
      renderVault();
    });

    el.vaultRevealAllBtn.addEventListener("click", () => {
      state.vaultRevealAll = !state.vaultRevealAll;
      if (state.vaultRevealAll) {
        state.vault.filter((i) => i.type === "qa").forEach((i) => state.vaultExpandedIds.add(i.id));
      } else {
        state.vaultExpandedIds.clear();
      }
      renderVault();
    });

    el.vaultExportMdBtn.addEventListener("click", exportVaultMarkdown);
    el.vaultBackupJsonBtn.addEventListener("click", backupVaultJson);
    el.vaultImportInput.addEventListener("change", handleVaultImport);
  }

  function syncVaultModalLabels() {
    const isQa = el.vaultItemType.value === "qa";
    const isEdit = Boolean(state.vaultEditingId);
    el.vaultModalTitle.textContent = isEdit
      ? isQa ? "Edit Q&A Card" : "Edit Study Note"
      : isQa ? "Add Q&A Card" : "Add Study Note";
    el.vaultItemTitleLabel.textContent = isQa ? "Question" : "Note Title";
    el.vaultItemTitle.placeholder = isQa
      ? "e.g., Why is Taq polymerase used in PCR?"
      : "e.g., Michaelis-Menten Kinetics Summary";
    el.vaultItemContentLabel.textContent = isQa
      ? "Answer (Markdown / LaTeX)"
      : "Note Content (Markdown / LaTeX)";
    el.vaultItemContent.placeholder = isQa
      ? "Write the ideal exam or viva answer..."
      : "Write your lecture notes, formulas ($v = \\frac{V_{max}[S]}{K_m + [S]}$), or key exam points...";
  }

  function openVaultModal(type = "note", prefill = null, editingId = null) {
    state.vaultEditingId = editingId;
    el.vaultItemType.value = type;
    el.vaultItemSubject.value = prefill?.subject || state.subject;
    el.vaultItemTitle.value = prefill?.title || "";
    el.vaultItemContent.value = prefill?.content || "";
    el.vaultItemTags.value = Array.isArray(prefill?.tags) ? prefill.tags.join(", ") : (prefill?.tags || "");
    el.vaultItemPinned.checked = Boolean(prefill?.pinned);
    syncVaultModalLabels();

    el.vaultModal.hidden = false;
    el.vaultModalBackdrop.hidden = false;
    setTimeout(() => el.vaultItemTitle.focus(), 40);
  }

  function closeVaultModal() {
    el.vaultModal.hidden = true;
    el.vaultModalBackdrop.hidden = true;
    state.vaultEditingId = null;
  }

  function handleVaultFormSubmit(e) {
    e.preventDefault();
    const title = el.vaultItemTitle.value.trim();
    const content = el.vaultItemContent.value.trim();
    if (!title || !content) {
      showAlert("Please fill in both the title/question and content/answer.", "warn", 3500);
      return;
    }

    const type = el.vaultItemType.value === "qa" ? "qa" : "note";
    const subject = el.vaultItemSubject.value;
    const tags = el.vaultItemTags.value
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);
    const pinned = el.vaultItemPinned.checked;
    const now = new Date().toISOString();

    if (state.vaultEditingId) {
      const idx = state.vault.findIndex((x) => x.id === state.vaultEditingId);
      if (idx !== -1) {
        state.vault[idx] = { ...state.vault[idx], type, subject, title, content, tags, pinned, updatedAt: now };
      }
    } else {
      state.vault.unshift({
        id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        subject,
        title,
        content,
        tags,
        pinned,
        createdAt: now,
        updatedAt: now,
      });
    }

    saveVault();
    closeVaultModal();
    renderVault();
    if (state.activeView !== "vault") {
      switchWorkspaceView("vault");
    }
    showAlert(type === "qa" ? "Q&A card saved to your Vault!" : "Study note saved to your Vault!", "info", 2800);
  }

  function getFilteredVaultItems() {
    if (state.vaultFilterType === "file") return [];
    return state.vault
      .filter((item) => {
        if (state.vaultFilterType === "note" && item.type !== "note") return false;
        if (state.vaultFilterType === "qa" && item.type !== "qa") return false;
        if (state.vaultFilterType === "pinned" && !item.pinned) return false;
        if (state.vaultFilterSubject !== "all" && item.subject !== state.vaultFilterSubject) return false;
        if (state.vaultSearch) {
          const hay = [item.title, item.content, item.subject, ...(item.tags || [])].join(" ").toLowerCase();
          if (!hay.includes(state.vaultSearch)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt);
      });
  }

  function getFilteredStoredFiles() {
    if (state.vaultFilterType === "note" || state.vaultFilterType === "qa" || state.vaultFilterType === "pinned") {
      return [];
    }
    return state.files.filter((f) => {
      if (state.vaultFilterSubject !== "all" && (f.subject || "General B.Sc.") !== state.vaultFilterSubject) return false;
      if (state.vaultSearch) {
        const hay = [f.name, f.subject || "", f.extractedText || "", f.text || ""].join(" ").toLowerCase();
        if (!hay.includes(state.vaultSearch)) return false;
      }
      return true;
    });
  }

  function renderVault() {
    const items = getFilteredVaultItems();
    const files = getFilteredStoredFiles();
    const notesCount = state.vault.filter((x) => x.type === "note").length;
    const qaCount = state.vault.filter((x) => x.type === "qa").length;
    const filesCount = state.files.length;
    const total = notesCount + qaCount + filesCount;
    const shown = items.length + files.length;

    el.vaultStatsLabel.textContent =
      total === 0
        ? "0 items saved locally"
        : `Showing ${shown} of ${total} · ${notesCount} note${notesCount === 1 ? "" : "s"}, ${qaCount} Q&A, ${filesCount} file${filesCount === 1 ? "" : "s"}`;

    el.vaultRevealAllBtn.hidden = qaCount === 0 || state.vaultFilterType === "file" || state.vaultFilterType === "note";
    el.vaultEmpty.hidden = shown > 0;
    el.vaultList.hidden = shown === 0;
    el.vaultList.innerHTML = "";

    // Render stored PDFs & files
    files.forEach((f) => {
      const card = document.createElement("article");
      card.className = "vault-card";

      const top = document.createElement("div");
      top.className = "vault-card-top";

      const badges = document.createElement("div");
      badges.className = "vault-card-badges";

      const typeBadge = document.createElement("span");
      typeBadge.className = "vault-type-badge is-file";
      const ext = (f.name.split(".").pop() || f.kind || "FILE").toUpperCase();
      typeBadge.textContent = ext;
      badges.appendChild(typeBadge);

      const subjBadge = document.createElement("span");
      subjBadge.className = "msg-pill";
      subjBadge.textContent = f.subject || "General B.Sc.";
      badges.appendChild(subjBadge);

      const sizeBadge = document.createElement("span");
      sizeBadge.className = "msg-pill";
      sizeBadge.textContent = f.kind === "pdf" && f.pages ? `${formatBytes(f.size)} · ${f.pages} pg` : formatBytes(f.size);
      badges.appendChild(sizeBadge);

      const dateEl = document.createElement("span");
      dateEl.className = "usage-chip";
      dateEl.textContent = f.createdAt ? new Date(f.createdAt).toLocaleDateString() : "Saved";

      top.appendChild(badges);
      top.appendChild(dateEl);
      card.appendChild(top);

      const titleEl = document.createElement("h3");
      titleEl.className = "vault-card-title";
      titleEl.textContent = f.name;
      card.appendChild(titleEl);

      const desc = document.createElement("p");
      desc.className = "micro-note";
      desc.textContent = f.kind === "pdf"
        ? "Stored privately in browser IndexedDB. Open/download anytime or attach straight to Tutor Chat."
        : "Stored privately in browser IndexedDB. Ready for Python analysis in Lab & Data Analyzer mode.";
      card.appendChild(desc);

      const footer = document.createElement("div");
      footer.className = "vault-card-footer";

      const act = document.createElement("div");
      act.className = "vault-card-actions";

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "action-chip";
      openBtn.textContent = f.kind === "pdf" ? "Open PDF" : "Open File";
      openBtn.addEventListener("click", () => openStoredFile(f, false));

      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "action-chip";
      dlBtn.textContent = "Download";
      dlBtn.addEventListener("click", () => openStoredFile(f, true));

      const askBtn = document.createElement("button");
      askBtn.type = "button";
      askBtn.className = "action-chip is-pinned";
      askBtn.textContent = "Ask Tutor";
      askBtn.addEventListener("click", () => {
        f.attached = true;
        renderFileList();
        switchWorkspaceView("chat");
        el.promptInput.focus();
        showAlert(`Attached "${f.name}" — choose a preset mode or ask a question!`, "info", 3200);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "action-chip is-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => removeStoredFile(f.id));

      act.appendChild(openBtn);
      act.appendChild(dlBtn);
      act.appendChild(askBtn);
      act.appendChild(delBtn);
      footer.appendChild(act);
      card.appendChild(footer);
      el.vaultList.appendChild(card);
    });

    items.forEach((item) => {
      const card = document.createElement("article");
      card.className = `vault-card${item.pinned ? " is-pinned" : ""}`;

      // Top row: badges & date
      const top = document.createElement("div");
      top.className = "vault-card-top";

      const badges = document.createElement("div");
      badges.className = "vault-card-badges";

      const typeBadge = document.createElement("span");
      typeBadge.className = `vault-type-badge${item.type === "qa" ? " is-qa" : ""}`;
      typeBadge.textContent = item.type === "qa" ? "Q&A" : "Note";
      badges.appendChild(typeBadge);

      const subjBadge = document.createElement("span");
      subjBadge.className = "msg-pill";
      subjBadge.textContent = item.subject;
      badges.appendChild(subjBadge);

      if (item.pinned) {
        const pinBadge = document.createElement("span");
        pinBadge.className = "msg-pill";
        pinBadge.textContent = "Pinned";
        badges.appendChild(pinBadge);
      }

      const dateEl = document.createElement("span");
      dateEl.className = "usage-chip";
      dateEl.textContent = new Date(item.updatedAt || item.createdAt).toLocaleDateString();

      top.appendChild(badges);
      top.appendChild(dateEl);
      card.appendChild(top);

      // Title / Question
      const titleEl = document.createElement("h3");
      titleEl.className = "vault-card-title";
      titleEl.textContent = item.type === "qa" ? `Q: ${item.title}` : item.title;
      card.appendChild(titleEl);

      // Body / Answer (collapsible active recall for Q&A)
      if (item.type === "qa") {
        const isExpanded = state.vaultExpandedIds.has(item.id);
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "vault-qa-toggle";
        toggleBtn.setAttribute("aria-expanded", String(isExpanded));
        toggleBtn.textContent = isExpanded ? "Hide Answer" : "Show Answer";

        const ansWrap = document.createElement("div");
        ansWrap.className = "vault-qa-answer markdown-body";
        ansWrap.hidden = !isExpanded;
        if (isExpanded) {
          ansWrap.innerHTML = renderSafeMarkdown(item.content);
          enhanceCodeBlocks(ansWrap);
          renderMathIn(ansWrap);
        }

        toggleBtn.addEventListener("click", () => {
          const openNow = !state.vaultExpandedIds.has(item.id);
          if (openNow) {
            state.vaultExpandedIds.add(item.id);
            ansWrap.innerHTML = renderSafeMarkdown(item.content);
            enhanceCodeBlocks(ansWrap);
            renderMathIn(ansWrap);
          } else {
            state.vaultExpandedIds.delete(item.id);
          }
          ansWrap.hidden = !openNow;
          toggleBtn.textContent = openNow ? "Hide Answer" : "Show Answer";
          toggleBtn.setAttribute("aria-expanded", String(openNow));
        });

        card.appendChild(toggleBtn);
        card.appendChild(ansWrap);
      } else {
        const body = document.createElement("div");
        body.className = "vault-card-body markdown-body";
        body.innerHTML = renderSafeMarkdown(item.content);
        enhanceCodeBlocks(body);
        renderMathIn(body);
        card.appendChild(body);
      }

      // Tags
      if (item.tags && item.tags.length) {
        const tagsRow = document.createElement("div");
        tagsRow.className = "vault-tags";
        item.tags.forEach((t) => {
          const tag = document.createElement("span");
          tag.className = "vault-tag";
          tag.textContent = `#${t}`;
          tagsRow.appendChild(tag);
        });
        card.appendChild(tagsRow);
      }

      // Footer actions
      const footer = document.createElement("div");
      footer.className = "vault-card-footer";

      const act = document.createElement("div");
      act.className = "vault-card-actions";

      const pinBtn = document.createElement("button");
      pinBtn.type = "button";
      pinBtn.className = `action-chip${item.pinned ? " is-pinned" : ""}`;
      pinBtn.textContent = item.pinned ? "Unpin" : "Pin";
      pinBtn.addEventListener("click", () => {
        item.pinned = !item.pinned;
        saveVault();
        renderVault();
      });

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "action-chip";
      copyBtn.innerHTML = "<span>Copy</span>";
      copyBtn.addEventListener("click", () => {
        const txt = item.type === "qa" ? `Q: ${item.title}\n\nA: ${item.content}` : `# ${item.title}\n\n${item.content}`;
        copyText(txt, copyBtn, "Copied!");
      });

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "action-chip";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => openVaultModal(item.type, item, item.id));

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "action-chip is-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        state.vault = state.vault.filter((x) => x.id !== item.id);
        state.vaultExpandedIds.delete(item.id);
        saveVault();
        renderVault();
      });

      act.appendChild(pinBtn);
      act.appendChild(copyBtn);
      act.appendChild(editBtn);
      act.appendChild(delBtn);

      footer.appendChild(act);
      card.appendChild(footer);
      el.vaultList.appendChild(card);
    });
  }

  function deriveReplyTitle(msg) {
    const firstLine = (msg.rawMarkdown || "")
      .split("\n")
      .map((l) => l.replace(/^[#>*\s`-]+/, "").trim())
      .find(Boolean);
    if (firstLine) return firstLine.slice(0, 72);
    return `${msg.presetLabel || "Study Note"} (${msg.subject || state.subject})`;
  }

  function exportVaultMarkdown() {
    const items = getFilteredVaultItems();
    if (!items.length) return;
    const date = new Date().toISOString().slice(0, 10);
    const lines = [
      `# My B.Sc. Study Notes & Q&A Bank`,
      `- **Exported:** ${date}`,
      `- **Items:** ${items.length}`,
      "",
      "---",
      "",
    ];
    items.forEach((item) => {
      const tagStr = item.tags?.length ? ` · Tags: ${item.tags.map((t) => `#${t}`).join(" ")}` : "";
      if (item.type === "qa") {
        lines.push(`## Q: ${item.title}\n*${item.subject}${tagStr}*\n\n**Answer:**\n\n${item.content}\n\n---\n`);
      } else {
        lines.push(`## ${item.title}\n*${item.subject}${tagStr}*\n\n${item.content}\n\n---\n`);
      }
    });
    triggerDownload(`bsc-notes-and-qa-${date}.md`, lines.join("\n"));
  }

  function backupVaultJson() {
    if (!state.vault.length) return;
    const date = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(state.vault, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bsc-vault-backup-${date}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleVaultImport() {
    const file = el.vaultImportInput.files?.[0];
    el.vaultImportInput.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const imported = JSON.parse(text);
      if (!Array.isArray(imported)) throw new Error("Expected a JSON array of notes/Q&A items.");
      const existingIds = new Set(state.vault.map((x) => x.id));
      let added = 0;
      imported.forEach((raw) => {
        if (!raw || typeof raw.title !== "string" || typeof raw.content !== "string") return;
        const id = typeof raw.id === "string" && !existingIds.has(raw.id)
          ? raw.id
          : `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        existingIds.add(id);
        state.vault.push({
          id,
          type: raw.type === "qa" ? "qa" : "note",
          subject: raw.subject || "General B.Sc.",
          title: raw.title,
          content: raw.content,
          tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
          pinned: Boolean(raw.pinned),
          createdAt: raw.createdAt || new Date().toISOString(),
          updatedAt: raw.updatedAt || new Date().toISOString(),
        });
        added += 1;
      });
      saveVault();
      renderVault();
      showAlert(`Imported ${added} item${added === 1 ? "" : "s"} into your Vault!`, "info", 3200);
    } catch (err) {
      showAlert(`Import failed: ${err.message}`, "error", 5000);
    }
  }

  init();
})();

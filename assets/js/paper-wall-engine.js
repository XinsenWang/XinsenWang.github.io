/* ==========================================================================
   Unified Physical Paper Exhibition Wall & Silky FLIP PDF.js Reader Engine
   Powers both embedded homepage Paper Wall (index.html) & Full-Hall Wall (wall.html)
   ========================================================================== */

(function (ns) {
  "use strict";

  const CMAP_URL = "./assets/vendor/pdfjs/cmaps/";
  const WORKER_URL = "./assets/vendor/pdfjs/pdf.worker.min.js";
  const docCache = new Map();

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function getDeterministicTilt(paper) {
    if (typeof paper.tiltDeg === "number" && Number.isFinite(paper.tiltDeg)) {
      return Math.max(-0.55, Math.min(0.55, paper.tiltDeg));
    }
    return Number(((hashString(paper.id || paper.title) - 0.5) * 1.06).toFixed(2));
  }

  function getClipSkew(paper, side) {
    return Number(((hashString(`${paper.id || paper.title}:${side}`) - 0.5) * 2.8).toFixed(2));
  }

  function cleanAuthorName(raw) {
    return String(raw || "").replace(/[*†‡#]+/g, "").trim();
  }

  function splitName(full) {
    const cleaned = cleanAuthorName(full);
    if (cleaned.includes(",")) {
      const [last, first] = cleaned.split(",").map((s) => s.trim());
      return { first: first || "", last: last || cleaned };
    }
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length <= 1) return { first: "", last: cleaned };
    return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
  }

  function initials(firstName) {
    return firstName
      .split(/[\s-]+/)
      .filter(Boolean)
      .map((part) => `${part[0].toUpperCase()}.`)
      .join(" ");
  }

  function formatCitation(paper, style) {
    if (style === "apa") {
      const formatted = (paper.authors || []).map((a) => {
        const { first, last } = splitName(a);
        return first ? `${last}, ${initials(first)}` : last;
      });
      const authorStr =
        formatted.length > 1
          ? `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1]}`
          : formatted.join("");
      const vol = paper.volume ? `, ${paper.volume}` : "";
      const doi = paper.doi ? ` https://doi.org/${paper.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : "";
      return `${authorStr} (${paper.year}). ${paper.title}. ${paper.journal}${vol}.${doi}`;
    }

    if (style === "gbt") {
      const list = (paper.authors || []).map((a) => {
        const { first, last } = splitName(a);
        const init = first
          .split(/[\s-]+/)
          .filter(Boolean)
          .map((p) => p[0].toUpperCase())
          .join(" ");
        return init ? `${last.toUpperCase()} ${init}` : last.toUpperCase();
      });
      const authorsStr = list.length > 3 ? `${list.slice(0, 3).join(", ")}, et al` : list.join(", ");
      const vol = paper.volume ? `, ${paper.volume}` : "";
      const doi = paper.doi ? ` DOI:${paper.doi.replace(/^https?:\/\/doi\.org\//i, "")}.` : "";
      return `${authorsStr}. ${paper.title}[J]. ${paper.journal}, ${paper.year}${vol}.${doi}`;
    }

    if (paper.bibtex && paper.bibtex.trim().startsWith("@")) {
      return paper.bibtex.trim();
    }
    const firstLast = splitName((paper.authors || ["author"])[0]).last.toLowerCase().replace(/[^a-z0-9]/g, "") || "paper";
    const key = `${firstLast}${paper.year || ""}`;
    const authorsBib = (paper.authors || [])
      .map((a) => {
        const { first, last } = splitName(a);
        return first ? `${last}, ${first}` : last;
      })
      .join(" and ");
    const lines = [
      `@article{${key},`,
      `  title     = {${paper.title}},`,
      `  author    = {${authorsBib}},`,
      `  journal   = {${paper.journal}},`,
      `  year      = {${paper.year}}`,
      `}`
    ];
    return lines.join("\n");
  }

  /* ---------------- Publisher Vector Emblems & Real QR SVG ---------------- */

  const PUBLISHER_SVGS = {
    elsevier: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.2" y="2.2" width="19.6" height="19.6" rx="3" stroke="currentColor" stroke-width="1.5"/><path d="M12 19V9.5M12 9.5C12 6.8 9.2 5.4 6.6 6.2M12 9.5C12 6.8 14.8 5.4 17.4 6.2M12 12.6C9.9 11.4 8.2 11.4 6.6 12.2M12 12.6C14.1 11.4 15.8 11.4 17.4 12.2" stroke="#c85a23" stroke-width="1.55" stroke-linecap="round"/><circle cx="12" cy="6.2" r="1.25" fill="#c85a23"/></svg>`,
    taylor: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9.4" stroke="currentColor" stroke-width="1.45"/><path d="M7.5 8.5H16.5M12 8.5V16.8M10 13.2H15.2" stroke="#143b8c" stroke-width="1.55" stroke-linecap="round"/></svg>`,
    nature: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.2" y="2.2" width="19.6" height="19.6" rx="2.5" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-width="1.4"/><text x="12" y="16.8" text-anchor="middle" font-family="Georgia, serif" font-size="14.5" font-weight="700" fill="currentColor">n</text><circle cx="17.2" cy="7.2" r="1.5" fill="#b43c2c"/></svg>`,
    springer: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.2" y="2.2" width="19.6" height="19.6" rx="3" stroke="currentColor" stroke-width="1.4"/><path d="M8.5 18.2H16.2L15.4 14.4C15.1 12.6 16.5 11.2 16.8 9.2C17 7.6 15.6 6.1 13.7 5.8L12.6 4.7L11.6 6.1C9.7 6.8 8.4 8.5 8.2 10.6L10.8 10.1L9.6 12.8L8.5 18.2Z" stroke="#2c5c85" stroke-width="1.45" stroke-linejoin="round"/></svg>`,
    ieee: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2.4L21.6 12L12 21.6L2.4 12L12 2.4Z" stroke="#1e5688" stroke-width="1.55" stroke-linejoin="round"/><path d="M12 6.8V17.2M8.2 10.6L12 6.8L15.8 10.6M8.2 13.4L12 17.2L15.8 13.4" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    generic: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 3.5H14.5L18.5 7.5V20.5H6V3.5Z" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><path d="M14.2 3.8V7.8H18.2M8.8 11.4H15.4M8.8 14.6H15.4M8.8 17.6H12.8" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>`
  };

  function getPublisherSvg(publisher, journal) {
    const hay = `${publisher || ""} ${journal || ""}`.toLowerCase();
    if (hay.includes("elsevier") || hay.includes("results in engineering") || hay.includes("sustainable energy")) return PUBLISHER_SVGS.elsevier;
    if (hay.includes("taylor") || hay.includes("francis") || hay.includes("asian architecture")) return PUBLISHER_SVGS.taylor;
    if (hay.includes("nature")) return PUBLISHER_SVGS.nature;
    if (hay.includes("springer")) return PUBLISHER_SVGS.springer;
    if (hay.includes("ieee")) return PUBLISHER_SVGS.ieee;
    return PUBLISHER_SVGS.generic;
  }

  function generateQrSvg(text, cellColor) {
    const payload = (text || "").trim();
    if (!payload) return "";
    const url = /^https?:\/\//i.test(payload)
      ? payload
      : `https://doi.org/${payload.replace(/^doi:\s*/i, "")}`;
    if (typeof window.qrcode === "function") {
      try {
        const qr = window.qrcode(0, "M");
        qr.addData(url);
        qr.make();
        const count = qr.getModuleCount();
        const quiet = 1;
        const size = count + quiet * 2;
        const rects = [];
        for (let r = 0; r < count; r += 1) {
          for (let c = 0; c < count; c += 1) {
            if (qr.isDark(r, c)) rects.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
          }
        }
        return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="DOI QR Code"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${rects.join("")}" fill="${cellColor || "#1c1b19"}"/></svg>`;
      } catch (_) {}
    }
    return "";
  }

  /* ---------------- PDF.js Rendering Engine ---------------- */

  async function ensurePdfJs() {
    if (!window.pdfjsLib) throw new Error("PDF.js not loaded");
    if (window.location && window.location.protocol !== "file:" && window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER_URL;
    }
    return window.pdfjsLib;
  }

  async function openPdfDoc(paper) {
    if (!paper.pdfUrl && !paper._localBytes) return null;
    const lib = await ensurePdfJs();
    const key = paper.id || paper.pdfUrl;
    if (docCache.has(key)) return docCache.get(key);

    let source = null;
    if (paper._localBytes) {
      source = { data: new Uint8Array(paper._localBytes.slice(0)) };
    } else if (paper.pdfUrl) {
      if (window.location && window.location.protocol === "file:") return null;
      source = { url: paper.pdfUrl };
    }
    if (!source) return null;

    const pdfDoc = await lib.getDocument({ ...source, cMapUrl: CMAP_URL, cMapPacked: true, enableXfa: false }).promise;
    docCache.set(key, pdfDoc);
    return pdfDoc;
  }

  async function renderPageToCanvas(pdfDoc, pageNum, canvas, displayWidth) {
    const page = await pdfDoc.getPage(pageNum);
    const baseVp = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2.2);
    const cssScale = displayWidth / baseVp.width;
    const vp = page.getViewport({ scale: cssScale * dpr });

    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    canvas.style.width = `${Math.round(displayWidth)}px`;
    canvas.style.height = `${Math.round(baseVp.height * cssScale)}px`;

    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return {
      width: Math.round(displayWidth),
      height: Math.round(baseVp.height * cssScale)
    };
  }

  /* ---------------- Physical A4 Hanging Sheet Renderer ---------------- */

  function renderAcademicFallbackHtml(paper) {
    const authors = (paper.authors || []).join(", ");
    const abstractText = paper.abstract || "";
    const highlights = (paper.highlights || []).join(" ");
    const kwText = (paper.keywords || []).slice(0, 4).join(" · ");
    const col1 = highlights || abstractText.slice(0, 180);
    const col2 =
      abstractText.length > 120
        ? abstractText.slice(Math.floor(abstractText.length * 0.35))
        : "1. Introduction — Architectural and energy modeling investigations presented in this study provide quantitative probabilistic guidance for climate-resilient pastoral buildings.";

    return `
      <div class="paper-typeset-fallback" aria-hidden="true">
        <div class="typeset-masthead">
          <span>${escapeHtml(paper.journal)}</span>
          <span>${escapeHtml(paper.volume || String(paper.year))}</span>
        </div>
        <h4 class="typeset-title">${escapeHtml(paper.title)}</h4>
        <p class="typeset-authors">${escapeHtml(authors)}</p>
        ${paper.affiliation ? `<p class="typeset-affil">${escapeHtml(paper.affiliation)}</p>` : ""}
        <div class="typeset-abstract-box">
          <div class="typeset-abstract-label">Abstract</div>
          <p class="typeset-abstract-text">${escapeHtml(abstractText)}</p>
        </div>
        <div class="typeset-columns">
          <div>
            <h5 class="typeset-col-heading">1. Introduction</h5>
            <p class="typeset-col-body">${escapeHtml(col1)}</p>
          </div>
          <div>
            <h5 class="typeset-col-heading">2. Methodology</h5>
            <p class="typeset-col-body">${escapeHtml(col2)}</p>
          </div>
        </div>
        <div class="typeset-footer">
          <span>${escapeHtml(kwText || paper.publisher || "Academic Archive")}</span>
          <span>${escapeHtml(paper.volume || String(paper.year))}</span>
        </div>
      </div>
    `;
  }

  function renderPaperUnitHtml(paper, readHintLabel) {
    const tilt = getDeterministicTilt(paper);
    const clipLeft = getClipSkew(paper, "L");
    const clipRight = getClipSkew(paper, "R");
    const publisherSvg = getPublisherSvg(paper.publisher, paper.journal);
    const doiUrl = paper.doi ? `https://doi.org/${paper.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : "";
    const qrPayload = doiUrl || paper.scholarUrl || "";
    const qrSvg = qrPayload ? generateQrSvg(qrPayload) : "";

    const badgesHtml = (paper.badges || [])
      .map((b) => `<span class="washi-badge washi-badge--${escapeHtml(b.position || "top-right")} washi-badge--${escapeHtml(b.tone || "terracotta")}">${escapeHtml(b.text)}</span>`)
      .join("");

    const surfaceContent = paper.firstPageImg
      ? `<img class="paper-cover-image" src="${escapeHtml(paper.firstPageImg)}" alt="${escapeHtml(paper.title)}" decoding="async" />`
      : renderAcademicFallbackHtml(paper);

    const citationLine = [paper.year, paper.volume].filter(Boolean).join(" · ");
    const partitionLine = [
      paper.partition,
      paper.impactFactor && /^\d+(\.\d+)?$/.test(paper.impactFactor) ? `IF ${paper.impactFactor}` : paper.impactFactor
    ]
      .filter(Boolean)
      .join(" · ");

    return `
      <article class="paper-hang-unit" data-paper-id="${escapeHtml(paper.id)}">
        <div class="binder-clips-group" aria-hidden="true">
          <img class="binder-clip binder-clip--left" src="./assets/hardware/clip-binder.png" alt="" style="--clip-left-rot: ${clipLeft}deg" draggable="false" />
          <img class="binder-clip binder-clip--right" src="./assets/hardware/clip-binder.png" alt="" style="--clip-right-rot: ${clipRight}deg" draggable="false" />
        </div>

        <button
          type="button"
          class="paper-sheet-button"
          data-action="open-paper"
          data-paper-id="${escapeHtml(paper.id)}"
          data-tilt="${tilt}"
          style="--paper-tilt: ${tilt}deg"
          aria-label="${escapeHtml(paper.title)}"
        >
          <div class="paper-print-surface">
            ${surfaceContent}
            <div class="paper-grain-overlay" aria-hidden="true"></div>
            <div class="paper-curvature-sheen" aria-hidden="true"></div>
            <span class="paper-read-hint" aria-hidden="true">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
              ${escapeHtml(readHintLabel || "Take Down & Read")}
            </span>
          </div>
        </button>

        ${badgesHtml}

        <div class="paper-plaque">
          <div class="plaque-meta">
            <span class="plaque-publisher-icon" title="${escapeHtml(paper.publisher || paper.journal)}">${publisherSvg}</span>
            <div class="plaque-text">
              <div class="plaque-journal" title="${escapeHtml(paper.journal)}">${escapeHtml(paper.journal)}</div>
              <div class="plaque-citation-line">${escapeHtml(citationLine)}</div>
              ${partitionLine ? `<div class="plaque-partition-line">${escapeHtml(partitionLine)}</div>` : ""}
            </div>
          </div>
          ${
            qrSvg
              ? `<a class="plaque-qr-wrap" href="${escapeHtml(qrPayload)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(doiUrl ? "DOI: " + paper.doi : "Google Scholar")}"><span class="sr-only"></span>${qrSvg}</a>`
              : ""
          }
        </div>
      </article>
    `;
  }

  function renderSingleRail(container, papers, options) {
    const opts = options || {};
    const cols = opts.cols || Math.min(3, Math.max(1, papers.length));
    const readHint = opts.readHint || "Take Down & Read";
    const embeddedCls = opts.embedded ? " rail-papers-row--embedded" : "";

    const midAnchorHtml =
      cols >= 3
        ? `<img class="cable-anchor cable-anchor--mid" src="./assets/hardware/cable-mount-mid.png" alt="" style="left: calc(var(--concrete-width) + (100% - var(--concrete-width)) * 0.50)" aria-hidden="true" draggable="false" />`
        : "";

    const railMarkerHtml = opts.railLabel
      ? `<div class="concrete-marker" style="top: 52px;" aria-hidden="true">
           <span class="concrete-marker-code">${escapeHtml(opts.railLabel)}</span>
           <span class="concrete-marker-sub">${escapeHtml(opts.railSub || "")}</span>
         </div>`
      : "";

    container.innerHTML = `
      <div class="cable-rail-section">
        ${railMarkerHtml}
        <div class="steel-cable-track" aria-hidden="true"></div>
        <img class="cable-anchor cable-anchor--left" src="./assets/hardware/cable-mount.png" alt="" aria-hidden="true" draggable="false" />
        ${midAnchorHtml}
        <img class="cable-anchor cable-anchor--right" src="./assets/hardware/cable-mount.png" alt="" aria-hidden="true" draggable="false" />
        <div class="rail-papers-row${embeddedCls}" style="--rail-cols: ${cols}">
          ${papers.map((p) => renderPaperUnitHtml(p, readHint)).join("")}
        </div>
      </div>
    `;
  }

  /* ---------------- Silky FLIP Take-Down & Archival PDF Reader Controller ---------------- */

  class ReaderModalController {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this.activePaper = null;
      this.activeUnitEl = null;
      this.pdfDoc = null;
      this.totalPages = 1;
      this.currentPage = 1;
      this.zoom = 1.0;
      this.viewMode = "scroll";
      this.citationStyle = "bibtex";
      this.loupeEnabled = false;
      this.thumbsOpen = false;
      this.focusRead = false;
      this.isAnimating = false;
      this.renderedPages = new Set();
      this.pageObserver = null;
      this.pageFrames = [];
      this.ownerName = "Xinsen Wang";
      this.renderGeneration = 0;

      this.el = this._collectElements();
      if (this.el.overlay) this._bindEvents();
    }

    _t(key, fallback) {
      if (window.SITE_I18N && typeof window.SITE_I18N.t === "function") {
        const val = window.SITE_I18N.t(key);
        if (val && val !== key) return val;
      }
      return fallback || key;
    }

    _lang() {
      return (window.SITE_I18N && window.SITE_I18N.getLang && window.SITE_I18N.getLang()) || "en";
    }

    _collectElements() {
      const $ = (id) => document.getElementById(id);
      return {
        overlay: $("reader-overlay"),
        shell: $("reader-shell"),
        stage: $("reader-stage"),
        thumbs: $("reader-thumbs"),
        pagesViewport: $("reader-pages-viewport"),
        loupe: $("reader-loupe"),
        loupeCanvas: $("reader-loupe-canvas"),
        closeBtn: $("dossier-close-btn"),
        toolbarCloseBtn: $("reader-toolbar-close"),
        modeScrollBtn: $("reader-mode-scroll"),
        modeSingleBtn: $("reader-mode-single"),
        thumbsToggleBtn: $("reader-toggle-thumbs"),
        loupeToggleBtn: $("reader-toggle-loupe"),
        focusToggleBtn: $("reader-toggle-focus"),
        zoomOutBtn: $("reader-zoom-out"),
        zoomInBtn: $("reader-zoom-in"),
        zoomResetBtn: $("reader-zoom-reset"),
        zoomReadout: $("reader-zoom-readout"),
        prevPageBtn: $("reader-prev-page"),
        nextPageBtn: $("reader-next-page"),
        sidePrevBtn: $("reader-side-prev"),
        sideNextBtn: $("reader-side-next"),
        pageInput: $("reader-page-input"),
        pageTotal: $("reader-page-total"),
        dossierVenue: $("dossier-venue"),
        dossierTitle: $("dossier-title"),
        dossierAuthors: $("dossier-authors"),
        dossierAffil: $("dossier-affiliation"),
        dossierMetrics: $("dossier-metrics"),
        doiLinkBtn: $("dossier-doi-link"),
        pdfDownloadBtn: $("dossier-pdf-download"),
        gaWrap: $("dossier-ga-wrap"),
        gaFrame: $("dossier-ga-frame"),
        gaImg: $("dossier-ga-img"),
        dossierHighlightsWrap: $("dossier-highlights-wrap"),
        dossierHighlights: $("dossier-highlights"),
        dossierAbstract: $("dossier-abstract"),
        dossierKeywordsWrap: $("dossier-keywords-wrap"),
        dossierKeywords: $("dossier-keywords"),
        dossierDoiCard: $("dossier-doi-card"),
        dossierDoiQr: $("dossier-doi-qr"),
        dossierDoiText: $("dossier-doi-text"),
        citationTabs: Array.from(document.querySelectorAll("[data-cite-style]")),
        citationCopyBtn: $("citation-copy-btn"),
        citationCode: $("citation-code")
      };
    }

    _bindEvents() {
      const { el } = this;
      el.closeBtn.addEventListener("click", () => this.close());
      el.toolbarCloseBtn.addEventListener("click", () => this.close());
      el.overlay.addEventListener("click", (e) => {
        if (e.target === el.overlay || e.target === el.pagesViewport) this.close();
      });

      el.modeScrollBtn.addEventListener("click", () => this.setViewMode("scroll"));
      el.modeSingleBtn.addEventListener("click", () => this.setViewMode("single"));
      el.thumbsToggleBtn.addEventListener("click", () => this.toggleThumbs());
      el.loupeToggleBtn.addEventListener("click", () => this.toggleLoupe());
      el.focusToggleBtn.addEventListener("click", () => this.toggleFocusRead());

      el.zoomOutBtn.addEventListener("click", () => this.setZoom(this.zoom - 0.15));
      el.zoomInBtn.addEventListener("click", () => this.setZoom(this.zoom + 0.15));
      el.zoomResetBtn.addEventListener("click", () => this.setZoom(1.0));

      el.prevPageBtn.addEventListener("click", () => this.goToPage(this.currentPage - 1));
      el.nextPageBtn.addEventListener("click", () => this.goToPage(this.currentPage + 1));
      el.sidePrevBtn.addEventListener("click", () => this.goToPage(this.currentPage - 1));
      el.sideNextBtn.addEventListener("click", () => this.goToPage(this.currentPage + 1));

      el.pageInput.addEventListener("change", () => {
        const val = parseInt(el.pageInput.value, 10);
        if (Number.isFinite(val)) this.goToPage(val);
        else el.pageInput.value = String(this.currentPage);
      });

      el.pagesViewport.addEventListener(
        "wheel",
        (e) => {
          if (!this.activePaper) return;
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            this.setZoom(this.zoom + (e.deltaY < 0 ? 0.12 : -0.12));
          }
        },
        { passive: false }
      );

      el.pagesViewport.addEventListener("mousemove", (e) => this._updateLoupe(e));
      el.pagesViewport.addEventListener("mouseleave", () => el.loupe.classList.remove("is-visible"));

      el.citationTabs.forEach((btn) => {
        btn.addEventListener("click", () => {
          this.citationStyle = btn.dataset.citeStyle || "bibtex";
          this._renderCitation();
        });
      });

      el.citationCopyBtn.addEventListener("click", async () => {
        if (!this.activePaper) return;
        const text = formatCitation(this.activePaper, this.citationStyle);
        try {
          await navigator.clipboard.writeText(text);
        } catch (_) {
          const ta = document.createElement("textarea");
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        this._toast(this._lang() === "zh" ? `已复制 ${this.citationStyle.toUpperCase()} 引用格式` : `Copied ${this.citationStyle.toUpperCase()} citation`);
      });

      if (el.gaFrame) {
        el.gaFrame.addEventListener("click", () => {
          if (this.activePaper && this.activePaper.graphicalAbstract && this.cb.onZoomFigure) {
            this.cb.onZoomFigure(this.activePaper.graphicalAbstract, this.activePaper.title);
          }
        });
      }

      window.addEventListener("keydown", (e) => {
        if (!this.activePaper) return;
        if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
        if (e.key === "Escape") { e.preventDefault(); this.close(); }
        else if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); this.goToPage(this.currentPage + 1); }
        else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); this.goToPage(this.currentPage - 1); }
        else if (e.key === "+" || e.key === "=") { e.preventDefault(); this.setZoom(this.zoom + 0.15); }
        else if (e.key === "-") { e.preventDefault(); this.setZoom(this.zoom - 0.15); }
        else if (e.key === "0") { e.preventDefault(); this.setZoom(1.0); }
        else if (e.key.toLowerCase() === "f") { e.preventDefault(); this.toggleFocusRead(); }
        else if (e.key.toLowerCase() === "l") { e.preventDefault(); this.toggleLoupe(); }
      });

      window.addEventListener("site:langchange", () => {
        if (this.activePaper) this._populateDossier(this.activePaper);
      });
    }

    _toast(msg) {
      if (this.cb.onToast) this.cb.onToast(msg);
    }

    _computePageDisplayWidth() {
      const avail = this.el.pagesViewport.clientWidth - 68;
      const base = Math.max(300, Math.min(avail, 840));
      return Math.round(base * this.zoom);
    }

    async open(paper, sourceButtonEl, ownerName) {
      if (!this.el.overlay || this.isAnimating) return;
      this.isAnimating = true;
      this.renderGeneration += 1;
      const gen = this.renderGeneration;

      this.activePaper = paper;
      this.ownerName = ownerName || "Xinsen Wang";
      this.activeUnitEl = sourceButtonEl ? sourceButtonEl.closest(".paper-hang-unit") : null;
      this.pdfDoc = null;
      this.totalPages = 1;
      this.currentPage = 1;
      this.zoom = 1.0;
      this.viewMode = "scroll";
      this.loupeEnabled = false;
      this.focusRead = false;
      this.thumbsOpen = false;
      this.renderedPages.clear();
      this._disconnectObserver();

      this._syncToolbarState();
      this._populateDossier(paper);

      const sourceRect = sourceButtonEl ? sourceButtonEl.getBoundingClientRect() : null;
      const sourceTilt = sourceButtonEl ? parseFloat(sourceButtonEl.dataset.tilt || "0") : 0;

      this.el.shell.classList.remove("is-focus-read");
      this.el.thumbs.classList.add("is-collapsed");
      this.el.loupe.classList.remove("is-visible");
      this.el.loupeToggleBtn.classList.remove("is-active");
      this.el.thumbsToggleBtn.classList.remove("is-active");
      this.el.focusToggleBtn.classList.remove("is-active");

      document.body.classList.add("is-reader-open");
      this.el.overlay.classList.add("is-open");
      this.el.overlay.setAttribute("aria-hidden", "false");
      this.el.pagesViewport.classList.add("is-hidden-for-flip");

      this._buildInitialPageShell(paper);
      this.el.pagesViewport.scrollTop = 0;
      const dossierScroll = this.el.overlay.querySelector(".dossier-scroll");
      if (dossierScroll) dossierScroll.scrollTop = 0;

      const targetFrame = this.pageFrames[0];
      const targetRect = targetFrame ? targetFrame.getBoundingClientRect() : null;

      if (this.activeUnitEl) this.activeUnitEl.classList.add("is-detached");

      const pdfPromise = openPdfDoc(paper).catch(() => null);

      if (sourceRect && targetRect && targetRect.width > 40) {
        await this._runFlipAnimation({
          paper,
          fromRect: sourceRect,
          toRect: targetRect,
          fromRotate: sourceTilt,
          toRotate: 0,
          duration: 500,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          onMidway: () => this.el.overlay.classList.add("is-settled")
        });
      } else {
        this.el.overlay.classList.add("is-settled");
      }

      if (gen !== this.renderGeneration) return;
      this.el.pagesViewport.classList.remove("is-hidden-for-flip");
      this.isAnimating = false;

      const pdfDoc = await pdfPromise;
      if (gen !== this.renderGeneration) return;

      if (pdfDoc) {
        this.pdfDoc = pdfDoc;
        this.totalPages = pdfDoc.numPages;
        this._syncToolbarState();
        await this._upgradeToFullPdfPages(gen);
        this._buildThumbnails(gen);
      }
    }

    async close() {
      if (!this.activePaper || this.isAnimating) return;
      this.isAnimating = true;
      this.renderGeneration += 1;

      const paper = this.activePaper;
      const unitEl = this.activeUnitEl;
      const destBtn = unitEl ? unitEl.querySelector(".paper-sheet-button") : null;
      const currentFrame = this.pageFrames[this.currentPage - 1] || this.pageFrames[0];

      this.el.loupe.classList.remove("is-visible");
      this.el.overlay.classList.remove("is-settled");

      const fromRect = currentFrame ? currentFrame.getBoundingClientRect() : null;
      const destRect = destBtn ? destBtn.getBoundingClientRect() : null;
      const destTilt = destBtn ? parseFloat(destBtn.dataset.tilt || "0") : 0;

      const destInView =
        destRect && destRect.width > 20 && destRect.bottom > -40 && destRect.top < window.innerHeight + 40;

      if (fromRect && destInView) {
        this.el.pagesViewport.classList.add("is-hidden-for-flip");
        document.body.classList.remove("is-reader-open");
        this.el.overlay.classList.remove("is-open");

        await this._runFlipAnimation({
          paper,
          fromRect,
          toRect: destRect,
          fromRotate: 0,
          toRotate: destTilt,
          duration: 400,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          captureCanvas: currentFrame.querySelector("canvas")
        });
      } else {
        document.body.classList.remove("is-reader-open");
        this.el.overlay.classList.remove("is-open");
        await new Promise((r) => setTimeout(r, 240));
      }

      if (unitEl) unitEl.classList.remove("is-detached");
      this._disconnectObserver();
      this.el.overlay.setAttribute("aria-hidden", "true");
      this.el.pagesViewport.classList.remove("is-hidden-for-flip");
      this.el.pagesViewport.innerHTML = "";
      this.el.thumbs.innerHTML = "";
      this.pageFrames = [];
      this.activePaper = null;
      this.activeUnitEl = null;
      this.pdfDoc = null;
      this.isAnimating = false;
    }

    _runFlipAnimation({ paper, fromRect, toRect, fromRotate, toRotate, duration, easing, onMidway, captureCanvas }) {
      return new Promise((resolve) => {
        const clone = document.createElement("div");
        clone.className = "flip-flying-sheet";
        clone.style.left = `${fromRect.left}px`;
        clone.style.top = `${fromRect.top}px`;
        clone.style.width = `${fromRect.width}px`;
        clone.style.height = `${fromRect.height}px`;

        if (captureCanvas && captureCanvas.width > 0 && captureCanvas.height > 0) {
          try {
            const img = document.createElement("img");
            img.src = captureCanvas.toDataURL("image/jpeg", 0.86);
            clone.appendChild(img);
          } catch (_) {
            if (paper.firstPageImg) clone.innerHTML = `<img src="${escapeHtml(paper.firstPageImg)}" alt="" />`;
          }
        } else if (paper.firstPageImg) {
          clone.innerHTML = `<img src="${escapeHtml(paper.firstPageImg)}" alt="" />`;
        } else {
          clone.innerHTML = renderAcademicFallbackHtml(paper);
        }

        const grain = document.createElement("div");
        grain.className = "paper-grain-overlay";
        clone.appendChild(grain);
        document.body.appendChild(clone);

        const dx = toRect.left - fromRect.left;
        const dy = toRect.top - fromRect.top;
        const sx = toRect.width / Math.max(1, fromRect.width);
        const sy = toRect.height / Math.max(1, fromRect.height);
        const timer = onMidway ? setTimeout(onMidway, Math.round(duration * 0.42)) : null;

        if (typeof clone.animate === "function") {
          const anim = clone.animate(
            [
              { transform: `translate3d(0px, 0px, 0) scale(1, 1) rotate(${fromRotate}deg)` },
              { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy}) rotate(${toRotate}deg)` }
            ],
            { duration, easing, fill: "forwards" }
          );
          const done = () => {
            if (timer) clearTimeout(timer);
            if (onMidway) onMidway();
            clone.remove();
            resolve();
          };
          anim.onfinish = done;
          anim.oncancel = done;
        } else {
          if (timer) clearTimeout(timer);
          if (onMidway) onMidway();
          clone.remove();
          resolve();
        }
      });
    }

    _buildInitialPageShell(paper) {
      const displayW = this._computePageDisplayWidth();
      const displayH = Math.round(displayW * (297 / 210));
      this.el.pagesViewport.innerHTML = "";

      const frame = document.createElement("div");
      frame.className = "reader-page-frame";
      frame.dataset.page = "1";
      frame.style.width = `${displayW}px`;
      frame.style.height = `${displayH}px`;

      const canvas = document.createElement("canvas");
      canvas.className = "reader-page-canvas";
      frame.appendChild(canvas);

      if (paper.firstPageImg) {
        const preview = document.createElement("img");
        preview.className = "reader-page-preview";
        preview.src = paper.firstPageImg;
        preview.alt = paper.title;
        frame.appendChild(preview);
      } else {
        const fb = document.createElement("div");
        fb.className = "reader-page-preview";
        fb.innerHTML = renderAcademicFallbackHtml(paper);
        frame.appendChild(fb);
      }

      const grain = document.createElement("div");
      grain.className = "reader-page-grain";
      frame.appendChild(grain);

      const badge = document.createElement("span");
      badge.className = "reader-page-badge";
      badge.textContent = "1 / 1";
      frame.appendChild(badge);

      this.el.pagesViewport.appendChild(frame);
      this.pageFrames = [frame];
    }

    async _upgradeToFullPdfPages(gen) {
      if (!this.pdfDoc) return;
      const page1 = await this.pdfDoc.getPage(1);
      if (gen !== this.renderGeneration) return;

      const vp = page1.getViewport({ scale: 1 });
      const ratio = vp.height / vp.width;
      const displayW = this._computePageDisplayWidth();
      const displayH = Math.round(displayW * ratio);

      const frame1 = this.pageFrames[0];
      frame1.style.width = `${displayW}px`;
      frame1.style.height = `${displayH}px`;
      const badge1 = frame1.querySelector(".reader-page-badge");
      if (badge1) badge1.textContent = `1 / ${this.totalPages}`;

      for (let p = 2; p <= this.totalPages; p += 1) {
        const frame = document.createElement("div");
        frame.className = "reader-page-frame";
        frame.dataset.page = String(p);
        frame.style.width = `${displayW}px`;
        frame.style.height = `${displayH}px`;

        const skel = document.createElement("div");
        skel.className = "reader-page-skeleton";
        skel.textContent = `Loading Page ${p}…`;
        frame.appendChild(skel);

        const canvas = document.createElement("canvas");
        canvas.className = "reader-page-canvas";
        frame.appendChild(canvas);

        const grain = document.createElement("div");
        grain.className = "reader-page-grain";
        frame.appendChild(grain);

        const badge = document.createElement("span");
        badge.className = "reader-page-badge";
        badge.textContent = `${p} / ${this.totalPages}`;
        frame.appendChild(badge);

        this.el.pagesViewport.appendChild(frame);
        this.pageFrames.push(frame);
      }

      this._applyViewModeVisibility();
      this._setupPageObserver(gen);
      await this._renderSinglePage(1, gen);
      if (this.totalPages >= 2 && gen === this.renderGeneration) {
        this._renderSinglePage(2, gen);
      }
    }

    async _renderSinglePage(pageNum, gen) {
      if (!this.pdfDoc || pageNum < 1 || pageNum > this.totalPages) return;
      const key = `${pageNum}@${Math.round(this.zoom * 100)}`;
      if (this.renderedPages.has(key)) return;
      this.renderedPages.add(key);

      const frame = this.pageFrames[pageNum - 1];
      if (!frame) return;
      const canvas = frame.querySelector("canvas");
      const displayW = this._computePageDisplayWidth();

      try {
        const dim = await renderPageToCanvas(this.pdfDoc, pageNum, canvas, displayW);
        if (gen !== this.renderGeneration) return;
        frame.style.width = `${dim.width}px`;
        frame.style.height = `${dim.height}px`;
        const preview = frame.querySelector(".reader-page-preview");
        if (preview) preview.classList.add("is-faded");
        const skel = frame.querySelector(".reader-page-skeleton");
        if (skel) skel.remove();
      } catch (_) {
        this.renderedPages.delete(key);
      }
    }

    _setupPageObserver(gen) {
      this._disconnectObserver();
      if (!("IntersectionObserver" in window)) return;
      this.pageObserver = new IntersectionObserver(
        (entries) => {
          let topVisible = null;
          let maxRatio = 0;
          for (const entry of entries) {
            const p = Number(entry.target.dataset.page);
            if (entry.isIntersecting) {
              this._renderSinglePage(p, gen);
              if (p + 1 <= this.totalPages) this._renderSinglePage(p + 1, gen);
              if (entry.intersectionRatio > maxRatio) {
                maxRatio = entry.intersectionRatio;
                topVisible = p;
              }
            }
          }
          if (this.viewMode === "scroll" && topVisible && topVisible !== this.currentPage) {
            this.currentPage = topVisible;
            this._syncToolbarState();
          }
        },
        { root: this.el.pagesViewport, rootMargin: "320px 0px", threshold: [0.05, 0.35, 0.65] }
      );
      this.pageFrames.forEach((f) => this.pageObserver.observe(f));
    }

    _disconnectObserver() {
      if (this.pageObserver) {
        this.pageObserver.disconnect();
        this.pageObserver = null;
      }
    }

    async _buildThumbnails(gen) {
      if (!this.pdfDoc) return;
      this.el.thumbs.innerHTML = "";
      const frag = document.createDocumentFragment();
      for (let p = 1; p <= this.totalPages; p += 1) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = `reader-thumb-item${p === this.currentPage ? " is-active" : ""}`;
        item.dataset.page = String(p);
        item.innerHTML = `<canvas class="reader-thumb-canvas"></canvas><span class="reader-thumb-num">${p}</span>`;
        item.addEventListener("click", () => this.goToPage(p));
        frag.appendChild(item);
      }
      this.el.thumbs.appendChild(frag);
      const canvases = this.el.thumbs.querySelectorAll(".reader-thumb-canvas");
      for (let i = 0; i < canvases.length; i += 1) {
        if (gen !== this.renderGeneration) return;
        try { await renderPageToCanvas(this.pdfDoc, i + 1, canvases[i], 102); } catch (_) {}
      }
    }

    setViewMode(mode) {
      this.viewMode = mode === "single" ? "single" : "scroll";
      this._applyViewModeVisibility();
      this._syncToolbarState();
      if (this.viewMode === "single") {
        this._renderSinglePage(this.currentPage, this.renderGeneration);
      } else {
        const target = this.pageFrames[this.currentPage - 1];
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    _applyViewModeVisibility() {
      const isSingle = this.viewMode === "single";
      this.el.stage.classList.toggle("is-single-mode", isSingle);
      this.pageFrames.forEach((frame, idx) => {
        if (!isSingle) {
          frame.style.display = "";
          frame.classList.remove("is-entering");
        } else {
          const active = idx + 1 === this.currentPage;
          frame.style.display = active ? "" : "none";
          if (active) {
            frame.classList.remove("is-entering");
            void frame.offsetWidth;
            frame.classList.add("is-entering");
          }
        }
      });
    }

    goToPage(pageNum) {
      const clamped = Math.max(1, Math.min(this.totalPages, pageNum));
      this.currentPage = clamped;
      this._syncToolbarState();
      if (this.viewMode === "single") {
        this._applyViewModeVisibility();
        this.el.pagesViewport.scrollTop = 0;
        this._renderSinglePage(clamped, this.renderGeneration);
      } else {
        const frame = this.pageFrames[clamped - 1];
        if (frame) {
          frame.scrollIntoView({ behavior: "smooth", block: "start" });
          this._renderSinglePage(clamped, this.renderGeneration);
        }
      }
    }

    setZoom(nextZoom) {
      const clamped = Math.max(0.7, Math.min(2.4, Number(nextZoom.toFixed(2))));
      if (clamped === this.zoom) return;
      this.zoom = clamped;
      this.renderedPages.clear();
      this._syncToolbarState();
      const displayW = this._computePageDisplayWidth();
      this.pageFrames.forEach((frame) => {
        const curW = parseFloat(frame.style.width) || displayW;
        const curH = parseFloat(frame.style.height) || Math.round(displayW * (297 / 210));
        frame.style.width = `${displayW}px`;
        frame.style.height = `${Math.round(displayW * (curH / Math.max(1, curW)))}px`;
      });
      if (this.pdfDoc) {
        const gen = this.renderGeneration;
        this._renderSinglePage(this.currentPage, gen);
        if (this.currentPage + 1 <= this.totalPages) this._renderSinglePage(this.currentPage + 1, gen);
      }
    }

    toggleThumbs() {
      this.thumbsOpen = !this.thumbsOpen;
      this.el.thumbs.classList.toggle("is-collapsed", !this.thumbsOpen);
      this.el.thumbsToggleBtn.classList.toggle("is-active", this.thumbsOpen);
    }

    toggleLoupe() {
      this.loupeEnabled = !this.loupeEnabled;
      this.el.loupeToggleBtn.classList.toggle("is-active", this.loupeEnabled);
      if (!this.loupeEnabled) this.el.loupe.classList.remove("is-visible");
      else this._toast(this._lang() === "zh" ? "已开启高清放大镜，移动鼠标细看公式与图表" : "Magnifier loupe enabled — hover over page");
    }

    toggleFocusRead() {
      this.focusRead = !this.focusRead;
      this.el.shell.classList.toggle("is-focus-read", this.focusRead);
      this.el.focusToggleBtn.classList.toggle("is-active", this.focusRead);
      setTimeout(() => {
        if (this.pdfDoc && this.zoom === 1.0) {
          this.renderedPages.clear();
          this._renderSinglePage(this.currentPage, this.renderGeneration);
        }
      }, 360);
    }

    _updateLoupe(event) {
      if (!this.loupeEnabled) return;
      const frame = event.target.closest(".reader-page-frame");
      if (!frame) { this.el.loupe.classList.remove("is-visible"); return; }
      const canvas = frame.querySelector("canvas");
      const preview = frame.querySelector("img.reader-page-preview");
      const source = canvas && canvas.width > 10 ? canvas : preview;
      if (!source) return;

      const rect = frame.getBoundingClientRect();
      const relX = (event.clientX - rect.left) / rect.width;
      const relY = (event.clientY - rect.top) / rect.height;
      if (relX < 0 || relX > 1 || relY < 0 || relY > 1) {
        this.el.loupe.classList.remove("is-visible");
        return;
      }

      const loupeSize = 210;
      const zoomFactor = 2.4;
      const lc = this.el.loupeCanvas;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      lc.width = loupeSize * dpr;
      lc.height = loupeSize * dpr;
      const ctx = lc.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, lc.width, lc.height);

      const srcW = source.naturalWidth || source.width;
      const srcH = source.naturalHeight || source.height;
      const sw = (srcW / zoomFactor) * (loupeSize / rect.width);
      const sh = (srcH / zoomFactor) * (loupeSize / rect.height);
      ctx.drawImage(source, relX * srcW - sw / 2, relY * srcH - sh / 2, sw, sh, 0, 0, lc.width, lc.height);

      this.el.loupe.style.left = `${Math.min(window.innerWidth - loupeSize - 14, Math.max(14, event.clientX - loupeSize / 2))}px`;
      this.el.loupe.style.top = `${Math.min(window.innerHeight - loupeSize - 14, Math.max(14, event.clientY - loupeSize - 18))}px`;
      this.el.loupe.classList.add("is-visible");
    }

    _syncToolbarState() {
      const { el } = this;
      el.pageInput.value = String(this.currentPage);
      el.pageTotal.textContent = `/ ${this.totalPages}`;
      el.zoomReadout.textContent = `${Math.round(this.zoom * 100)}%`;
      el.prevPageBtn.disabled = this.currentPage <= 1;
      el.nextPageBtn.disabled = this.currentPage >= this.totalPages;
      el.sidePrevBtn.disabled = this.currentPage <= 1;
      el.sideNextBtn.disabled = this.currentPage >= this.totalPages;
      el.modeScrollBtn.classList.toggle("is-active", this.viewMode === "scroll");
      el.modeSingleBtn.classList.toggle("is-active", this.viewMode === "single");
      el.thumbs.querySelectorAll(".reader-thumb-item").forEach((it) => {
        it.classList.toggle("is-active", Number(it.dataset.page) === this.currentPage);
      });
    }

    _populateDossier(paper) {
      const { el } = this;
      const lang = this._lang();
      const ownerLower = (this.ownerName || "").toLowerCase();

      el.dossierVenue.innerHTML = `${getPublisherSvg(paper.publisher, paper.journal)}<span>${escapeHtml(paper.journal)} · ${escapeHtml(paper.year)}</span>`;
      el.dossierTitle.textContent = paper.title;

      el.dossierAuthors.innerHTML = (paper.authors || [])
        .map((author) => {
          const isCorr = author.includes("*");
          const isSelf = ownerLower && cleanAuthorName(author).toLowerCase().includes(ownerLower);
          const cls = isSelf ? "dossier-author-self" : isCorr ? "dossier-author-corr" : "";
          return `<span class="${cls}">${escapeHtml(author)}</span>`;
        })
        .join("");

      el.dossierAffil.textContent = paper.affiliation || "";
      el.dossierAffil.style.display = paper.affiliation ? "" : "none";

      const metrics = [
        { label: this._t("reader.metricVenue", "Journal / Venue"), value: paper.journal },
        { label: this._t("reader.metricVol", "Volume & Year"), value: [paper.volume, paper.year].filter(Boolean).join(" · ") },
        { label: this._t("reader.metricPart", "Ranking"), value: paper.partition || "—" },
        { label: this._t("reader.metricIf", "Metric"), value: paper.impactFactor && /^\d+(\.\d+)?$/.test(paper.impactFactor) ? `IF ${paper.impactFactor}` : (paper.impactFactor || paper.pages || "—") }
      ];
      el.dossierMetrics.innerHTML = metrics
        .map((m) => `<div class="dossier-metric-card"><div class="dossier-metric-label">${escapeHtml(m.label)}</div><div class="dossier-metric-value">${escapeHtml(m.value)}</div></div>`)
        .join("");

      const doiUrl = paper.doi ? `https://doi.org/${paper.doi.replace(/^https?:\/\/doi\.org\//i, "")}` : "";
      if (doiUrl) {
        el.doiLinkBtn.href = doiUrl;
        el.doiLinkBtn.textContent = this._t("reader.openDoi", "Open DOI ↗");
        el.doiLinkBtn.style.display = "";
      } else if (paper.scholarUrl) {
        el.doiLinkBtn.href = paper.scholarUrl;
        el.doiLinkBtn.textContent = this._t("reader.openScholar", "Google Scholar ↗");
        el.doiLinkBtn.style.display = "";
      } else {
        el.doiLinkBtn.style.display = "none";
      }

      if (paper.pdfUrl) {
        el.pdfDownloadBtn.href = paper.pdfUrl;
        el.pdfDownloadBtn.download = `${paper.id || "paper"}.pdf`;
        el.pdfDownloadBtn.style.display = "";
      } else {
        el.pdfDownloadBtn.style.display = "none";
      }

      if (el.gaWrap && el.gaImg) {
        if (paper.graphicalAbstract) {
          el.gaWrap.style.display = "";
          el.gaImg.src = paper.graphicalAbstract;
          el.gaImg.alt = paper.title;
        } else {
          el.gaWrap.style.display = "none";
        }
      }

      const hlList = lang === "zh" && paper.highlightsZh && paper.highlightsZh.length ? paper.highlightsZh : paper.highlights;
      if (hlList && hlList.length) {
        el.dossierHighlightsWrap.style.display = "";
        el.dossierHighlights.innerHTML = hlList.map((h) => `<li>${escapeHtml(h)}</li>`).join("");
      } else {
        el.dossierHighlightsWrap.style.display = "none";
      }

      el.dossierAbstract.textContent = paper.abstract || "";

      if (paper.keywords && paper.keywords.length) {
        el.dossierKeywordsWrap.style.display = "";
        el.dossierKeywords.innerHTML = paper.keywords.map((k) => `<span class="dossier-keyword-pill">${escapeHtml(k)}</span>`).join("");
      } else {
        el.dossierKeywordsWrap.style.display = "none";
      }

      if (doiUrl) {
        el.dossierDoiCard.style.display = "";
        el.dossierDoiQr.innerHTML = generateQrSvg(doiUrl);
        el.dossierDoiText.textContent = doiUrl;
      } else {
        el.dossierDoiCard.style.display = "none";
      }

      this._renderCitation();
    }

    _renderCitation() {
      if (!this.activePaper) return;
      this.el.citationTabs.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.citeStyle === this.citationStyle);
      });
      this.el.citationCode.textContent = formatCitation(this.activePaper, this.citationStyle);
    }
  }

  ns.Engine = {
    escapeHtml,
    getDeterministicTilt,
    getClipSkew,
    cleanAuthorName,
    formatCitation,
    getPublisherSvg,
    generateQrSvg,
    renderAcademicFallbackHtml,
    renderPaperUnitHtml,
    renderSingleRail,
    openPdfDoc,
    renderPageToCanvas,
    ReaderModalController
  };
})(window.PaperWall = window.PaperWall || {});

/* ==========================================================================
   Shared Site Controller — EN/ZH Toggle, 4300K/5400K Lighting Toggle,
   Embedded Paper Wall + Visual List Mode, FLIP Reader, Awards & Portfolio Strip
   ========================================================================== */

(function () {
  const LANG_KEY = "xinsen_site_lang";
  const LIGHT_KEY = "xinsen_gallery_lighting";
  const data = window.SITE_DATA;
  if (!data) return;

  let currentLang = (() => {
    try {
      const s = localStorage.getItem(LANG_KEY);
      if (s === "en" || s === "zh") return s;
    } catch (_) {}
    return "en";
  })();

  let currentLight = (() => {
    try {
      const l = localStorage.getItem(LIGHT_KEY);
      if (l === "gallery-warm" || l === "daylight-museum") return l;
    } catch (_) {}
    return "gallery-warm";
  })();

  let pubViewMode = "wall"; // "wall" | "list"
  let awardsExpanded = false;
  let readerCtrl = null;
  let toastTimer = null;

  function t(key) {
    return (data.i18n[currentLang] && data.i18n[currentLang][key]) || data.i18n.en[key] || key;
  }

  function showToast(msg) {
    const el = document.getElementById("gallery-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2400);
  }

  function openFigureModal(src, alt) {
    const modal = document.getElementById("fig-modal");
    const img = document.getElementById("fig-modal-img");
    if (!modal || !img) return;
    img.src = src;
    img.alt = alt || "";
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
  }

  function applyLighting() {
    document.documentElement.setAttribute("data-lighting", currentLight);
    document.querySelectorAll(".lighting-toggle").forEach((btn) => {
      const label = btn.querySelector("span");
      if (label) {
        label.textContent = currentLight === "gallery-warm" ? t("nav.lightWarm") : t("nav.lightDay");
      }
    });
  }

  function toggleLighting() {
    currentLight = currentLight === "gallery-warm" ? "daylight-museum" : "gallery-warm";
    try { localStorage.setItem(LIGHT_KEY, currentLight); } catch (_) {}
    applyLighting();
    showToast(
      currentLight === "gallery-warm"
        ? (currentLang === "zh" ? "已切换：4300K 暖光美术馆照明" : "Switched to 4300K Warm Gallery Lighting")
        : (currentLang === "zh" ? "已切换：5400K 日光展厅照明" : "Switched to 5400K Daylight Museum Lighting")
    );
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "en";
    const pageType = document.body.dataset.page || "home";
    document.title =
      pageType === "portfolio"
        ? t("meta.portfolioTitle")
        : pageType === "wall"
        ? t("meta.wallTitle")
        : t("meta.title");

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-html]").forEach((el) => {
      el.innerHTML = t(el.getAttribute("data-i18n-html"));
    });

    document.querySelectorAll(".lang-toggle").forEach((btn) => {
      btn.setAttribute("aria-label", currentLang === "en" ? "Switch to Chinese" : "切换为英文");
      btn.querySelectorAll(".lang-toggle__opt").forEach((opt) => {
        opt.classList.toggle("is-active", opt.dataset.lang === currentLang);
      });
    });

    applyLighting();
    renderEmbeddedPaperWall();
    renderVisualAbstractList();
    renderAwards();
    renderHomePortfolioStrip();

    window.dispatchEvent(new CustomEvent("site:langchange", { detail: { lang: currentLang } }));
  }

  function toggleLanguage() {
    currentLang = currentLang === "en" ? "zh" : "en";
    try { localStorage.setItem(LANG_KEY, currentLang); } catch (_) {}
    applyTranslations();
  }

  /* ---- Embedded Physical Hanging Paper Wall (Homepage Centerpiece) ---- */
  function renderEmbeddedPaperWall() {
    const stage = document.getElementById("embedded-paper-wall");
    if (!stage || !window.PaperWall || !window.PaperWall.Engine) return;

    window.PaperWall.Engine.renderSingleRail(stage, data.papers, {
      cols: 3,
      embedded: true,
      readHint: t("wall.readHint"),
      railLabel: t("wall.railLabel"),
      railSub: t("wall.railSub")
    });
  }

  /* ---- Alternative Visual Abstracts List View (Homepage) ---- */
  function renderVisualAbstractList() {
    const container = document.getElementById("visual-pub-list");
    if (!container) return;

    container.innerHTML = data.papers
      .map((p) => {
        const authorsHtml = p.authors
          .map((a) => (a.toLowerCase().includes("xinsen wang") ? `<strong>${a}</strong>` : a))
          .join(", ");
        const summary = currentLang === "zh" ? p.summaryZh : p.summaryEn;
        const ribbonCls = p.firstAuthor ? "visual-pub-ribbon" : "visual-pub-ribbon visual-pub-ribbon--co";
        const ribbonText = (p.badges && p.badges[0] && p.badges[0].text) || `${p.journal} ${p.year}`;
        const doiUrl = p.doi ? `https://doi.org/${p.doi}` : "";

        const mediaHtml = p.graphicalAbstract
          ? `<div class="visual-pub-media" data-zoom-src="${p.graphicalAbstract}" data-zoom-alt="${p.title.replace(/"/g, "&quot;")}">
               <span class="${ribbonCls}">${ribbonText}</span>
               <img src="${p.graphicalAbstract}" alt="${p.title}" decoding="async" />
             </div>`
          : `<div class="visual-pub-media visual-pub-schematic" data-open-reader-id="${p.id}">
               <span class="${ribbonCls}">${ribbonText}</span>
               <span style="font-family:var(--font-mono);font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;color:var(--accent-klein);font-weight:700;margin-bottom:6px;">BIPV-Storage · Probabilistic Forecasting</span>
               <span style="font-weight:700;font-size:14.5px;line-height:1.35;color:var(--ink-primary);">Selective Residual Fusion for Remote Pastoral Buildings</span>
               <span style="margin-top:8px;font-family:var(--font-mono);font-size:11px;color:var(--ink-muted);">${p.journal} · ${p.volume}</span>
             </div>`;

        return `
          <article class="visual-pub-card tactile-cardstock">
            <img class="hw-pin" src="./assets/hardware/pin-steel.png" alt="" aria-hidden="true" />
            ${mediaHtml}
            <div>
              <h3 class="visual-pub-title">${p.title}</h3>
              <p class="visual-pub-authors">${authorsHtml}</p>
              <p class="visual-pub-journal"><em>${p.journal}</em> · ${p.volume}, ${p.publisher}, ${p.year}</p>
              <p class="visual-pub-summary">${summary}</p>
              <div class="visual-pub-actions">
                <button type="button" class="tactile-btn tactile-btn--primary" data-open-reader-id="${p.id}">${t("pub.readWall")}</button>
                ${p.pdfUrl ? `<a class="tactile-btn" href="${p.pdfUrl}" target="_blank" rel="noopener noreferrer">${t("pub.pdf")} ↓</a>` : ""}
                ${doiUrl ? `<a class="tactile-btn" href="${doiUrl}" target="_blank" rel="noopener noreferrer">${t("pub.doi")} ↗</a>` : ""}
                <a class="tactile-btn" href="${p.scholarUrl}" target="_blank" rel="noopener noreferrer">${t("pub.scholar")}</a>
                <button type="button" class="tactile-btn" data-copy-bib="${p.id}">${t("pub.bibtex")}</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    container.querySelectorAll("[data-zoom-src]").forEach((el) => {
      el.addEventListener("click", () => openFigureModal(el.dataset.zoomSrc, el.dataset.zoomAlt));
    });

    container.querySelectorAll("[data-open-reader-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const paper = data.papers.find((p) => p.id === btn.dataset.openReaderId);
        if (paper && readerCtrl) readerCtrl.open(paper, null, data.owner);
      });
    });

    container.querySelectorAll("[data-copy-bib]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const paper = data.papers.find((p) => p.id === btn.dataset.copyBib);
        if (!paper) return;
        try { await navigator.clipboard.writeText(paper.bibtex); } catch (_) {}
        showToast(currentLang === "zh" ? "已复制 BibTeX 引用" : "BibTeX copied to clipboard");
      });
    });
  }

  function setPubViewMode(mode) {
    pubViewMode = mode === "list" ? "list" : "wall";
    const wallStage = document.getElementById("embedded-paper-wall");
    const listWrap = document.getElementById("visual-pub-list-wrap");
    if (wallStage) wallStage.hidden = pubViewMode !== "wall";
    if (listWrap) listWrap.hidden = pubViewMode !== "list";

    document.querySelectorAll("[data-pub-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.pubMode === pubViewMode);
    });
  }

  /* ---- Awards Archival Ledger ---- */
  function renderAwards() {
    const list = document.getElementById("awards-list");
    const toggleBtn = document.getElementById("awards-toggle-btn");
    if (!list) return;

    const visible = awardsExpanded ? data.awards : data.awards.slice(0, 6);
    list.innerHTML = visible
      .map((aw) => {
        const levelText =
          aw.level === "national" ? t("awards.national") : aw.level === "provincial" ? t("awards.provincial") : t("awards.municipal");
        return `
          <li class="award-row ${aw.top ? "award-row--top" : ""}">
            <span class="award-level">${levelText}</span>
            <span class="award-title">${currentLang === "zh" ? aw.titleZh : aw.titleEn}</span>
            <span class="award-prize">${currentLang === "zh" ? aw.prizeZh : aw.prizeEn}</span>
          </li>
        `;
      })
      .join("");

    if (toggleBtn) toggleBtn.textContent = awardsExpanded ? t("awards.showLess") : t("awards.showAll");
  }

  /* ---- Homepage Architectural Pin-Up Preview Strip ---- */
  function renderHomePortfolioStrip() {
    const container = document.getElementById("home-portfolio-thumbs");
    if (!container) return;

    const picks = [data.portfolio[0], data.portfolio[2], data.portfolio[5]];
    container.innerHTML = picks
      .map((item) => {
        const title = currentLang === "zh" ? item.titleZh : item.titleEn;
        const tapeSrc = item.tape === "blue" ? "./assets/hardware/tape-blue.png" : "./assets/hardware/tape-kraft.png";
        return `
          <a class="pinup-mini" href="portfolio.html#${item.id}">
            <img class="hw-tape" src="${tapeSrc}" alt="" aria-hidden="true" />
            <div class="pinup-mini__img-wrap">
              <img src="assets/portfolio/thumbs/${item.cover}.webp" alt="${title}" />
              <div class="paper-grain-overlay" style="opacity:0.22;" aria-hidden="true"></div>
            </div>
            <div class="pinup-mini__caption">
              <span class="pinup-mini__title">${title}</span>
              <span class="pinup-mini__code">NO.${item.id}</span>
            </div>
          </a>
        `;
      })
      .join("");
  }

  function initMobileNav() {
    const masthead = document.querySelector(".masthead");
    const btn = document.querySelector(".nav-mobile-btn");
    if (!masthead || !btn) return;
    btn.addEventListener("click", () => {
      const open = masthead.classList.toggle("is-open");
      btn.setAttribute("aria-expanded", String(open));
    });
    masthead.querySelectorAll(".nav-links a").forEach((link) => {
      link.addEventListener("click", () => {
        masthead.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".lang-toggle").forEach((btn) => btn.addEventListener("click", toggleLanguage));
    document.querySelectorAll(".lighting-toggle").forEach((btn) => btn.addEventListener("click", toggleLighting));

    document.querySelectorAll("[data-pub-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setPubViewMode(btn.dataset.pubMode));
    });

    const awardsBtn = document.getElementById("awards-toggle-btn");
    if (awardsBtn) {
      awardsBtn.addEventListener("click", () => {
        awardsExpanded = !awardsExpanded;
        renderAwards();
      });
    }

    // Init singleton FLIP Reader Modal (shared by index.html & wall.html)
    if (window.PaperWall && window.PaperWall.Engine && document.getElementById("reader-overlay")) {
      readerCtrl = new window.PaperWall.Engine.ReaderModalController({
        onToast: showToast,
        onZoomFigure: openFigureModal
      });
      window.SITE_READER = readerCtrl;

      const embeddedWall = document.getElementById("embedded-paper-wall");
      if (embeddedWall) {
        embeddedWall.addEventListener("click", (e) => {
          const openBtn = e.target.closest('[data-action="open-paper"]');
          if (!openBtn) return;
          const paper = data.papers.find((p) => p.id === openBtn.dataset.paperId);
          if (paper) readerCtrl.open(paper, openBtn, data.owner);
        });
      }

      // Hero Signature Works quick-launch directly into the Archival PDF Reader
      document.querySelectorAll("[data-quick-open-paper]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const paper = data.papers.find((p) => p.id === btn.dataset.quickOpenPaper);
          if (paper) readerCtrl.open(paper, null, data.owner);
        });
      });
    }

    // Figure Zoom Modal close
    const figModal = document.getElementById("fig-modal");
    if (figModal) {
      const closeFig = () => {
        figModal.classList.remove("is-open");
        figModal.setAttribute("aria-hidden", "true");
      };
      figModal.addEventListener("click", closeFig);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && figModal.classList.contains("is-open")) closeFig();
      });
    }

    initMobileNav();
    applyTranslations();
  });

  window.SITE_I18N = {
    getLang: () => currentLang,
    getLight: () => currentLight,
    t,
    showToast
  };
})();

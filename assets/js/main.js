/* ==========================================================================
   Shared Site Controller — Bilingual Engine, Publications Teasers, Awards, Nav
   ========================================================================== */

(function () {
  const STORAGE_KEY = "xinsen_site_lang";
  const data = window.SITE_DATA;
  if (!data) return;

  function getSavedLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "zh") return saved;
    } catch (_) {}
    return "en";
  }

  let currentLang = getSavedLang();

  function t(key) {
    return (data.i18n[currentLang] && data.i18n[currentLang][key]) || data.i18n.en[key] || key;
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "en";
    const pageType = document.body.dataset.page || "home";
    document.title = pageType === "portfolio" ? t("meta.portfolioTitle") : t("meta.title");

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

    renderPublications();
    renderHomePortfolioStrip();
    renderAwards();

    window.dispatchEvent(new CustomEvent("site:langchange", { detail: { lang: currentLang } }));
  }

  function toggleLanguage() {
    currentLang = currentLang === "en" ? "zh" : "en";
    try {
      localStorage.setItem(STORAGE_KEY, currentLang);
    } catch (_) {}
    applyTranslations();
  }

  /* ---- Selected Publications Renderer (Research-First with Teaser Figures) ---- */
  function renderPublications() {
    const container = document.getElementById("publications-list");
    if (!container) return;

    container.innerHTML = data.publications
      .map((pub) => {
        const ribbonCls = pub.firstAuthor ? "pub-venue-ribbon" : "pub-venue-ribbon pub-venue-ribbon--co";
        const primaryHref = pub.pdfUrl || pub.doiUrl || pub.scholarUrl;
        const summary = currentLang === "zh" ? pub.summaryZh : pub.summaryEn;

        const teaserHtml = pub.teaser
          ? `<div class="pub-teaser" data-fig-zoom="${pub.teaser}" title="${pub.title}">
               <span class="${ribbonCls}">${pub.ribbon}</span>
               <img src="${pub.teaser}" alt="${pub.title}" decoding="async" />
             </div>`
          : `<div class="pub-teaser pub-teaser--schematic">
               <span class="${ribbonCls}">${pub.ribbon}</span>
               <span class="pub-schematic-tag">BIPV-Storage · Probabilistic Forecasting</span>
               <span class="pub-schematic-title">Selective Residual Fusion for Remote Pastoral Buildings</span>
               <span class="pub-schematic-meta">Sustainable Energy Technologies &amp; Assessments · Vol. 93</span>
             </div>`;

        const pdfBtn = pub.pdfUrl
          ? `<a class="pub-btn pub-btn--pdf" href="${pub.pdfUrl}" target="_blank" rel="noopener noreferrer">
               <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
               ${t("pub.pdf")}
             </a>`
          : "";

        const doiBtn = pub.doiUrl
          ? `<a class="pub-btn" href="${pub.doiUrl}" target="_blank" rel="noopener noreferrer">${t("pub.doi")}</a>`
          : "";

        return `
          <article class="pub-card">
            ${teaserHtml}
            <div class="pub-content">
              <h3 class="pub-title">
                <a href="${primaryHref}" target="_blank" rel="noopener noreferrer">${pub.title}</a>
              </h3>
              <p class="pub-authors">${pub.authorsHtml}</p>
              <p class="pub-journal"><em>${pub.journal}</em>, ${pub.details}</p>
              <p class="pub-summary">${summary}</p>
              <div class="pub-actions">
                ${pdfBtn}
                ${doiBtn}
                <a class="pub-btn" href="${pub.scholarUrl}" target="_blank" rel="noopener noreferrer">${t("pub.scholar")}</a>
                <button type="button" class="pub-btn" data-bibtex-toggle="${pub.id}">${t("pub.bibtex")}</button>
                <button type="button" class="pub-btn" data-bibtex-copy="${pub.id}"><span>${t("pub.copy")}</span></button>
              </div>
              <div class="pub-bibtex-panel" id="bib-${pub.id}" hidden>
                <pre>${pub.bibtex.replace(/</g, "&lt;")}</pre>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    container.querySelectorAll("[data-bibtex-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const panel = document.getElementById("bib-" + btn.dataset.bibtexToggle);
        if (panel) panel.hidden = !panel.hidden;
      });
    });

    container.querySelectorAll("[data-bibtex-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pub = data.publications.find((p) => p.id === btn.dataset.bibtexCopy);
        if (!pub) return;
        try {
          await navigator.clipboard.writeText(pub.bibtex);
          const span = btn.querySelector("span");
          if (span) {
            span.textContent = t("pub.copied");
            setTimeout(() => (span.textContent = t("pub.copy")), 1500);
          }
        } catch (_) {}
      });
    });

    // Click paper teaser figure to inspect full-size
    const figModal = document.getElementById("fig-modal");
    const figModalImg = document.getElementById("fig-modal-img");
    if (figModal && figModalImg) {
      container.querySelectorAll("[data-fig-zoom]").forEach((el) => {
        el.addEventListener("click", () => {
          figModalImg.src = el.dataset.figZoom;
          figModalImg.alt = el.title || "";
          figModal.classList.add("is-open");
          figModal.setAttribute("aria-hidden", "false");
        });
      });
    }
  }

  /* ---- Compact 3-Card Portfolio Strip at Bottom of Homepage ---- */
  function renderHomePortfolioStrip() {
    const container = document.getElementById("home-portfolio-thumbs");
    if (!container) return;

    const picks = [data.portfolio[0], data.portfolio[2], data.portfolio[5]];
    container.innerHTML = picks
      .map((item) => {
        const title = currentLang === "zh" ? item.titleZh : item.titleEn;
        return `
          <a class="portfolio-mini-card" href="portfolio.html#${item.id}">
            <img src="assets/portfolio/thumbs/${item.cover}.webp" alt="${title}" decoding="async" />
            <span class="portfolio-mini-card__label">${item.id} · ${title}</span>
          </a>
        `;
      })
      .join("");
  }

  /* ---- Awards Renderer ---- */
  let awardsExpanded = false;
  function renderAwards() {
    const list = document.getElementById("awards-list");
    const toggleBtn = document.getElementById("awards-toggle-btn");
    if (!list) return;

    const visible = awardsExpanded ? data.awards : data.awards.slice(0, 6);
    list.innerHTML = visible
      .map((aw) => {
        const levelText =
          aw.level === "national"
            ? t("awards.national")
            : aw.level === "provincial"
            ? t("awards.provincial")
            : t("awards.municipal");
        return `
          <li class="award-row ${aw.top ? "award-row--top" : ""}">
            <span class="award-level">${levelText}</span>
            <span class="award-title">${currentLang === "zh" ? aw.titleZh : aw.titleEn}</span>
            <span class="award-prize">${currentLang === "zh" ? aw.prizeZh : aw.prizeEn}</span>
          </li>
        `;
      })
      .join("");

    if (toggleBtn) {
      toggleBtn.textContent = awardsExpanded ? t("awards.showLess") : t("awards.showAll");
    }
  }

  /* ---- Mobile Nav ---- */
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
    document.querySelectorAll(".lang-toggle").forEach((btn) => {
      btn.addEventListener("click", toggleLanguage);
    });

    const awardsBtn = document.getElementById("awards-toggle-btn");
    if (awardsBtn) {
      awardsBtn.addEventListener("click", () => {
        awardsExpanded = !awardsExpanded;
        renderAwards();
      });
    }

    const figModal = document.getElementById("fig-modal");
    if (figModal) {
      const closeModal = () => {
        figModal.classList.remove("is-open");
        figModal.setAttribute("aria-hidden", "true");
      };
      figModal.addEventListener("click", closeModal);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && figModal.classList.contains("is-open")) closeModal();
      });
    }

    initMobileNav();
    applyTranslations();
  });

  window.SITE_I18N = {
    getLang: () => currentLang,
    t
  };
})();

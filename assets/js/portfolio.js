/* ==========================================================================
   Tactile Architectural Portfolio Controller — Pin-Up Gallery & Light-Table
   ========================================================================== */

(function () {
  const data = window.SITE_DATA;
  if (!data) return;

  let activeCategory = "all";
  let activeView = "grid";
  let lbProject = null;
  let lbPlates = [];
  let lbIndex = 0;

  const gridEl = document.getElementById("portfolio-gallery-grid");
  const lightboxEl = document.getElementById("exhibition-lightbox");
  const lbNumEl = document.getElementById("lb-num");
  const lbTitleEl = document.getElementById("lb-title");
  const lbCounterEl = document.getElementById("lb-counter");
  const lbImgEl = document.getElementById("lb-img");
  const lbThumbsEl = document.getElementById("lb-thumbs");
  const lbCatEl = document.getElementById("lb-cat");
  const lbYearEl = document.getElementById("lb-year");
  const lbContextEl = document.getElementById("lb-context");
  const lbNarrativeEl = document.getElementById("lb-narrative");

  function getLang() {
    return (window.SITE_I18N && window.SITE_I18N.getLang()) || "en";
  }

  function t(key) {
    return (window.SITE_I18N && window.SITE_I18N.t(key)) || key;
  }

  function renderGallery() {
    if (!gridEl) return;
    const lang = getLang();
    const filtered =
      activeCategory === "all"
        ? data.portfolio
        : data.portfolio.filter((item) => item.category === activeCategory);

    gridEl.classList.toggle("is-index-view", activeView === "index");

    gridEl.innerHTML = filtered
      .map((item, idx) => {
        const title = lang === "zh" ? item.titleZh : item.titleEn;
        const subtitle = lang === "zh" ? item.subtitleZh : item.subtitleEn;
        const cat = lang === "zh" ? item.catZh : item.catEn;
        const desc = lang === "zh" ? item.descZh : item.descEn;
        const context = lang === "zh" ? item.contextZh : item.contextEn;
        const tapeSrc = item.tape === "blue" ? "./assets/hardware/tape-blue.png" : "./assets/hardware/tape-kraft.png";
        const tapeRot = idx % 2 === 0 ? -2.4 : 2.1;
        const tilt = typeof item.tilt === "number" ? item.tilt : 0;

        return `
          <article class="pinup-board" style="--board-tilt:${tilt}deg;--tape-rot:${tapeRot}deg" data-project-id="${item.id}" tabindex="0" role="button" aria-label="${title}">
            <img class="pinup-board__tape" src="${tapeSrc}" alt="" aria-hidden="true" draggable="false" />
            <div class="pinup-board__media">
              <img src="assets/portfolio/thumbs/${item.cover}.webp" alt="${title}" />
              <div class="paper-grain-overlay" style="opacity:0.22;" aria-hidden="true"></div>
              <span class="pinup-board__num">NO.${item.id}</span>
              <span class="pinup-board__plates">${item.plates.length} ${t("port.platesSuffix")}</span>
              <div class="pinup-board__overlay">
                <span class="pinup-board__cta">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
                  ${t("port.openViewer")}
                </span>
              </div>
            </div>
            <div class="pinup-board__body">
              <div class="pinup-board__top">
                <span class="pinup-board__cat">${cat}</span>
                <span class="pinup-board__year">${item.year}</span>
              </div>
              <h3 class="pinup-board__title">${title}</h3>
              <p class="pinup-board__subtitle">${subtitle}</p>
              <p class="pinup-board__desc">${desc}</p>
              <div class="pinup-board__footer">
                <span class="pinup-board__award">${context}</span>
                <span>${item.plates.length} ${t("port.platesSuffix")} →</span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    gridEl.querySelectorAll(".pinup-board").forEach((card) => {
      const openHandler = () => openProject(card.dataset.projectId);
      card.addEventListener("click", openHandler);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openHandler();
        }
      });
    });
  }

  function openProject(projectId) {
    const project = data.portfolio.find((p) => p.id === projectId);
    if (!project) return;
    lbProject = project;
    lbPlates = project.plates;
    lbIndex = 0;
    openLightbox();
  }

  function openFullBook() {
    lbProject = {
      id: "01–40",
      catEn: "Complete Architectural Monograph",
      catZh: "完整建筑作品集",
      year: "2020–2025",
      titleEn: "Complete Monograph (All 40 Plates)",
      titleZh: "汪鑫森建筑作品集完整版（全 40 页）",
      contextEn: "Cover, Personal Profile, Research & 9 Architectural Projects",
      contextZh: "包含封面、个人简历、2 项科研成果及全部 9 个建筑设计项目",
      descEn: "Browse the complete 40-page architectural portfolio sequentially from cover to colophon.",
      descZh: "按原版作品集编排顺序，从封面、目录、科研经历到全部 9 个建筑项目完整浏览。"
    };
    lbPlates = Array.from({ length: 40 }, (_, i) => "p" + String(i + 1).padStart(2, "0"));
    lbIndex = 0;
    openLightbox();
  }

  function openLightbox() {
    if (!lightboxEl || !lbProject) return;
    updateLightboxContent();
    lightboxEl.classList.add("is-open");
    lightboxEl.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    if (!lightboxEl) return;
    lightboxEl.classList.remove("is-open");
    lightboxEl.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lbImgEl) lbImgEl.classList.remove("is-zoomed");
    if (window.location.hash) {
      history.replaceState(null, "", window.location.pathname);
    }
  }

  function updateLightboxContent() {
    if (!lbProject || !lbPlates.length) return;
    const lang = getLang();
    const plate = lbPlates[lbIndex];

    lbNumEl.textContent = lbProject.id;
    lbTitleEl.textContent = lang === "zh" ? lbProject.titleZh : lbProject.titleEn;
    lbCounterEl.textContent = `${lbIndex + 1} / ${lbPlates.length}`;
    lbCatEl.textContent = lang === "zh" ? lbProject.catZh : lbProject.catEn;
    lbYearEl.textContent = lbProject.year;
    lbContextEl.textContent = lang === "zh" ? lbProject.contextZh : lbProject.contextEn;
    lbNarrativeEl.textContent = lang === "zh" ? lbProject.descZh : lbProject.descEn;

    lbImgEl.classList.remove("is-zoomed");
    lbImgEl.src = `assets/portfolio/plates/${plate}.webp`;
    lbImgEl.alt = `${lbTitleEl.textContent} — Plate ${lbIndex + 1}`;

    lbThumbsEl.innerHTML = lbPlates
      .map(
        (p, idx) => `
          <button type="button" class="lightbox__thumb ${idx === lbIndex ? "is-active" : ""}" data-thumb-idx="${idx}" aria-label="Plate ${idx + 1}">
            <img src="assets/portfolio/thumbs/${p}.webp" alt="" loading="lazy" />
          </button>
        `
      )
      .join("");

    lbThumbsEl.querySelectorAll(".lightbox__thumb").forEach((btn) => {
      btn.addEventListener("click", () => {
        lbIndex = Number(btn.dataset.thumbIdx);
        updateLightboxContent();
      });
    });

    const activeThumb = lbThumbsEl.querySelector(".lightbox__thumb.is-active");
    if (activeThumb) {
      activeThumb.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }

  function stepPlate(delta) {
    if (!lbPlates.length) return;
    lbIndex = (lbIndex + delta + lbPlates.length) % lbPlates.length;
    updateLightboxContent();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        activeCategory = pill.dataset.category;
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.toggle("is-active", p === pill));
        renderGallery();
      });
    });

    document.querySelectorAll(".view-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeView = btn.dataset.view;
        document.querySelectorAll(".view-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        renderGallery();
      });
    });

    const bookBtn = document.getElementById("open-full-book-btn");
    if (bookBtn) bookBtn.addEventListener("click", openFullBook);

    const closeBtn = document.getElementById("lb-close");
    const prevBtn = document.getElementById("lb-prev");
    const nextBtn = document.getElementById("lb-next");
    const zoomBtn = document.getElementById("lb-zoom");

    if (closeBtn) closeBtn.addEventListener("click", closeLightbox);
    if (prevBtn) prevBtn.addEventListener("click", () => stepPlate(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => stepPlate(1));
    if (zoomBtn) zoomBtn.addEventListener("click", () => lbImgEl.classList.toggle("is-zoomed"));
    if (lbImgEl) lbImgEl.addEventListener("click", () => lbImgEl.classList.toggle("is-zoomed"));

    if (lightboxEl) {
      lightboxEl.addEventListener("click", (e) => {
        if (e.target === lightboxEl) closeLightbox();
      });
    }

    document.addEventListener("keydown", (e) => {
      if (!lightboxEl || !lightboxEl.classList.contains("is-open")) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowLeft") stepPlate(-1);
      if (e.key === "ArrowRight") stepPlate(1);
    });

    window.addEventListener("site:langchange", () => {
      renderGallery();
      if (lightboxEl && lightboxEl.classList.contains("is-open")) updateLightboxContent();
    });

    renderGallery();

    const hashId = window.location.hash.replace("#", "").trim();
    if (hashId && data.portfolio.some((p) => p.id === hashId)) openProject(hashId);
  });
})();

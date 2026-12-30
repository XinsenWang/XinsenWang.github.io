/* ==========================================================================
   Full-Hall Panoramic Paper Wall Controller (wall.html)
   Zoom, Panoramic Drag Strolling, Search/Filters, Year Grouping & PDF Drop
   ========================================================================== */

(function () {
  const data = window.SITE_DATA;
  const Engine = window.PaperWall && window.PaperWall.Engine;
  if (!data || !Engine) return;

  let papers = data.papers.slice();
  const state = {
    query: "",
    yearFilter: "all",
    journalFilter: "all",
    layoutMode: "continuous",
    panoramic: false,
    cleanMode: false,
    scale: 1.0,
    tx: 0,
    ty: 0
  };

  let isDragging = false;
  let didDrag = false;
  let dragStart = { x: 0, y: 0, tx: 0, ty: 0 };
  let readerCtrl = null;

  const $ = (id) => document.getElementById(id);

  function lang() {
    return (window.SITE_I18N && window.SITE_I18N.getLang()) || "en";
  }

  function toast(msg) {
    if (window.SITE_I18N && window.SITE_I18N.showToast) window.SITE_I18N.showToast(msg);
  }

  function computeCols(w) {
    if (w >= 1520) return 4;
    if (w >= 1060) return 3;
    if (w >= 680) return 2;
    return 1;
  }

  function getFiltered() {
    const q = state.query.trim().toLowerCase();
    return papers.filter((p) => {
      if (state.yearFilter !== "all" && String(p.year) !== state.yearFilter) return false;
      if (state.journalFilter !== "all" && p.journal !== state.journalFilter) return false;
      if (q) {
        const hay = [p.title, (p.authors || []).join(" "), p.journal, p.publisher, p.year, p.doi, p.abstract].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function applyTransform() {
    const canvas = $("gallery-canvas");
    if (state.panoramic) {
      canvas.style.transform = `translate3d(${state.tx}px, ${state.ty}px, 0) scale(${state.scale})`;
      canvas.style.width = "";
    } else if (Math.abs(state.scale - 1.0) < 0.005) {
      canvas.style.transform = "";
      canvas.style.width = "";
    } else {
      canvas.style.transform = `scale(${state.scale})`;
      canvas.style.width = `${(100 / state.scale).toFixed(3)}%`;
    }
    $("zoom-slider").value = String(Math.round(state.scale * 100));
    $("zoom-readout").textContent = `${Math.round(state.scale * 100)}%`;
  }

  function setScale(next) {
    state.scale = Math.max(0.6, Math.min(1.4, Number(next.toFixed(2))));
    if (!state.panoramic) { state.tx = 0; state.ty = 0; }
    applyTransform();
  }

  function populateFilters() {
    const isZh = lang() === "zh";
    const years = Array.from(new Set(papers.map((p) => String(p.year)))).sort((a, b) => Number(b) - Number(a));
    const journals = Array.from(new Set(papers.map((p) => p.journal).filter(Boolean)));

    const ySel = $("filter-year");
    const jSel = $("filter-journal");
    ySel.innerHTML = `<option value="all">${isZh ? "全部年份" : "All Years"}</option>` + years.map((y) => `<option value="${y}">${y}</option>`).join("");
    ySel.value = years.includes(state.yearFilter) ? state.yearFilter : "all";

    jSel.innerHTML = `<option value="all">${isZh ? "全部期刊" : "All Journals"}</option>` + journals.map((j) => `<option value="${Engine.escapeHtml(j)}">${Engine.escapeHtml(j)}</option>`).join("");
    jSel.value = journals.includes(state.journalFilter) ? state.journalFilter : "all";
  }

  function syncDockLabels() {
    const isZh = lang() === "zh";
    $("search-input").placeholder = isZh ? "检索标题 / 作者 / 期刊…" : "Search title / author / journal…";
    $("toggle-grouping").textContent = state.layoutMode === "year-grouped" ? (isZh ? "年份分轨" : "By Year") : (isZh ? "连续导轨" : "Continuous");
    $("toggle-grouping").classList.toggle("is-active", state.layoutMode === "year-grouped");
    $("toggle-panoramic").textContent = isZh ? "全景漫游" : "Panorama";
    $("toggle-panoramic").classList.toggle("is-active", state.panoramic);
    $("toggle-clean-mode").textContent = isZh ? "纯净模式" : "Pure Wall";
    $("restore-clean-mode").textContent = isZh ? "退出纯净模式" : "Exit Pure Mode";
    $("curatorial-title").textContent = isZh ? "学术论文实体展墙" : "Published Research Archive";
    $("curatorial-kicker").textContent = isZh ? "EXHIBITION WALL · 建筑、热舒适与城市能源系统" : "EXHIBITION WALL · ARCHITECTURE, THERMAL COMFORT & URBAN ENERGY";
    document.body.classList.toggle("is-clean-mode", state.cleanMode);
    $("gallery-viewport").classList.toggle("is-panoramic", state.panoramic);
  }

  function renderFullWall() {
    const filtered = getFiltered();
    const container = $("exhibition-rails");
    const isZh = lang() === "zh";
    const cols = computeCols(window.innerWidth);
    const readHint = isZh ? "取下精读" : "Take Down & Read";

    if (!filtered.length) {
      container.innerHTML = `
        <div class="gallery-empty-state">
          <h3 style="margin:0 0 8px;">${isZh ? "展墙上暂无匹配论文" : "No Matching Papers"}</h3>
          <p style="margin:0 0 14px;color:var(--ink-secondary);font-size:13.5px;">${isZh ? "请清空筛选条件或更换关键词。" : "Try clearing filters or entering a different keyword."}</p>
          <button type="button" class="tactile-btn tactile-btn--primary" id="wall-reset-filters">${isZh ? "重置筛选" : "Reset Filters"}</button>
        </div>
      `;
      const rb = $("wall-reset-filters");
      if (rb) rb.addEventListener("click", () => {
        state.query = ""; state.yearFilter = "all"; state.journalFilter = "all";
        $("search-input").value = ""; $("filter-year").value = "all"; $("filter-journal").value = "all";
        renderFullWall();
      });
      $("stat-count").textContent = `0 / ${papers.length} WORKS`;
      $("stat-rails").textContent = `0 RAILS`;
      return;
    }

    const rails = [];
    if (state.panoramic) {
      rails.push({ label: String(filtered[0].year || "2026"), sub: "PANORAMA", items: filtered });
    } else if (state.layoutMode === "year-grouped") {
      const map = new Map();
      filtered.forEach((p) => {
        const y = String(p.year || "Archive");
        if (!map.has(y)) map.set(y, []);
        map.get(y).push(p);
      });
      Array.from(map.keys()).sort((a, b) => Number(b) - Number(a)).forEach((y) => {
        const arr = map.get(y);
        for (let i = 0; i < arr.length; i += cols) {
          rails.push({ label: y, sub: `${arr.length} WORKS`, items: arr.slice(i, i + cols) });
        }
      });
    } else {
      for (let i = 0; i < filtered.length; i += cols) {
        const chunk = filtered.slice(i, i + cols);
        rails.push({ label: String(chunk[0].year || "2026"), sub: `RAIL 0${rails.length + 1}`, items: chunk });
      }
    }

    container.innerHTML = rails
      .map((rail) => {
        const midAnchor = cols >= 3
          ? `<img class="cable-anchor cable-anchor--mid" src="./assets/hardware/cable-mount-mid.png" alt="" style="left: calc(var(--concrete-width) + (100% - var(--concrete-width)) * 0.50)" aria-hidden="true" draggable="false" />`
          : "";
        return `
          <section class="cable-rail-section">
            <div class="concrete-rail-marker" aria-hidden="true">
              <span class="concrete-marker-year">${Engine.escapeHtml(rail.label)}</span>
              <span class="concrete-marker-sub">${Engine.escapeHtml(rail.sub)}</span>
            </div>
            <div class="steel-cable-track" aria-hidden="true"></div>
            <img class="cable-anchor cable-anchor--left" src="./assets/hardware/cable-mount.png" alt="" aria-hidden="true" draggable="false" />
            ${midAnchor}
            <img class="cable-anchor cable-anchor--right" src="./assets/hardware/cable-mount.png" alt="" aria-hidden="true" draggable="false" />
            <div class="rail-papers-row" style="--rail-cols: ${cols}">
              ${rail.items.map((p) => Engine.renderPaperUnitHtml(p, readHint)).join("")}
            </div>
          </section>
        `;
      })
      .join("");

    $("stat-count").textContent = `${filtered.length} / ${papers.length} WORKS`;
    $("stat-rails").textContent = `${rails.length} ${rails.length > 1 ? "RAILS" : "RAIL"}`;
  }

  /* Drag-and-Drop temporary preview of any local PDF directly onto the steel rail! */
  async function ingestDroppedPdf(file) {
    if (!window.pdfjsLib) return;
    try {
      const buf = await file.arrayBuffer();
      const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
      const page1 = await doc.getPage(1);
      const vp = page1.getViewport({ scale: 800 / page1.getViewport({ scale: 1 }).width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page1.render({ canvasContext: ctx, viewport: vp }).promise;
      const cover = canvas.toDataURL("image/webp", 0.86);
      const title = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
      const id = `local-${Date.now()}`;
      papers.unshift({
        id,
        title,
        authors: [data.owner],
        journal: "Local Preview PDF",
        publisher: "Local",
        year: new Date().getFullYear(),
        volume: `${doc.numPages} pp.`,
        partition: "Preview",
        impactFactor: "",
        badges: [{ text: "LOCAL PDF", tone: "sage", position: "top-right" }],
        doi: "",
        pdfUrl: "",
        _localBytes: buf,
        firstPageImg: cover,
        keywords: [],
        highlights: [],
        abstract: "Locally dropped PDF mounted onto the exhibition wall for this browser session."
      });
      doc.destroy();
      populateFilters();
      renderFullWall();
      toast(lang() === "zh" ? `已临时挂上：${title}` : `Mounted on wall: ${title}`);
    } catch (_) {
      toast(lang() === "zh" ? "PDF 解析失败" : "Could not parse dropped PDF");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    readerCtrl = window.SITE_READER || new Engine.ReaderModalController({
      onToast: toast,
      onZoomFigure: (src, alt) => {
        const modal = $("fig-modal");
        const img = $("fig-modal-img");
        if (modal && img) {
          img.src = src; img.alt = alt || "";
          modal.classList.add("is-open");
          modal.setAttribute("aria-hidden", "false");
        }
      }
    });

    $("exhibition-rails").addEventListener("click", (e) => {
      if (didDrag) { didDrag = false; return; }
      const btn = e.target.closest('[data-action="open-paper"]');
      if (!btn) return;
      const paper = papers.find((p) => p.id === btn.dataset.paperId);
      if (paper) readerCtrl.open(paper, btn, data.owner);
    });

    $("search-input").addEventListener("input", (e) => { state.query = e.target.value; renderFullWall(); });
    $("filter-year").addEventListener("change", (e) => { state.yearFilter = e.target.value; renderFullWall(); });
    $("filter-journal").addEventListener("change", (e) => { state.journalFilter = e.target.value; renderFullWall(); });
    $("zoom-slider").addEventListener("input", (e) => setScale(Number(e.target.value) / 100));

    $("toggle-grouping").addEventListener("click", () => {
      state.layoutMode = state.layoutMode === "continuous" ? "year-grouped" : "continuous";
      syncDockLabels();
      renderFullWall();
    });

    $("toggle-panoramic").addEventListener("click", () => {
      state.panoramic = !state.panoramic;
      state.tx = 0; state.ty = 0;
      syncDockLabels();
      applyTransform();
      renderFullWall();
      toast(state.panoramic
        ? (lang() === "zh" ? "全景横向漫游：按住拖拽平移 / Ctrl+滚轮缩放" : "Panoramic mode: drag to pan / Ctrl+wheel to zoom")
        : (lang() === "zh" ? "已返回标准导轨视图" : "Returned to standard vertical rail view"));
    });

    $("toggle-clean-mode").addEventListener("click", () => { state.cleanMode = true; syncDockLabels(); });
    $("restore-clean-mode").addEventListener("click", () => { state.cleanMode = false; syncDockLabels(); });

    // Panoramic pointer drag & Ctrl+wheel zoom
    const vp = $("gallery-viewport");
    vp.addEventListener("pointerdown", (e) => {
      if (!state.panoramic || e.button !== 0 || e.target.closest("button, a, input, select")) return;
      isDragging = true; didDrag = false;
      dragStart = { x: e.clientX, y: e.clientY, tx: state.tx, ty: state.ty };
      vp.classList.add("is-dragging");
    });
    window.addEventListener("pointermove", (e) => {
      if (!isDragging) return;
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) didDrag = true;
      state.tx = Math.min(80, dragStart.tx + dx);
      state.ty = Math.min(80, dragStart.ty + dy);
      applyTransform();
    });
    window.addEventListener("pointerup", () => {
      if (!isDragging) return;
      isDragging = false;
      vp.classList.remove("is-dragging");
    });
    vp.addEventListener("wheel", (e) => {
      if (document.body.classList.contains("is-reader-open")) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setScale(state.scale + (e.deltaY < 0 ? 0.08 : -0.08));
      } else if (state.panoramic) {
        e.preventDefault();
        state.tx = Math.min(80, state.tx - e.deltaX - e.deltaY * 0.7);
        applyTransform();
      }
    }, { passive: false });

    // Drag & drop PDF curtain
    let depth = 0;
    const curtain = $("wall-drop-curtain");
    window.addEventListener("dragenter", (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
      e.preventDefault(); depth += 1; curtain.classList.add("is-visible");
    });
    window.addEventListener("dragover", (e) => {
      if (!e.dataTransfer || !Array.from(e.dataTransfer.types).includes("Files")) return;
      e.preventDefault();
    });
    window.addEventListener("dragleave", () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) curtain.classList.remove("is-visible");
    });
    window.addEventListener("drop", async (e) => {
      depth = 0; curtain.classList.remove("is-visible");
      const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
      if (!files.length) return;
      e.preventDefault();
      for (const f of files) {
        if (f.name.toLowerCase().endsWith(".pdf")) await ingestDroppedPdf(f);
      }
    });

    window.addEventListener("site:langchange", () => {
      populateFilters();
      syncDockLabels();
      renderFullWall();
    });

    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderFullWall, 120);
    });

    populateFilters();
    syncDockLabels();
    renderFullWall();
  });
})();

(() => {
  const BLUR_KEY = "x-nsfw-guide-blur-enabled";
  const CHECK_KEY = "x-nsfw-guide-checklist";

  // 1. Reading progress bar
  const progressBar = document.getElementById("progressBar");
  const updateProgress = () => {
    const doc = document.documentElement;
    const maxScroll = doc.scrollHeight - doc.clientHeight;
    const pct = maxScroll > 0 ? Math.min(100, (window.scrollY / maxScroll) * 100) : 0;
    if (progressBar) progressBar.style.inlineSize = `${pct.toFixed(1)}%`;
  };
  window.addEventListener("scroll", updateProgress, { passive: true });
  updateProgress();

  // 2. Active nav link highlighting
  const navLinks = Array.from(document.querySelectorAll(".nav-links a[href^='#']"));
  const sectionMap = navLinks
    .map((link) => {
      const id = link.getAttribute("href").slice(1);
      const el = document.getElementById(id);
      return el ? { link, el } : null;
    })
    .filter(Boolean);

  if ("IntersectionObserver" in window && sectionMap.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            navLinks.forEach((a) => a.classList.remove("active"));
            const match = sectionMap.find((s) => s.el === entry.target);
            if (match) match.link.classList.add("active");
          }
        }
      },
      { rootMargin: "-25% 0px -65% 0px", threshold: 0 }
    );
    sectionMap.forEach((s) => observer.observe(s.el));
  }

  // 3. Privacy Blur Mode toggle (persisted)
  const blurToggle = document.getElementById("blurToggle");
  const applyBlur = (enabled) => {
    document.body.classList.toggle("privacy-blur", enabled);
    if (blurToggle) {
      blurToggle.setAttribute("aria-pressed", String(enabled));
      blurToggle.textContent = enabled ? "🙈 防社死模糊：开" : "👁️ 防社死模糊：关";
    }
    if (!enabled) {
      document.querySelectorAll(".media-frame.is-revealed").forEach((f) => {
        f.classList.remove("is-revealed");
      });
    }
  };

  try {
    applyBlur(localStorage.getItem(BLUR_KEY) !== "0");
  } catch {
    applyBlur(true);
  }

  if (blurToggle) {
    blurToggle.addEventListener("click", () => {
      const next = !document.body.classList.contains("privacy-blur");
      applyBlur(next);
      try {
        localStorage.setItem(BLUR_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
    });
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".reveal-overlay");
    if (!btn) return;
    const frame = btn.closest(".media-frame");
    if (frame) frame.classList.add("is-revealed");
  });

  // 4. Filter & search across summary table and case cards
  const filterBtns = Array.from(document.querySelectorAll(".pill-btn[data-filter]"));
  const searchInput = document.getElementById("caseSearch");
  const caseCards = Array.from(document.querySelectorAll(".case-card[data-case-id]"));
  const tableRows = Array.from(document.querySelectorAll("tr[data-case-row]"));
  const groupHeaders = Array.from(document.querySelectorAll("[data-group-section]"));
  const emptyState = document.getElementById("emptyState");
  const resultCount = document.getElementById("resultCount");

  let activeFilter = "all";

  const matches = (el, query) => {
    const tier = el.dataset.tier || "";
    const hasVideo = el.dataset.hasVideo === "true";
    const text = (el.dataset.search || el.textContent || "").toLowerCase();

    let okFilter = true;
    if (activeFilter === "high") okFilter = tier === "high";
    else if (activeFilter === "light") okFilter = tier === "light";
    else if (activeFilter === "video") okFilter = hasVideo;

    const okQuery = !query || text.includes(query);
    return okFilter && okQuery;
  };

  const applyFilter = () => {
    const query = (searchInput?.value || "").trim().toLowerCase();
    let visibleCases = 0;

    caseCards.forEach((card) => {
      const show = matches(card, query);
      card.classList.toggle("is-hidden", !show);
      if (show) visibleCases += 1;
    });

    tableRows.forEach((row) => {
      row.classList.toggle("is-hidden", !matches(row, query));
    });

    groupHeaders.forEach((sec) => {
      const anyVisible = sec.querySelector(".case-card:not(.is-hidden)");
      sec.classList.toggle("is-hidden", !anyVisible);
    });

    if (emptyState) emptyState.classList.toggle("visible", visibleCases === 0);
    if (resultCount) resultCount.textContent = `当前显示 ${visibleCases} / ${caseCards.length} 个案例`;
  };

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter || "all";
      filterBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      applyFilter();
    });
  });

  if (searchInput) {
    searchInput.addEventListener("input", applyFilter);
  }

  // Click summary table row to jump to case card
  tableRows.forEach((row) => {
    row.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const targetId = row.dataset.target;
      const el = targetId ? document.getElementById(targetId) : null;
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  // 5. Native <dialog closedby="any"> Lightbox with keyboard nav & Safari fallback
  const dialog = document.getElementById("lightbox");
  const lbImg = document.getElementById("lightboxImg");
  const lbTitle = document.getElementById("lightboxTitle");
  const lbCaption = document.getElementById("lightboxCaption");
  const lbLink = document.getElementById("lightboxLink");
  const lbPrev = document.getElementById("lightboxPrev");
  const lbNext = document.getElementById("lightboxNext");
  const lbCounter = document.getElementById("lightboxCounter");

  const imgButtons = Array.from(document.querySelectorAll(".media-img-btn[data-src]"));
  let currentIndex = -1;

  const showLightboxAt = (idx) => {
    if (!dialog || !imgButtons.length) return;
    currentIndex = (idx + imgButtons.length) % imgButtons.length;
    const btn = imgButtons[currentIndex];
    lbImg.src = btn.dataset.src || "";
    lbImg.alt = btn.dataset.caption || "配图预览";
    lbTitle.textContent = btn.dataset.title || "配图预览";
    lbCaption.textContent = btn.dataset.caption || "";
    lbCounter.textContent = `${currentIndex + 1} / ${imgButtons.length}`;
    if (btn.dataset.postUrl) {
      lbLink.href = btn.dataset.postUrl;
      lbLink.classList.remove("is-hidden");
    } else {
      lbLink.classList.add("is-hidden");
    }
    if (!dialog.open) dialog.showModal();
  };

  imgButtons.forEach((btn, idx) => {
    btn.addEventListener("click", () => showLightboxAt(idx));
  });

  if (lbPrev) lbPrev.addEventListener("click", () => showLightboxAt(currentIndex - 1));
  if (lbNext) lbNext.addEventListener("click", () => showLightboxAt(currentIndex + 1));

  if (dialog) {
    dialog.addEventListener("close", () => {
      dialog.returnValue = "";
    });

    dialog.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") showLightboxAt(currentIndex - 1);
      else if (e.key === "ArrowRight") showLightboxAt(currentIndex + 1);
    });

    // Light-dismiss fallback for browsers without <dialog closedby="any"> (e.g. Safari)
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (ev) => {
        const rect = dialog.getBoundingClientRect();
        return (
          ev.clientX < rect.left ||
          ev.clientX > rect.right ||
          ev.clientY < rect.top ||
          ev.clientY > rect.bottom
        );
      };
      dialog.addEventListener("pointerdown", (ev) => {
        pressedOutside = isOutside(ev);
      });
      dialog.addEventListener("pointerup", (ev) => {
        if (pressedOutside && isOutside(ev)) dialog.close();
      });
    }
  }

  // 6. Pause other videos when one starts playing
  const allVideos = Array.from(document.querySelectorAll("video"));
  allVideos.forEach((video) => {
    video.addEventListener("play", () => {
      allVideos.forEach((other) => {
        if (other !== video && !other.paused) other.pause();
      });
    });
  });

  // 7. Interactive checklist persisted in localStorage
  const checkboxes = Array.from(document.querySelectorAll(".checklist input[type='checkbox']"));
  const loadChecks = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(CHECK_KEY) || "{}");
      checkboxes.forEach((cb) => {
        if (saved[cb.id]) cb.checked = true;
      });
    } catch {
      // ignore
    }
  };
  const saveChecks = () => {
    try {
      const state = {};
      checkboxes.forEach((cb) => {
        state[cb.id] = cb.checked;
      });
      localStorage.setItem(CHECK_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  };
  loadChecks();
  checkboxes.forEach((cb) => cb.addEventListener("change", saveChecks));

  applyFilter();
})();

(() => {
  const THEME_MAP = {
    tavern: {
      name: "Таверна",
      shot: "./assets/screenshots/table.png",
    },
    dungeon: {
      name: "Подземелье",
      shot: "./assets/screenshots/theme-dungeon.png",
    },
    emerald: {
      name: "Изумрудный лес",
      shot: "./assets/screenshots/theme-emerald.png",
    },
    arcane: {
      name: "Тайная башня",
      shot: "./assets/screenshots/theme-arcane.png",
    },
  };

  const GALLERY_SLIDES = [
    {
      title: "Главное меню",
      desc: "Атмосферная таверна с быстрым входом в новую партию, подключением по LAN, историей и справочником.",
      src: "./assets/screenshots/home.png",
    },
    {
      title: "Стол и таймер",
      desc: "Общая сила выделена главным акцентом, а таймер хода закреплён сверху под шапкой и не мешает кубику.",
      src: "./assets/screenshots/table.png",
    },
    {
      title: "Бой",
      desc: "Табло счёта игроков и монстров, иконки шлема и монстра, таймер боя сверху и ручной выбор исхода.",
      src: "./assets/screenshots/battle.png",
    },
    {
      title: "Карточка героя",
      desc: "Крупная общая сила, степперы уровня и бонуса, пол, расы, классы и эпические способности с 10-го уровня.",
      src: "./assets/screenshots/character.png",
    },
    {
      title: "Справочник",
      desc: "5 чётких разделов (Правила 1.0, 2.0, Эпик, Расы, Классы) на пергаменте и сквозной поиск.",
      src: "./assets/screenshots/rules.png",
    },
    {
      title: "Темы оформления",
      desc: "Подземелье, Изумрудный лес и Тайная башня — с собственными текстурами, рамками и высоким контрастом.",
      src: "./assets/screenshots/theme-dungeon.png",
    },
  ];

  // 1. Живое переключение 4 тем
  const heroScreen = document.getElementById("hero-phone-screen");
  const heroThemeName = document.getElementById("hero-theme-name");
  const themeButtons = document.querySelectorAll("[data-theme-pick]");

  function setLandingTheme(themeId) {
    const meta = THEME_MAP[themeId] || THEME_MAP.tavern;
    document.documentElement.dataset.theme = themeId;
    themeButtons.forEach((btn) => {
      const active = btn.getAttribute("data-theme-pick") === themeId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    if (heroScreen) heroScreen.src = meta.shot;
    if (heroThemeName) heroThemeName.textContent = meta.name;
  }

  themeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-theme-pick");
      if (id) setLandingTheme(id);
    });
  });

  // 2. Галерея скриншотов + свайп
  let currentSlide = 0;
  const galleryImg = document.getElementById("gallery-img");
  const galleryTitle = document.getElementById("gallery-title");
  const galleryDesc = document.getElementById("gallery-desc");
  const galleryTabs = document.querySelectorAll(".gallery-tab");
  const prevBtn = document.getElementById("gallery-prev");
  const nextBtn = document.getElementById("gallery-next");
  const swipeBox = document.getElementById("gallery-swipe");

  function showSlide(index) {
    currentSlide = (index + GALLERY_SLIDES.length) % GALLERY_SLIDES.length;
    const slide = GALLERY_SLIDES[currentSlide];
    if (galleryImg) {
      galleryImg.style.opacity = "0.35";
      galleryImg.src = slide.src;
      galleryImg.alt = slide.title;
      requestAnimationFrame(() => {
        galleryImg.style.opacity = "1";
      });
    }
    if (galleryTitle) galleryTitle.textContent = slide.title;
    if (galleryDesc) galleryDesc.textContent = slide.desc;
    galleryTabs.forEach((tab, i) => {
      const active = i === currentSlide;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
  }

  galleryTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const idx = Number(tab.getAttribute("data-slide"));
      if (!Number.isNaN(idx)) showSlide(idx);
    });
  });

  if (prevBtn) prevBtn.addEventListener("click", () => showSlide(currentSlide - 1));
  if (nextBtn) nextBtn.addEventListener("click", () => showSlide(currentSlide + 1));

  if (swipeBox) {
    let startX = 0;
    swipeBox.addEventListener(
      "touchstart",
      (e) => {
        startX = e.changedTouches[0]?.clientX ?? 0;
      },
      { passive: true },
    );
    swipeBox.addEventListener(
      "touchend",
      (e) => {
        const endX = e.changedTouches[0]?.clientX ?? 0;
        const dx = endX - startX;
        if (Math.abs(dx) > 40) {
          showSlide(dx < 0 ? currentSlide + 1 : currentSlide - 1);
        }
      },
      { passive: true },
    );
  }

  // 3. Scroll-reveal через IntersectionObserver
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  // 4. Подгрузка метаданных последнего релиза с GitHub Releases API
  const releaseMetaEl = document.getElementById("release-meta");
  if (releaseMetaEl && typeof fetch === "function") {
    fetch("https://api.github.com/repos/Vovan251297/munchkin-companion/releases/latest", {
      headers: { Accept: "application/vnd.github+json" },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data || !data.tag_name) return;
        const apkAsset = Array.isArray(data.assets)
          ? data.assets.find((a) => typeof a.name === "string" && a.name.endsWith(".apk"))
          : null;
        const sizeMb =
          apkAsset && typeof apkAsset.size === "number"
            ? `${(apkAsset.size / (1024 * 1024)).toFixed(1)} МБ`
            : "APK";
        releaseMetaEl.textContent = `${data.tag_name} · ${sizeMb} · Android 8+ · Офлайн LAN`;
      })
      .catch(() => {
        // Оставляем аккуратный фолбэк.
      });
  }
})();

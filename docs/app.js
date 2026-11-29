(() => {
  // 1. Scroll-reveal через IntersectionObserver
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
      { threshold: 0.1 },
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  // 2. Подгрузка метаданных последнего релиза с GitHub Releases API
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

let galleryImages = [];
let visibleGalleryImages = [];
let galleryLoadErrorKey = null;
let currentGalleryIndex = 0;

function escapeGalleryHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

function renderGalleryItem(item, lang, index, isDuplicate = false) {
  const title = ((lang === "ar" ? item.title_ar : item.title_en) || "").trim();
  const hiddenAttribute = isDuplicate ? ' aria-hidden="true"' : "";
  return `<article class="gallery-item" data-gallery-index="${index}"${hiddenAttribute}><img src="${escapeGalleryHtml(item.image_url)}" alt="${escapeGalleryHtml(title || "Umrah gallery image")}" loading="lazy" decoding="async" tabindex="-1">${title ? `<h3>${escapeGalleryHtml(title)}</h3>` : ""}</article>`;
}

async function loadGallery() {
  const grid = document.getElementById("galleryGrid");
  if (!grid) return;

  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};
  if (!window.supabaseClient) {
    galleryLoadErrorKey = "supabaseUnavailable";
    grid.textContent = dict.supabaseUnavailable || "Unable to connect to gallery data.";
    grid.classList.add("status-msg");
    return;
  }

  try {
    const { data, error } = await window.supabaseClient
      .from("gallery_images")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;

    galleryLoadErrorKey = null;
    galleryImages = data || [];
    renderGallery("all");
  } catch (error) {
    console.error("Gallery load failed:", error);
    galleryLoadErrorKey = "loadError";
    grid.textContent = dict.loadError || "Could not load gallery images.";
    grid.classList.add("status-msg");
  }
}

function renderGallery(category) {
  const grid = document.getElementById("galleryGrid");
  if (!grid) return;
  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};
  if (galleryLoadErrorKey) {
    grid.textContent = dict[galleryLoadErrorKey] || "Could not load gallery images.";
    grid.classList.add("status-msg");
    return;
  }
  const items = category === "all" ? galleryImages : galleryImages.filter((item) => item.category === category);
  visibleGalleryImages = items;

  if (!items.length) {
    grid.textContent = window.translations?.[lang]?.noGalleryItems || "No gallery images are available yet.";
    grid.classList.add("status-msg");
    return;
  }

  grid.classList.remove("status-msg");
  const originalItems = items.map((item, index) => renderGalleryItem(item, lang, index)).join("");
  const isScrollable = items.length >= 2;
  const duplicateItems = isScrollable
    ? items.map((item, index) => renderGalleryItem(item, lang, index, true)).join("")
    : "";
  const trackClass = isScrollable ? "gallery-marquee-track" : "gallery-marquee-track is-single";
  grid.innerHTML = `<div class="${trackClass}">${originalItems}${duplicateItems}</div>`;
  if (isScrollable) {
    const track = grid.querySelector(".gallery-marquee-track");
    const secondsPerImage = 6;
    track.style.animationDuration = `${Math.max(60, items.length * secondsPerImage)}s`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadGallery();

  const grid = document.getElementById("galleryGrid");
  const lightbox = document.getElementById("galleryLightbox");
  const lightboxImage = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const lightboxCounter = document.getElementById("lightboxCounter");
  const closeButton = lightbox.querySelector(".lightbox-close");
  const previousButton = lightbox.querySelector(".lightbox-prev");
  const nextButton = lightbox.querySelector(".lightbox-next");
  const lightboxContent = lightbox.querySelector(".lightbox-content");
  let previousOverflow = "";
  let opener = null;
  let touchStartX = null;

  const updateLightbox = () => {
    const item = visibleGalleryImages[currentGalleryIndex];
    if (!item) return;
    const lang = document.documentElement.lang;
    const title = ((lang === "ar" ? item.title_ar : item.title_en) || "").trim();
    lightboxImage.src = item.image_url;
    lightboxImage.alt = title || "Umrah gallery image";
    lightboxCaption.textContent = title;
    lightboxCounter.textContent = `${currentGalleryIndex + 1} / ${visibleGalleryImages.length}`;
  };

  const openLightbox = (index, image) => {
    if (!visibleGalleryImages[index]) return;
    currentGalleryIndex = index;
    opener = image;
    previousOverflow = document.body.style.overflow;
    updateLightbox();
    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    if (!history.state?.lightboxOpen) {
      history.pushState({ lightboxOpen: true }, "", "#lightbox");
    }
    closeButton.focus();
  };

  grid?.addEventListener("click", (event) => {
    const image = event.target.closest("img");
    if (!image || !grid.contains(image)) return;
    const item = image.closest(".gallery-item");
    const index = Number(item?.dataset.galleryIndex);
    if (!Number.isInteger(index)) return;
    openLightbox(index, image);
  });

  const closeLightbox = (fromPopState = false) => {
    if (!lightbox.classList.contains("is-open")) return;
    if (opener?.isConnected) {
      opener.focus();
    } else {
      closeButton.blur();
    }
    opener = null;
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = previousOverflow;
    if (!fromPopState && history.state?.lightboxOpen) {
      history.back();
    }
  };

  const navigateLightbox = (offset) => {
    if (!visibleGalleryImages.length) return;
    currentGalleryIndex = (currentGalleryIndex + offset + visibleGalleryImages.length) % visibleGalleryImages.length;
    updateLightbox();
  };

  closeButton.addEventListener("click", () => closeLightbox());
  previousButton.addEventListener("click", () => navigateLightbox(-1));
  nextButton.addEventListener("click", () => navigateLightbox(1));
  lightbox?.addEventListener("click", (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  document.addEventListener("keydown", (event) => {
    if (!lightbox.classList.contains("is-open")) return;
    if (event.key === "Escape") {
      closeLightbox();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      navigateLightbox(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigateLightbox(-1);
    }
  });
  window.addEventListener("popstate", () => {
    if (lightbox.classList.contains("is-open")) {
      closeLightbox(true);
    }
  });

  lightboxContent.addEventListener("touchstart", (event) => {
    touchStartX = event.changedTouches[0]?.clientX ?? null;
  }, { passive: true });
  lightboxContent.addEventListener("touchend", (event) => {
    if (touchStartX === null) return;
    const deltaX = event.changedTouches[0].clientX - touchStartX;
    touchStartX = null;
    if (Math.abs(deltaX) > 50) navigateLightbox(deltaX < 0 ? 1 : -1);
  }, { passive: true });

  document.querySelectorAll(".filter-tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.remove("active"));
      button.classList.add("active");
      renderGallery(button.dataset.filter);
    });
  });
});
document.addEventListener("languageChanged", () => {
  renderGallery(document.querySelector(".filter-tab.active")?.dataset.filter || "all");
  const lightbox = document.getElementById("galleryLightbox");
  if (lightbox?.classList.contains("is-open")) {
    const lang = document.documentElement.lang;
    const item = visibleGalleryImages[currentGalleryIndex];
    const title = ((lang === "ar" ? item?.title_ar : item?.title_en) || "").trim();
    document.getElementById("lightboxImg").alt = title || "Umrah gallery image";
    document.getElementById("lightboxCaption").textContent = title;
  }
});

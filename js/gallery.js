let galleryImages = [];
let visibleGalleryImages = [];
let galleryLoadErrorKey = null;
let activeGalleryCategory = "all";
let lightboxIndex = 0;
let lightboxTrigger = null;
let bodyOverflowBeforeLightbox = "";
let touchStartX = null;

function escapeGalleryHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

function renderGalleryItem(item, lang, index, isDuplicate = false) {
  const title = ((lang === "ar" ? item.title_ar : item.title_en) || item.title_en || "").trim();
  const hiddenAttribute = isDuplicate ? ' aria-hidden="true"' : "";
  return `<article class="gallery-item" tabindex="-1" data-gallery-index="${index}"${hiddenAttribute}><img src="${escapeGalleryHtml(item.image_url)}" alt="${escapeGalleryHtml(title || "Umrah gallery image")}" loading="lazy">${title ? `<h3>${escapeGalleryHtml(title)}</h3>` : ""}</article>`;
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
  activeGalleryCategory = category;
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
    if (document.getElementById("galleryLightbox")?.classList.contains("is-open")) {
      closeGalleryLightbox();
    }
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
  if (document.getElementById("galleryLightbox")?.classList.contains("is-open")) {
    updateGalleryLightbox();
  }
}

function updateGalleryLightbox() {
  const image = document.getElementById("lightboxImg");
  const caption = document.getElementById("lightboxCaption");
  const counter = document.getElementById("lightboxCounter");
  const item = visibleGalleryImages[lightboxIndex];
  if (!image || !caption || !counter || !item) return;

  const lang = document.documentElement.lang;
  const title = ((lang === "ar" ? item.title_ar : item.title_en) || item.title_en || "").trim();
  image.src = item.image_url || "";
  image.alt = title || "Umrah gallery image";
  caption.textContent = title;
  counter.textContent = `${lightboxIndex + 1} / ${visibleGalleryImages.length}`;
}

function openGalleryLightbox(index, trigger) {
  const lightbox = document.getElementById("galleryLightbox");
  if (!lightbox || !visibleGalleryImages.length || !Number.isInteger(index)) return;

  lightboxIndex = index;
  lightboxTrigger = trigger;
  bodyOverflowBeforeLightbox = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  lightbox.classList.add("is-open");
  lightbox.setAttribute("aria-hidden", "false");
  updateGalleryLightbox();
  lightbox.querySelector(".lightbox-close")?.focus();
}

function closeGalleryLightbox() {
  const lightbox = document.getElementById("galleryLightbox");
  if (!lightbox || !lightbox.classList.contains("is-open")) return;

  if (lightbox.contains(document.activeElement)) {
    document.activeElement.blur();
  }
  if (lightboxTrigger?.isConnected) {
    lightboxTrigger.focus();
  }
  lightbox.classList.remove("is-open");
  lightbox.setAttribute("aria-hidden", "true");
  document.body.style.overflow = bodyOverflowBeforeLightbox;
  bodyOverflowBeforeLightbox = "";
  document.getElementById("lightboxImg").src = "";
  lightboxTrigger = null;
}

function navigateGalleryLightbox(direction) {
  if (!visibleGalleryImages.length) return;
  lightboxIndex = (lightboxIndex + direction + visibleGalleryImages.length) % visibleGalleryImages.length;
  updateGalleryLightbox();
}

document.addEventListener("DOMContentLoaded", () => {
  loadGallery();

  const grid = document.getElementById("galleryGrid");
  const lightbox = document.getElementById("galleryLightbox");
  const content = lightbox?.querySelector(".lightbox-content");

  grid?.addEventListener("click", (event) => {
    const image = event.target.closest(".gallery-item[data-gallery-index] img");
    const item = image?.closest(".gallery-item");
    if (!image || !item || !grid.contains(image)) return;
    const index = Number.parseInt(item.dataset.galleryIndex, 10);
    const trigger = grid.querySelector(`.gallery-item[data-gallery-index="${index}"]:not([aria-hidden="true"])`);
    openGalleryLightbox(index, trigger || item);
  });

  lightbox?.querySelector(".lightbox-close")?.addEventListener("click", closeGalleryLightbox);
  lightbox?.querySelector(".lightbox-prev")?.addEventListener("click", () => navigateGalleryLightbox(-1));
  lightbox?.querySelector(".lightbox-next")?.addEventListener("click", () => navigateGalleryLightbox(1));
  lightbox?.addEventListener("click", (event) => {
    if (event.target === lightbox) closeGalleryLightbox();
  });
  document.addEventListener("keydown", (event) => {
    if (!lightbox?.classList.contains("is-open")) return;
    if (event.key === "Escape") closeGalleryLightbox();
    if (event.key === "ArrowRight") navigateGalleryLightbox(1);
    if (event.key === "ArrowLeft") navigateGalleryLightbox(-1);
  });
  content?.addEventListener("touchstart", (event) => {
    touchStartX = event.changedTouches[0].clientX;
  }, { passive: true });
  content?.addEventListener("touchend", (event) => {
    if (touchStartX === null) return;
    const touchDelta = event.changedTouches[0].clientX - touchStartX;
    if (Math.abs(touchDelta) > 50) navigateGalleryLightbox(touchDelta < 0 ? 1 : -1);
    touchStartX = null;
  }, { passive: true });

  document.querySelectorAll(".filter-tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.remove("active"));
      button.classList.add("active");
      renderGallery(button.dataset.filter);
    });
  });
});
document.addEventListener("languageChanged", () => renderGallery(activeGalleryCategory));

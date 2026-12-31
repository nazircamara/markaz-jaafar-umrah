let galleryImages = [];
let galleryLoadErrorKey = null;

function escapeGalleryHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

function renderGalleryItem(item, lang, isDuplicate = false) {
  const title = ((lang === "ar" ? item.title_ar : item.title_en) || "").trim();
  const hiddenAttribute = isDuplicate ? ' aria-hidden="true"' : "";
  return `<article class="gallery-item"${hiddenAttribute}><img src="${escapeGalleryHtml(item.image_url)}" alt="${escapeGalleryHtml(title || "Umrah gallery image")}" loading="lazy">${title ? `<h3>${escapeGalleryHtml(title)}</h3>` : ""}</article>`;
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

  if (!items.length) {
    grid.textContent = window.translations?.[lang]?.noGalleryItems || "No gallery images are available yet.";
    grid.classList.add("status-msg");
    return;
  }

  grid.classList.remove("status-msg");
  const originalItems = items.map((item) => renderGalleryItem(item, lang)).join("");
  const isScrollable = items.length >= 2;
  const duplicateItems = isScrollable
    ? items.map((item) => renderGalleryItem(item, lang, true)).join("")
    : "";
  const trackClass = isScrollable ? "gallery-marquee-track" : "gallery-marquee-track is-single";
  grid.innerHTML = `<div class="${trackClass}">${originalItems}${duplicateItems}</div>`;
}

document.addEventListener("DOMContentLoaded", () => {
  loadGallery();

  const grid = document.getElementById("galleryGrid");
  const lightbox = document.getElementById("lightboxModal");
  const lightboxImage = document.getElementById("lightboxImg");
  const lightboxCaption = document.getElementById("lightboxCaption");
  const closeButton = document.getElementById("lightboxClose");

  const openLightbox = (image) => {
    lightboxImage.src = image.src;
    lightboxCaption.textContent = image.alt === "Umrah gallery image" ? "" : image.alt;
    lightbox.classList.add("active");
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

    openLightbox(image);
  });

  const closeLightbox = (fromPopState = false) => {
    closeButton?.blur();
    lightbox.classList.remove("active");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (!fromPopState && history.state?.lightboxOpen) {
      history.back();
    }
  };

  closeButton?.addEventListener("click", closeLightbox);
  lightbox?.addEventListener("click", (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && lightbox.classList.contains("active")) {
      closeLightbox();
    }
  });
  window.addEventListener("popstate", () => {
    if (lightbox.classList.contains("active")) {
      closeLightbox(true);
    }
  });

  document.querySelectorAll(".filter-tab").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.remove("active"));
      button.classList.add("active");
      renderGallery(button.dataset.filter);
    });
  });
});
document.addEventListener("languageChanged", () => renderGallery(document.querySelector(".filter-tab.active")?.dataset.filter || "all"));

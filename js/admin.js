function escapeAdminHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

let adminBookings = [];

async function checkAdminSession() {
  try {
    const { data, error } = await window.supabaseClient.auth.getSession();
    if (error) throw error;
    showDashboard(Boolean(data.session));
  } catch (error) {
    showDashboard(false);
    showAdminFormError(
      document.getElementById("loginMessage"),
      error,
      "Admin session check failed:",
      document.documentElement.lang === "ar" ? "تعذر التحقق من الجلسة:" : "Could not check the admin session:"
    );
  }
}

function showDashboard(isSignedIn) {
  document.getElementById("loginScreen").hidden = isSignedIn;
  document.getElementById("adminDashboard").hidden = !isSignedIn;
  const dashboardMessage = document.getElementById("dashboardMessage");
  if (dashboardMessage) {
    dashboardMessage.hidden = true;
    dashboardMessage.textContent = "";
  }
  if (isSignedIn) {
    loadAdminPackages();
    loadBookings();
    loadAdminGallery();
  }
}

function getErrorDetail(error) {
  return error && typeof error.message === "string" ? error.message : String(error);
}

function showAdminFormError(element, error, context, message) {
  console.error(context, error);
  if (!element) return;
  element.hidden = false;
  element.textContent = `${message} ${getErrorDetail(error)}`;
  element.className = "form-message error";
}

function showAdminLoadError(container, error, context) {
  console.error(context, error);
  if (!container) return;
  const status = document.createElement("p");
  status.className = "status-msg";
  status.textContent = window.translations?.[document.documentElement.lang]?.loadError || "Could not load data. Please try again.";
  if (container.matches("#bookingsTable tbody, #confirmedTable tbody")) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 7;
    cell.append(status);
    row.append(cell);
    container.replaceChildren(row);
    return;
  }
  container.replaceChildren(status);
}

async function uploadPublicImage(file, folder, index) {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const indexPrefix = index === undefined ? "" : `${index}-`;
  const path = `${folder}/${Date.now()}-${indexPrefix}${safeName}`;
  const { error } = await window.supabaseClient.storage.from("umrah-media").upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) throw error;
  const { data } = window.supabaseClient.storage.from("umrah-media").getPublicUrl(path);
  return { path, url: data.publicUrl };
}

async function compressGalleryImage(file) {
  const image = new Image();
  const sourceUrl = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error("Could not decode the selected image."));
      image.src = sourceUrl;
    });

    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error("The selected image has invalid dimensions.");
    }

    const scale = Math.min(1, 1200 / image.naturalWidth, 1200 / image.naturalHeight);
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare the image for compression.");
    context.drawImage(image, 0, 0, width, height);

    const toBlob = (type) => new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not compress the selected image."));
      }, type, 0.78);
    });

    let blob = await toBlob("image/webp");
    let extension = "webp";
    let contentType = "image/webp";
    if (blob.type !== "image/webp") {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      blob = await toBlob("image/jpeg");
      if (blob.type !== "image/jpeg") {
        throw new Error("WebP and JPEG compression are unavailable in this browser.");
      }
      extension = "jpg";
      contentType = "image/jpeg";
    }

    const safeBaseName = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]/g, "_") || "image";
    return new File([blob], `${safeBaseName}.${extension}`, { type: contentType });
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

async function loadAdminPackages() {
  const container = document.getElementById("adminPackages");
  if (!container) return;
  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};
  try {
    const { data, error } = await window.supabaseClient.from("packages").select("*").eq("is_active", true).limit(3);
    if (error) throw error;
    container.innerHTML = (data || []).map((pkg) => {
      const title = lang === "ar" ? pkg.title_ar : pkg.title_en;
      const price = `$${Number(pkg.price || 0).toLocaleString("en-US")}`;
      const deposit = Number(pkg.deposit) || 0;
      const depositText = deposit > 0
        ? ` · ${dict.depositToConfirm || "Deposit to confirm"}: $${deposit.toLocaleString("en-US")}`
        : "";
      const dateRange = pkg.end_date ? `${pkg.dates_en} → ${pkg.end_date}` : pkg.dates_en;
      return `<article class="admin-package"><img src="${escapeAdminHtml(pkg.image_url)}" alt="${escapeAdminHtml(title)}"><div><h3>${escapeAdminHtml(title)}</h3><p>${escapeAdminHtml(dateRange)}</p><p>${price}${depositText}</p></div><button class="btn btn-danger delete-package" type="button" data-id="${escapeAdminHtml(pkg.id)}">${dict.btnDelete || "Delete"}</button></article>`;
    }).join("") || `<p class="status-msg">${dict.noPackages || "No active packages."}</p>`;
    container.querySelectorAll(".delete-package").forEach((button) => button.addEventListener("click", () => deletePackage(button.dataset.id)));
  } catch (error) {
    showAdminLoadError(container, error, "Admin package load failed:");
  }
}

async function deletePackage(id) {
  try {
    const { error } = await window.supabaseClient.from("packages").delete().eq("id", id);
    if (error) throw error;
    await loadAdminPackages();
  } catch (error) {
    showAdminLoadError(document.getElementById("adminPackages"), error, "Package deletion failed:");
  }
}

async function addPackage(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = document.getElementById("packageMessage");
  const formData = new FormData(form);
  const values = Object.fromEntries(formData.entries());
  const title_en = String(formData.get("title_en") || "").trim();
  const title_ar = formData.get("title_ar")?.trim() || title_en;
  const startDate = String(formData.get("dates_en") || "");
  const endDate = String(formData.get("end_date") || "");
  const lang = document.documentElement.lang;
  if (!startDate || !endDate || endDate < startDate) {
    message.textContent = window.translations?.[lang]?.invalidDateRange
      || (lang === "ar" ? "يجب أن يكون تاريخ النهاية في نفس يوم البداية أو بعده." : "End date must be on or after the start date.");
    message.className = "form-message error";
    return;
  }

  try {
    const { count, error: countError } = await window.supabaseClient.from("packages").select("id", { count: "exact", head: true }).eq("is_active", true);
    if (countError) throw countError;
    if ((count || 0) >= 3) {
      message.textContent = document.documentElement.lang === "ar" ? "تم الوصول إلى حد ثلاث باقات نشطة." : "The three active package slots are full.";
      message.className = "form-message error";
      return;
    }

    const image = await uploadPublicImage(form.image.files[0], "packages");
    const deposit = Number(values.deposit) || 0;
    const payload = {
      title_en, title_ar, category: "Umrah",
      dates_en: values.dates_en, dates_ar: values.dates_en, end_date: values.end_date,
      price: Number(values.price), deposit, image_url: image.url, is_active: true
    };
    const { error } = await window.supabaseClient.from("packages").insert(payload);
    if (error) throw error;
    form.reset();
    message.textContent = document.documentElement.lang === "ar" ? "تمت إضافة الباقة." : "Package added.";
    message.className = "form-message success";
    await loadAdminPackages();
  } catch (error) {
    showAdminFormError(
      message,
      error,
      "Package creation failed:",
      document.documentElement.lang === "ar" ? "تعذر إضافة الباقة:" : "Could not add package:"
    );
  }
}

function renderBookingTable(tableSelector, confirmed) {
  const body = document.querySelector(`${tableSelector} tbody`);
  if (!body) return;
  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};
  const bookings = adminBookings.filter((booking) => (booking.status === "confirmed") === confirmed);
  const emptyMessage = confirmed ? dict.noConfirmedBookings : dict.noBookings;
  const fallbackMessage = confirmed
    ? (lang === "ar" ? "لا توجد حجوزات مؤكدة بعد." : "No confirmed bookings yet.")
    : (lang === "ar" ? "لا توجد حجوزات بعد." : "No bookings yet.");
  const appliedLabel = dict.statusApplied || (lang === "ar" ? "تم التقديم" : "Applied");
  const confirmedLabel = dict.statusConfirmed || (lang === "ar" ? "مؤكد" : "Confirmed");
  body.innerHTML = bookings.map((booking) => {
    const phone = String(booking.phone || "").replace(/[^0-9]/g, "");
    const date = booking.created_at ? new Date(booking.created_at).toLocaleDateString(lang) : "";
    const status = booking.status === "confirmed" ? "confirmed" : "applied";
    return `<tr><td>${escapeAdminHtml(booking.full_name)}</td><td>${escapeAdminHtml(booking.phone)}</td><td>${escapeAdminHtml(booking.email)}</td><td>${escapeAdminHtml(booking.package_name)}</td><td>${date}</td><td><select class="status-select" data-id="${escapeAdminHtml(booking.id)}"><option value="applied" ${status === "applied" ? "selected" : ""}>${escapeAdminHtml(appliedLabel)}</option><option value="confirmed" ${status === "confirmed" ? "selected" : ""}>${escapeAdminHtml(confirmedLabel)}</option></select></td><td><div class="booking-actions"><a class="btn btn-whatsapp" href="https://wa.me/${phone}" target="_blank" rel="noopener">${dict.whatsappCustomer || "WhatsApp"}</a><button type="button" class="btn-delete-booking" data-id="${escapeAdminHtml(booking.id)}" data-i18n="btnDelete">${dict.btnDelete || "Delete"}</button></div></td></tr>`;
  }).join("") || `<tr><td colspan="7" class="status-msg">${emptyMessage || fallbackMessage}</td></tr>`;

  body.querySelectorAll(".status-select").forEach((select) => select.addEventListener("change", async () => {
    try {
      const { error: updateError } = await window.supabaseClient.from("bookings").update({ status: select.value }).eq("id", select.dataset.id);
      if (updateError) throw updateError;
      const booking = adminBookings.find((item) => String(item.id) === select.dataset.id);
      if (booking) booking.status = select.value;
      renderBookingTables();
    } catch (error) {
      showAdminLoadError(body, error, "Booking status update failed:");
    }
  }));
  body.querySelectorAll(".btn-delete-booking").forEach((button) => button.addEventListener("click", () => deleteBooking(button.dataset.id)));
}

function renderBookingTables() {
  renderBookingTable("#bookingsTable", false);
  renderBookingTable("#confirmedTable", true);
}

async function loadBookings() {
  try {
    const { data, error } = await window.supabaseClient.from("bookings").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    adminBookings = data || [];
    renderBookingTables();
  } catch (error) {
    showAdminLoadError(document.querySelector("#bookingsTable tbody"), error, "Bookings load failed:");
    showAdminLoadError(document.querySelector("#confirmedTable tbody"), error, "Bookings load failed:");
  }
}

async function deleteBooking(bookingId) {
  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};
  const confirmation = dict.confirmDeleteBooking || (lang === "ar"
    ? "هل أنت متأكد من حذف هذا الحجز؟"
    : "Are you sure you want to delete this booking?");
  if (!window.confirm(confirmation)) return;

  try {
    const { error } = await window.supabaseClient.from("bookings").delete().eq("id", bookingId);
    if (error) throw error;
    await loadBookings();
  } catch (error) {
    console.error("Booking deletion failed:", error);
    window.alert(getErrorDetail(error));
  }
}

async function uploadGallery(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = document.getElementById("galleryMessage");
  const fileInput = form.querySelector('input[name="image"]');
  const files = Array.from(fileInput.files);
  const submitButton = form.querySelector('button[type="submit"]');
  const lang = document.documentElement.lang;
  if (files.length === 0) {
    message.textContent = lang === "ar" ? "يرجى اختيار صورة واحدة على الأقل." : "Please select at least one image.";
    message.className = "form-message error";
    return;
  }

  const values = Object.fromEntries(new FormData(form).entries());
  const titleEn = (values.title_en || "").trim();
  const titleAr = (values.title_ar || "").trim() || titleEn;
  const category = values.category || "trips";
  const failures = [];
  let uploadedCount = 0;
  if (submitButton) submitButton.disabled = true;

  try {
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      message.textContent = lang === "ar"
        ? `جارٍ رفع ${index + 1} من ${files.length}...`
        : `Uploading ${index + 1} / ${files.length}...`;
      message.className = "form-message";

      try {
        const compressedFile = await compressGalleryImage(file);
        const image = await uploadPublicImage(compressedFile, "gallery", index);
        const { error } = await window.supabaseClient.from("gallery_images").insert({
          title_en: titleEn,
          title_ar: titleAr,
          category,
          image_url: image.url
        });
        if (error) throw error;
        uploadedCount += 1;
      } catch (error) {
        console.error(`Gallery upload failed for "${file.name}":`, error);
        failures.push({ file: file.name, detail: getErrorDetail(error) });
      }
    }

    form.reset();
    form.elements.category.value = "trips";
    await loadAdminGallery();

    const successMessage = lang === "ar"
      ? `تمت إضافة ${uploadedCount} صورة بنجاح.`
      : `${uploadedCount} image${uploadedCount === 1 ? "" : "s"} added successfully.`;
    const failureMessage = failures.length > 0
      ? (lang === "ar"
        ? ` فشل رفع ${failures.length} صورة: ${failures.map((failure) => `${failure.file}: ${failure.detail}`).join("; ")}`
        : ` Failed to upload ${failures.length} image(s): ${failures.map((failure) => `${failure.file}: ${failure.detail}`).join("; ")}`)
      : "";
    message.textContent = successMessage + failureMessage;
    message.className = failures.length > 0 ? "form-message error" : "form-message success";
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}

async function loadAdminGallery() {
  const container = document.getElementById("adminGallery");
  if (!container) return;
  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};
  try {
    const { data, error } = await window.supabaseClient.from("gallery_images").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    container.innerHTML = (data || []).map((item) => `<article class="gallery-item"><img src="${escapeAdminHtml(item.image_url)}" alt="${escapeAdminHtml((lang === "ar" ? item.title_ar : item.title_en) || "Gallery image")}" loading="lazy" decoding="async"><button class="btn btn-danger delete-gallery" type="button" data-id="${escapeAdminHtml(item.id)}" data-url="${escapeAdminHtml(item.image_url)}">${dict.btnDelete || "Delete"}</button></article>`).join("") || `<p class="status-msg">${dict.noAdminGallery || "No gallery images yet."}</p>`;
    container.querySelectorAll(".delete-gallery").forEach((button) => button.addEventListener("click", () => deleteGalleryImage(button.dataset.id, button.dataset.url)));
  } catch (error) {
    showAdminLoadError(container, error, "Admin gallery load failed:");
  }
}

async function deleteGalleryImage(id, url) {
  const marker = "/umrah-media/";
  const container = document.getElementById("adminGallery");
  try {
    const markerIndex = url.indexOf(marker);
    if (markerIndex >= 0) {
      const path = url.slice(markerIndex + marker.length);
      const { error: storageError } = await window.supabaseClient.storage.from("umrah-media").remove([decodeURIComponent(path)]);
      if (storageError) throw storageError;
    }
    const { error } = await window.supabaseClient.from("gallery_images").delete().eq("id", id);
    if (error) throw error;
    await loadAdminGallery();
  } catch (error) {
    showAdminLoadError(container, error, "Gallery image deletion failed:");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  checkAdminSession();
  document.getElementById("loginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = document.getElementById("loginMessage");
    const emailInput = document.getElementById("loginEmail");
    const passwordInput = document.getElementById("loginPassword");
    const email = emailInput.value.trim().toLowerCase();
    try {
      const { error } = await window.supabaseClient.auth.signInWithPassword({ email, password: passwordInput.value });
      if (error) throw error;
      showDashboard(true);
    } catch (error) {
      showAdminFormError(
        message,
        error,
        "Admin sign-in failed:",
        document.documentElement.lang === "ar" ? "تعذر تسجيل الدخول:" : "Could not sign in:"
      );
    }
  });
  document.getElementById("forgotPasswordBtn")?.addEventListener("click", async () => {
    const emailInput = document.getElementById("loginEmail");
    const message = document.getElementById("loginMessage");
    const email = emailInput.value.trim();
    const lang = document.documentElement.lang;

    if (!email) {
      message.textContent = window.translations?.[lang]?.enterEmailForReset || "Enter your email address first.";
      message.className = "form-message error";
      emailInput.focus();
      return;
    }

    try {
      const { error } = await window.supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + "/admin.html"
      });
      if (error) throw error;
      message.textContent = window.translations?.[lang]?.passwordResetSent || "Check your email inbox for a password reset link.";
      message.className = "form-message success";
    } catch (error) {
      console.error("Password reset request failed:", error);
      const detail = error instanceof Error ? error.message : String(error);
      message.textContent = lang === "ar"
        ? `تعذر إرسال رابط إعادة تعيين كلمة المرور: ${detail}`
        : `Could not send password reset link: ${detail}`;
      message.className = "form-message error";
    }
  });
  document.getElementById("logoutBtn")?.addEventListener("click", async () => {
    try {
      const { error } = await window.supabaseClient.auth.signOut();
      if (error) throw error;
      showDashboard(false);
    } catch (error) {
      showAdminFormError(
        document.getElementById("dashboardMessage"),
        error,
        "Admin sign-out failed:",
        document.documentElement.lang === "ar" ? "تعذر تسجيل الخروج:" : "Could not sign out:"
      );
    }
  });
  document.querySelectorAll(".admin-tab").forEach((tab) => tab.addEventListener("click", () => {
    document.querySelectorAll(".admin-tab").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll(".admin-tab-panel").forEach((panel) => panel.hidden = true);
    tab.classList.add("active");
    document.getElementById(`${tab.dataset.tab}Tab`).hidden = false;
  }));
  document.getElementById("packageForm")?.addEventListener("submit", addPackage);
  document.getElementById("galleryUploadForm")?.addEventListener("submit", uploadGallery);
  document.getElementById("adminLangToggle")?.addEventListener("click", () => window.applyLanguage(document.documentElement.lang === "en" ? "ar" : "en"));
});

document.addEventListener("languageChanged", () => { if (!document.getElementById("adminDashboard")?.hidden) { loadAdminPackages(); loadBookings(); loadAdminGallery(); } });

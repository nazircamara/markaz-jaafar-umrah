let activePackages = [];
let packageLoadErrorKey = null;

function escapePackageHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

function formatPrice(price) {
  return `$${Number(price || 0).toLocaleString("en-US")}`;
}

function packageText(pkg, field) {
  const lang = document.documentElement.lang;
  return pkg[`${field}_${lang}`] || pkg[`${field}_en`] || pkg[field] || "";
}

function formatPackageDate(dateValue, lang) {
  const value = String(dateValue || "");
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(lang === "ar" ? "ar" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric"
  });
}

async function loadActivePackages() {
  const grid = document.getElementById("packagesGrid");
  if (!grid) return;

  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};

  if (!window.supabaseClient) {
    packageLoadErrorKey = "supabaseUnavailable";
    grid.textContent = dict.supabaseUnavailable || "Unable to connect to package data.";
    grid.classList.add("status-msg");
    return;
  }

  try {
    const { data, error } = await window.supabaseClient
      .from("packages")
      .select("*")
      .eq("is_active", true)
      .limit(3);
    if (error) throw error;

    packageLoadErrorKey = null;
    activePackages = data || [];
    renderPackages();
    populatePackageSelect();
  } catch (error) {
    console.error("Package load failed:", error);
    packageLoadErrorKey = "loadError";
    grid.textContent = dict.loadError || "Could not load packages.";
    grid.classList.add("status-msg");
  }
}

function renderPackages() {
  const grid = document.getElementById("packagesGrid");
  if (!grid) return;

  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};
  const buttonText = window.translations?.[lang]?.btnSelect || (lang === "ar" ? "اختر هذه الباقة" : "Select This Package");
  const availabilityText = lang === "ar" ? "الحجز متاح" : "Bookings Open";

  if (packageLoadErrorKey) {
    grid.textContent = dict[packageLoadErrorKey] || "Could not load packages.";
    grid.classList.add("status-msg");
    return;
  }

  if (!activePackages.length) {
    grid.textContent = lang === "ar" ? "لا توجد باقات نشطة." : "No active packages.";
    grid.classList.add("status-msg");
    return;
  }

  grid.classList.remove("status-msg");
  grid.innerHTML = activePackages.map((pkg) => {
    const title = escapePackageHtml(packageText(pkg, "title"));
    const dateRange = pkg.end_date
      ? `${formatPackageDate(pkg.dates_en, lang)} – ${formatPackageDate(pkg.end_date, lang)}`
      : pkg.dates_en;
    return `
      <article class="card">
        <div class="card-top-row">
          <span class="card-tag">${availabilityText}</span>
          <p class="card-price">${formatPrice(pkg.price)}</p>
        </div>
        ${pkg.image_url ? `<img class="card-img" src="${escapePackageHtml(pkg.image_url)}" alt="${title}" loading="lazy" decoding="async">` : ""}
        <h3>${title}</h3>
        <hr class="card-divider">
        <ul class="card-details">
          <li>${escapePackageHtml(dateRange)}</li>
          ${Number(pkg.deposit) > 0 ? `<li>${dict.depositToConfirm || (lang === "ar" ? "العربون المطلوب للتأكيد" : "Deposit to confirm")}: ${formatPrice(pkg.deposit)}</li>` : ""}
        </ul>
        <button class="btn btn-primary btn-block package-select" type="button" data-package-id="${escapePackageHtml(pkg.id)}">${buttonText}</button>
      </article>
    `;
  }).join("");

  grid.querySelectorAll(".package-select").forEach((button) => {
    button.addEventListener("click", () => {
      const pkg = activePackages.find((item) => String(item.id) === button.dataset.packageId);
      if (!pkg) return;

      const select = document.getElementById("packageSelect");
      if (select) {
        select.value = pkg.id;
        document.getElementById("bookingSection")?.scrollIntoView({ behavior: "smooth" });
      } else {
        localStorage.setItem("selectedPackageId", pkg.id);
        window.location.href = "packages.html#bookingSection";
      }
    });
  });
}

function populatePackageSelect() {
  const select = document.getElementById("packageSelect");
  if (!select) return;

  const lang = document.documentElement.lang;
  const placeholder = window.translations?.[lang]?.selectPackagePlaceholder || "-- Choose a package --";
  select.innerHTML = `<option value="">${escapePackageHtml(placeholder)}</option>` + activePackages.map((pkg) =>
    `<option value="${escapePackageHtml(pkg.id)}">${escapePackageHtml(packageText(pkg, "title"))}</option>`
  ).join("");

  const selectedId = localStorage.getItem("selectedPackageId");
  if (selectedId && activePackages.some((pkg) => String(pkg.id) === selectedId)) {
    select.value = selectedId;
  }
}

async function submitBooking(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const message = document.getElementById("formMessage");
  const submitButton = document.getElementById("submitBtn");
  const lang = document.documentElement.lang;
  const dict = window.translations?.[lang] || {};

  const packageId = form.packageSelect.value;
  const pkg = activePackages.find((item) => String(item.id) === packageId);
  if (!pkg) {
    if (message) {
      message.textContent = lang === "ar" ? "يرجى اختيار باقة." : "Please choose a package.";
      message.className = "form-message error";
    }
    return;
  }

  const payload = {
    package_id: pkg.id,
    package_name: packageText(pkg, "title"),
    full_name: form.fullName.value.trim(),
    phone: form.phone.value.trim(),
    email: form.email.value.trim(),
    status: "applied"
  };

  submitButton.disabled = true;
  try {
    const { error } = await window.supabaseClient.from("bookings").insert(payload);
    if (error) throw error;

    form.reset();
    localStorage.removeItem("selectedPackageId");
    populatePackageSelect();
    if (message) {
      message.textContent = dict.bookingSuccess || "Your booking request was submitted successfully.";
      message.className = "form-message success";
    }
  } catch (error) {
    console.error("Booking submission failed:", error);
    if (message) {
      message.textContent = dict.bookingError || "Could not submit your request. Please try again.";
      message.className = "form-message error";
    }
  } finally {
    submitButton.disabled = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  loadActivePackages();
  document.getElementById("bookingForm")?.addEventListener("submit", submitBooking);
});

document.addEventListener("languageChanged", () => {
  renderPackages();
  populatePackageSelect();
});

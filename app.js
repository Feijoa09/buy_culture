(() => {
  const LOCAL_STORAGE_CATALOG_KEY = "bc_zine_v31";
  const LOCAL_STORAGE_CART_KEY = "bc_zine_cart_v31";
  const PAGE_SIZE = 60;

  const state = {
    catalog: null,
    serverOnline: false,
    activeSection: "home", // 'home' | 'clothing' | 'cosmetics' | 'all'
    activeBrandId: "all",
    search: "",
    availability: "all",
    sort: "default",
    visibleCount: PAGE_SIZE,
    cart: loadCart(),
  };

  function loadCart() {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_CART_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(LOCAL_STORAGE_CART_KEY, JSON.stringify(state.cart));
    } catch {
      // Ignore storage quota issues
    }
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatEur(val) {
    const num = Number(val) || 0;
    return `€ ${num.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}`;
  }

  function computeRubPrice(eur) {
    const s = state.catalog?.settings || {};
    const rate = Number(s.eurToRub) || 110;
    const fee = Number(s.buyerFeePercent) || 0;
    return Math.round((Number(eur) || 0) * rate * (1 + fee / 100));
  }

  function formatRub(val) {
    return `${(Number(val) || 0).toLocaleString("ru-RU")} ₽`;
  }

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
  }

  async function initCatalog() {
    try {
      const healthRes = await fetch("/api/health", { cache: "no-store" });
      if (healthRes.ok) {
        state.serverOnline = true;
        const catRes = await fetch("/api/catalog", { cache: "no-store" });
        if (catRes.ok) {
          state.catalog = await catRes.json();
        }
      }
    } catch {
      state.serverOnline = false;
    }

    if (!state.catalog) {
      const localOverride = localStorage.getItem(LOCAL_STORAGE_CATALOG_KEY);
      if (localOverride) {
        try {
          state.catalog = JSON.parse(localOverride);
        } catch {
          state.catalog = null;
        }
      }
    }

    if (!state.catalog) {
      const res = await fetch("data/catalog.json", { cache: "no-store" });
      state.catalog = await res.json();
    }

    applyHashState();
    renderAll();
    updateServerStatusBadge();
  }

  async function saveCatalog(nextCatalog) {
    state.catalog = nextCatalog;
    if (state.serverOnline) {
      const res = await fetch("/api/catalog", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextCatalog),
      });
      if (!res.ok) {
        throw new Error("Не удалось сохранить изменения на сервере");
      }
    } else {
      localStorage.setItem(LOCAL_STORAGE_CATALOG_KEY, JSON.stringify(nextCatalog));
    }
    renderAll();
  }

  function updateServerStatusBadge() {
    const pill = document.getElementById("server-status-pill");
    if (!pill) return;
    if (state.serverOnline) {
      pill.textContent = "Сервер активен · автосохранение в catalog.json";
    } else {
      pill.textContent = "Статичный режим · сохранение в браузере + экспорт JSON";
    }
  }

  function applyHashState() {
    const h = window.location.hash.replace("#", "").trim();
    if (h === "clothing" || h === "cosmetics" || h === "all") {
      state.activeSection = h;
    } else {
      state.activeSection = "home";
    }
  }

  function selectSection(section, scrollTop = true) {
    state.activeSection = section;
    state.activeBrandId = "all";
    const targetHash = section === "home" ? "#home" : `#${section}`;
    if (window.location.hash !== targetHash) {
      history.pushState(null, "", targetHash);
    }
    renderAll();
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function renderSettingsAndHero() {
    const s = state.catalog.settings || {};
    const products = state.catalog.products || [];
    const clothingCount = products.filter((p) => p.section === "clothing").length;
    const cosmeticsCount = products.filter((p) => p.section === "cosmetics").length;

    document.title = `${s.siteName || "BUY CULTURE"}`;
    const siteNameEl = document.getElementById("site-name");
    if (siteNameEl) {
      const name = (s.siteName || "BUY CULTURE").trim();
      siteNameEl.innerHTML = name === "BUY CULTURE" ? "BUY<br />CULTURE" : escapeHtml(name);
    }
    document.getElementById("footer-brand").textContent = s.siteName || "BUY CULTURE";
    document.getElementById("site-tagline").textContent = s.tagline || "";
    document.getElementById("announcement-text").textContent = "ЗАКАЗ ОТ 50 € · ПРЯМОЙ ВЫКУП ИЗ ЕВРОПЫ";
    document.getElementById("eur-rate-pill").textContent = "ЕВРОПА → РФ";

    const setIf = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setIf("hero-eyebrow", s.heroEyebrow || "");
    setIf("hero-title", s.heroTitle || "");
    setIf("hero-subtitle", s.heroSubtitle || "");

    document.getElementById("label-clothing-title").textContent = s.clothingButtonTitle || "Одежда";
    document.getElementById("label-clothing-sub").textContent = s.clothingButtonSubtitle || "";
    document.getElementById("hero-img-clothing").src =
      s.clothingButtonImage || "assets/images/hero-clothing.jpg";

    document.getElementById("label-cosmetics-title").textContent = s.cosmeticsButtonTitle || "Косметика";
    document.getElementById("label-cosmetics-sub").textContent = s.cosmeticsButtonSubtitle || "";
    document.getElementById("hero-img-cosmetics").src =
      s.cosmeticsButtonImage || "assets/images/hero-cosmetics.jpg";

    document.getElementById("count-clothing-badge").textContent = `${clothingCount} позиций`;
    document.getElementById("count-cosmetics-badge").textContent = `${cosmeticsCount} позиций`;
    const tabAllEl = document.getElementById("tab-count-all");
    if (tabAllEl) tabAllEl.textContent = products.length;
    document.getElementById("tab-count-clothing").textContent = clothingCount;
    document.getElementById("tab-count-cosmetics").textContent = cosmeticsCount;

    const isHome = state.activeSection === "home";
    document.getElementById("home-view").classList.toggle("hidden", !isHome);
    document.getElementById("catalog-view").classList.toggle("hidden", isHome);

    const pageTitleEl = document.getElementById("catalog-page-title");
    if (pageTitleEl) {
      if (state.activeSection === "all") {
        pageTitleEl.textContent = state.search.trim() ? "ПОИСК ПО КАТАЛОГУ" : "ВСЕ ТОВАРЫ";
      } else {
        pageTitleEl.textContent =
          state.activeSection === "cosmetics" ? "КОСМЕТИКА" : "ОДЕЖДА";
      }
    }

    const searchInput = document.getElementById("catalog-search-input");
    const searchClear = document.getElementById("catalog-search-clear");
    if (searchInput && searchInput.value !== state.search) {
      searchInput.value = state.search;
    }
    if (searchClear) {
      searchClear.classList.toggle("hidden", !state.search.trim());
    }

    const botHandle = (s.telegramHandle || "BUY_CULTURE_BOT").replace(/^@/, "");
    const botUrl = `https://t.me/${encodeURIComponent(botHandle)}`;
    document.querySelectorAll("[data-bot-link]").forEach((el) => {
      el.href = botUrl;
    });

    document.querySelectorAll("[data-nav]").forEach((el) => {
      el.classList.toggle("active", el.dataset.nav === state.activeSection);
    });
    document.querySelectorAll("[data-tab]").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === state.activeSection);
    });
  }

  function getBrandsForCurrentSection() {
    const brands = state.catalog.brands || [];
    if (state.activeSection !== "clothing" && state.activeSection !== "cosmetics") return brands;
    return brands.filter((b) => b.section === state.activeSection);
  }

  function renderBrands() {
    const brands = getBrandsForCurrentSection();
    const products = state.catalog.products || [];
    const strip = document.getElementById("brands-strip");
    const heading = document.getElementById("brands-heading");
    const resetBtn = document.getElementById("reset-brand-btn");
    const banner = document.getElementById("active-brand-banner");

    if (state.activeSection === "clothing") {
      heading.textContent = "Бренды · Одежда";
    } else if (state.activeSection === "cosmetics") {
      heading.textContent = "Sephora & Zara Beauty";
    } else {
      heading.textContent = "Бренды";
    }

    resetBtn.classList.toggle("hidden", state.activeBrandId === "all");

    strip.innerHTML = brands
      .map((brand) => {
        const count = products.filter(
          (p) =>
            p.brandId === brand.id &&
            (state.activeSection === "home" || p.section === state.activeSection)
        ).length;
        const isActive = state.activeBrandId === brand.id;
        return `
          <button type="button" class="brand-pill-card ${isActive ? "active" : ""}" data-brand-id="${escapeHtml(brand.id)}">
            <div class="brand-card-top">
              <span class="brand-card-name">${escapeHtml(brand.name)}</span>
              <span class="brand-card-count">${count}</span>
            </div>
            <span class="brand-card-country">${escapeHtml(brand.country || "Европа")}</span>
            <span class="brand-card-tagline">${escapeHtml(brand.tagline || "")}</span>
          </button>
        `;
      })
      .join("");

    strip.querySelectorAll("[data-brand-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.brandId;
        state.activeBrandId = state.activeBrandId === id ? "all" : id;
        renderBrands();
        renderProducts();
      });
    });

    if (state.activeBrandId !== "all") {
      const selected = (state.catalog.brands || []).find((b) => b.id === state.activeBrandId);
      if (selected) {
        banner.classList.remove("hidden");
        banner.innerHTML = `
          <div>
            <span class="eyebrow-sm">${escapeHtml(selected.country || "Европейский бренд")}</span>
            <strong style="font-family: var(--font-main); font-size: 20px; font-weight: 600;">${escapeHtml(selected.name)}</strong>
            <span style="color: var(--black-soft); margin-left: 10px; font-size: 13px;">${escapeHtml(selected.tagline || "")}</span>
          </div>
          <button type="button" class="btn-outline" id="banner-clear-brand">Все бренды раздела</button>
        `;
        document.getElementById("banner-clear-brand")?.addEventListener("click", () => {
          state.activeBrandId = "all";
          renderBrands();
          renderProducts();
        });
      } else {
        banner.classList.add("hidden");
      }
    } else {
      banner.classList.add("hidden");
    }
  }

  function getFilteredProducts() {
    const brandsById = Object.fromEntries((state.catalog.brands || []).map((b) => [b.id, b]));
    let list = [...(state.catalog.products || [])];

    if (state.activeSection === "clothing" || state.activeSection === "cosmetics") {
      list = list.filter((p) => p.section === state.activeSection);
    }
    if (state.activeBrandId !== "all") {
      list = list.filter((p) => p.brandId === state.activeBrandId);
    }
    if (state.availability !== "all") {
      list = list.filter((p) => p.availability === state.availability);
    }
    if (state.search.trim()) {
      const tokens = state.search.trim().toLowerCase().split(/\s+/).filter(Boolean);
      list = list.filter((p) => {
        const brandName = brandsById[p.brandId]?.name || "";
        const sectionName = p.section === "clothing" ? "одежда" : "косметика";
        const haystack = `${p.name || ""} ${brandName} ${p.description || ""} ${p.origin || ""} ${sectionName}`.toLowerCase();
        return tokens.every((t) => haystack.includes(t));
      });
    }

    if (state.sort === "price_asc") {
      list.sort((a, b) => (Number(a.priceEur) || 0) - (Number(b.priceEur) || 0));
    } else if (state.sort === "price_desc") {
      list.sort((a, b) => (Number(b.priceEur) || 0) - (Number(a.priceEur) || 0));
    }

    return list;
  }

  function renderProductCard(p, brandsById) {
    const brandName = brandsById[p.brandId]?.name || "Европа";
    const isPreorder = p.availability === "preorder";
    const statusText = isPreorder ? "Под заказ" : "В наличии";
    const sectionLabel = p.section === "clothing" ? "Одежда" : "Косметика";
    const rubPrice = computeRubPrice(p.priceEur);
    return `
      <article class="product-card">
        <div class="product-media" data-open-product="${escapeHtml(p.id)}">
          <img src="${escapeHtml(p.image || "assets/images/prod-coat.jpg")}" alt="${escapeHtml(p.name)}" loading="lazy" />
          <div class="product-badges">
            <span class="badge-origin">${escapeHtml(p.origin || "Европа")}</span>
            <span class="badge-status ${isPreorder ? "preorder" : ""}">${statusText}</span>
          </div>
        </div>
        <div class="product-body">
          <div class="product-brand-row">
            <span class="product-brand">${escapeHtml(brandName)}</span>
            <span class="product-section-chip">${sectionLabel}</span>
          </div>
          <h4 class="product-title" data-open-product="${escapeHtml(p.id)}">${escapeHtml(p.name)}</h4>
          <div class="product-price-block">
            <div>
              <div class="price-eur">${formatEur(p.priceEur)}</div>
              <div class="price-rub">~ ${formatRub(rubPrice)}</div>
            </div>
            <button type="button" class="btn-add-mini" data-quick-add="${escapeHtml(p.id)}" aria-label="Добавить в заявку" title="Добавить в заявку">
              +
            </button>
          </div>
        </div>
      </article>
    `;
  }

  let gridDelegatedBound = false;

  function renderProducts(resetLimit = true) {
    const grid = document.getElementById("products-grid");
    const empty = document.getElementById("empty-state");
    const countEl = document.getElementById("catalog-results-count");
    const loadMoreWrap = document.getElementById("load-more-wrap");
    const loadMoreBtn = document.getElementById("load-more-btn");
    const brandsById = Object.fromEntries((state.catalog.brands || []).map((b) => [b.id, b]));
    const items = getFilteredProducts();

    if (resetLimit) {
      state.visibleCount = PAGE_SIZE;
    }

    if (countEl) {
      countEl.textContent = `${items.length} ПОЗИЦИЙ`;
    }

    if (!items.length) {
      grid.innerHTML = "";
      empty.classList.remove("hidden");
      loadMoreWrap?.classList.add("hidden");
      return;
    }

    empty.classList.add("hidden");
    const slice = items.slice(0, state.visibleCount);
    grid.innerHTML = slice.map((p) => renderProductCard(p, brandsById)).join("");

    if (loadMoreWrap && loadMoreBtn) {
      const remaining = items.length - slice.length;
      loadMoreWrap.classList.toggle("hidden", remaining <= 0);
      if (remaining > 0) {
        loadMoreBtn.textContent = `ПОКАЗАТЬ ЕЩЁ (ЕЩЁ ${remaining})`;
      }
    }

    if (!gridDelegatedBound) {
      gridDelegatedBound = true;
      grid.addEventListener("click", (e) => {
        const addBtn = e.target.closest("[data-quick-add]");
        if (addBtn) {
          const prod = (state.catalog.products || []).find((p) => p.id === addBtn.dataset.quickAdd);
          if (!prod) return;
          const defaultSize = Array.isArray(prod.sizes) && prod.sizes.length ? prod.sizes[0] : "Стандарт";
          addToCart(prod.id, defaultSize);
          return;
        }
        const openEl = e.target.closest("[data-open-product]");
        if (openEl) {
          openProductModal(openEl.dataset.openProduct);
        }
      });
    }
  }

  function openProductModal(productId) {
    const prod = (state.catalog.products || []).find((p) => p.id === productId);
    if (!prod) return;
    const brand = (state.catalog.brands || []).find((b) => b.id === prod.brandId);
    const sizes = Array.isArray(prod.sizes) && prod.sizes.length ? prod.sizes : ["Стандарт"];
    let selectedSize = sizes[0];
    const rub = computeRubPrice(prod.priceEur);
    const s = state.catalog.settings || {};

    const body = document.getElementById("product-modal-body");
    body.innerHTML = `
      <div class="product-modal-media">
        <img src="${escapeHtml(prod.image)}" alt="${escapeHtml(prod.name)}" />
      </div>
      <div class="product-modal-info">
        <span class="eyebrow-sm">${escapeHtml(brand?.name || "Европейский бренд")} · ${escapeHtml(prod.origin || "Европа")}</span>
        <h2 style="margin: 0; font-family: var(--font-main); font-size: 24px; font-weight: 600; letter-spacing: -0.02em; line-height: 1.2;">
          ${escapeHtml(prod.name)}
        </h2>
        <div style="display: flex; align-items: baseline; gap: 14px; padding: 10px 0; border-top: 1px solid var(--hairline); border-bottom: 1px solid var(--hairline);">
          <span style="font-size: 24px; font-weight: 600;">${formatEur(prod.priceEur)}</span>
          <span style="font-size: 13px; color: var(--black-soft);">= ${formatRub(rub)} (заказ от ${s.minOrderEur ?? 50} €)</span>
        </div>
        <p style="margin: 0; font-size: 14px; color: var(--black-soft); line-height: 1.6;">
          ${escapeHtml(prod.description || "Оригинальный товар из официального европейского бутика.")}
        </p>
        <div>
          <span class="eyebrow-sm" style="margin-bottom: 8px;">Вариант / размер / объём</span>
          <div class="size-chips" id="modal-size-chips">
            ${sizes
              .map(
                (sz, idx) =>
                  `<button type="button" class="size-chip ${idx === 0 ? "active" : ""}" data-size="${escapeHtml(sz)}">${escapeHtml(sz)}</button>`
              )
              .join("")}
          </div>
        </div>
        <div style="margin-top: auto; display: flex; flex-wrap: wrap; gap: 10px; padding-top: 12px;">
          <button type="button" class="btn-primary" id="modal-add-cart-btn" style="flex: 1;">
            Добавить в заявку байеру
          </button>
          ${
            prod.sourceUrl
              ? `<a class="btn-outline" href="${escapeHtml(prod.sourceUrl)}" target="_blank" rel="noopener">Сайт бренда ↗</a>`
              : ""
          }
        </div>
      </div>
    `;

    body.querySelectorAll("[data-size]").forEach((chip) => {
      chip.addEventListener("click", () => {
        selectedSize = chip.dataset.size;
        body.querySelectorAll("[data-size]").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
      });
    });

    document.getElementById("modal-add-cart-btn")?.addEventListener("click", () => {
      addToCart(prod.id, selectedSize);
      document.getElementById("product-modal").classList.add("hidden");
    });

    document.getElementById("product-modal").classList.remove("hidden");
  }

  function addToCart(productId, size) {
    const existing = state.cart.find((item) => item.productId === productId && item.size === size);
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({ productId, size, qty: 1 });
    }
    saveCart();
    renderCart();
    showToast("Позиция добавлена в заявку байеру");
  }

  function renderCart() {
    const totalItems = state.cart.reduce((acc, item) => acc + item.qty, 0);
    document.getElementById("cart-count").textContent = totalItems;

    const listEl = document.getElementById("cart-items-list");
    const productsById = Object.fromEntries((state.catalog?.products || []).map((p) => [p.id, p]));
    const brandsById = Object.fromEntries((state.catalog?.brands || []).map((b) => [b.id, b]));
    const s = state.catalog?.settings || {};

    let totalEur = 0;
    let totalRub = 0;

    if (!state.cart.length) {
      listEl.innerHTML = `<p style="color: var(--black-muted); text-align: center; margin-top: 40px;">Заявка пока пуста. Добавьте понравившиеся позиции из каталога.</p>`;
    } else {
      listEl.innerHTML = state.cart
        .map((item, idx) => {
          const prod = productsById[item.productId];
          if (!prod) return "";
          const brandName = brandsById[prod.brandId]?.name || "";
          const lineEur = (Number(prod.priceEur) || 0) * item.qty;
          const lineRub = computeRubPrice(prod.priceEur) * item.qty;
          totalEur += lineEur;
          totalRub += lineRub;
          return `
            <div class="cart-item">
              <img src="${escapeHtml(prod.image)}" alt="${escapeHtml(prod.name)}" />
              <div>
                <div style="font-size: 11px; color: var(--black); text-transform: uppercase; letter-spacing: 0.08em;">${escapeHtml(brandName)}</div>
                <div style="font-size: 14px; font-weight: 600; line-height: 1.25;">${escapeHtml(prod.name)}</div>
                <div style="font-size: 12px; color: var(--black-muted); margin-top: 2px;">Вариант: ${escapeHtml(item.size)}</div>
                <div class="cart-item-actions">
                  <div class="qty-control">
                    <button type="button" data-cart-dec="${idx}">−</button>
                    <span>${item.qty}</span>
                    <button type="button" data-cart-inc="${idx}">+</button>
                  </div>
                  <div style="text-align: right;">
                    <div style="font-size: 13px; font-weight: 600;">${formatEur(lineEur)}</div>
                    <div style="font-size: 11px; color: var(--black-muted);">${formatRub(lineRub)}</div>
                  </div>
                </div>
              </div>
            </div>
          `;
        })
        .join("");
    }

    listEl.querySelectorAll("[data-cart-dec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.cartDec);
        if (state.cart[i].qty > 1) state.cart[i].qty -= 1;
        else state.cart.splice(i, 1);
        saveCart();
        renderCart();
      });
    });

    listEl.querySelectorAll("[data-cart-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.cartInc);
        state.cart[i].qty += 1;
        saveCart();
        renderCart();
      });
    });

    const minOrderEur = Number(s.minOrderEur) || 50;
    const rate = Number(s.eurToRub) || 110;
    const shippingRub = Number(s.shippingPerKgRub) || 560;

    document.getElementById("cart-total-eur").textContent = formatEur(totalEur);
    document.getElementById("cart-fee-label").textContent = "ИТОГО В РУБЛЯХ:";
    document.getElementById("cart-total-rub").textContent = formatRub(totalRub);
    const shipEl = document.getElementById("cart-shipping-note");
    if (shipEl) shipEl.textContent = "По весу при получении";

    const warnEl = document.getElementById("min-order-warning");
    const submitBtn = document.getElementById("submit-order-btn");
    const belowMin = totalEur > 0 && totalEur < minOrderEur;
    if (warnEl) {
      if (belowMin) {
        const diff = Math.max(0, minOrderEur - totalEur).toFixed(2).replace(/\.00$/, "");
        warnEl.textContent = `Минимальный заказ от ${minOrderEur} € — добавьте ещё на € ${diff}`;
        warnEl.classList.remove("hidden");
      } else {
        warnEl.classList.add("hidden");
      }
    }
    if (submitBtn) {
      submitBtn.disabled = !state.cart.length || totalEur < minOrderEur;
    }

    const tgHandle = (s.telegramHandle || "buyculture_buyer").replace(/^@/, "");
    const text = buildOrderSummaryText(totalEur, totalRub);
    document.getElementById("send-telegram-btn").href =
      `https://t.me/${encodeURIComponent(tgHandle)}?text=${encodeURIComponent(text)}`;
  }

  function generateOrderNumber() {
    const num = Math.floor(10000 + Math.random() * 90000);
    return `BC-${num}`;
  }

  function buildOrderSummaryText(totalEur, totalRub, orderNumber = "") {
    const s = state.catalog?.settings || {};
    const productsById = Object.fromEntries((state.catalog?.products || []).map((p) => [p.id, p]));
    const brandsById = Object.fromEntries((state.catalog?.brands || []).map((b) => [b.id, b]));
    const name = (document.getElementById("customer-name")?.value || "").trim();
    const contact = (document.getElementById("customer-contact")?.value || "").trim();
    const address = (document.getElementById("customer-address")?.value || "").trim();
    const note = (document.getElementById("cart-note")?.value || "").trim();

    const lines = [];
    if (orderNumber) lines.push(`НОВЫЙ ЗАКАЗ № ${orderNumber}`);
    else lines.push(`ЗАЯВКА (${s.siteName || "BUY CULTURE"})`);
    if (name) lines.push(`Имя: ${name}`);
    if (contact) lines.push(`Контакт: ${contact}`);
    if (address) lines.push(`Адрес доставки: ${address}`);
    lines.push("");

    state.cart.forEach((item, idx) => {
      const prod = productsById[item.productId];
      if (!prod) return;
      const brandName = brandsById[prod.brandId]?.name || "";
      const itemRub = computeRubPrice(prod.priceEur) * item.qty;
      lines.push(
        `${idx + 1}. ${brandName} — ${prod.name} (${item.size}) × ${item.qty} = ${formatEur(prod.priceEur * item.qty)} (${formatRub(itemRub)})`
      );
      if (prod.sourceUrl) lines.push(`   Ссылка: ${prod.sourceUrl}`);
    });
    lines.push(
      "",
      `Итого товары: ${formatEur(totalEur)} / ${formatRub(totalRub)} (курс ${s.eurToRub || 110} ₽)`,
      `Доставка: ${s.shippingPerKgRub ?? 560} ₽ / кг`
    );
    if (note) lines.push(`Комментарий: ${note}`);
    return lines.join("\n");
  }

  function renderAll() {
    if (!state.catalog) return;
    renderSettingsAndHero();
    renderBrands();
    renderProducts();
    renderCart();
  }

  async function uploadImageFile(file) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    if (state.serverOnline) {
      const res = await fetch("/api/upload-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl }),
      });
      if (!res.ok) throw new Error("Не удалось загрузить файл");
      const json = await res.json();
      return json.path;
    }
    return dataUrl;
  }

  function bindUiEvents() {
    document.querySelectorAll("[data-select-section]").forEach((btn) => {
      btn.addEventListener("click", () => selectSection(btn.dataset.selectSection, true));
    });

    document.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => selectSection(btn.dataset.nav, true));
    });

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => selectSection(btn.dataset.tab, false));
    });

    document.getElementById("back-to-home-btn")?.addEventListener("click", () => {
      selectSection("home", true);
    });

    document.getElementById("site-logo-link")?.addEventListener("click", (e) => {
      e.preventDefault();
      selectSection("home", true);
    });

    window.addEventListener("hashchange", () => {
      applyHashState();
      renderAll();
    });

    document.getElementById("reset-brand-btn")?.addEventListener("click", () => {
      state.activeBrandId = "all";
      renderBrands();
      renderProducts();
    });

    document.getElementById("filter-in-stock-btn")?.addEventListener("click", (e) => {
      state.availability = state.availability === "in_stock" ? "all" : "in_stock";
      e.currentTarget.classList.toggle("active", state.availability === "in_stock");
      renderProducts();
    });

    document.getElementById("sort-price-btn")?.addEventListener("click", (e) => {
      const order = ["default", "price_asc", "price_desc"];
      const labels = {
        default: "Цена: по умолчанию",
        price_asc: "Цена: сначала дешевле",
        price_desc: "Цена: сначала дороже",
      };
      const next = order[(order.indexOf(state.sort) + 1) % order.length];
      state.sort = next;
      e.currentTarget.textContent = labels[next];
      e.currentTarget.classList.toggle("active", next !== "default");
      renderProducts();
    });

    document.getElementById("home-search-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("home-search-input");
      state.search = (input?.value || "").trim();
      state.activeBrandId = "all";
      selectSection("all", true);
    });

    document.getElementById("catalog-search-input")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      if (state.search.trim()) {
        state.activeBrandId = "all";
      }
      document.getElementById("catalog-search-clear")?.classList.toggle("hidden", !state.search.trim());
      const pageTitleEl = document.getElementById("catalog-page-title");
      if (pageTitleEl && state.activeSection === "all") {
        pageTitleEl.textContent = state.search.trim() ? "ПОИСК ПО КАТАЛОГУ" : "ВСЕ ТОВАРЫ";
      }
      renderBrands();
      renderProducts();
    });

    document.getElementById("catalog-search-clear")?.addEventListener("click", () => {
      state.search = "";
      const input = document.getElementById("catalog-search-input");
      if (input) {
        input.value = "";
        input.focus();
      }
      document.getElementById("catalog-search-clear")?.classList.add("hidden");
      renderBrands();
      renderProducts();
    });

    document.getElementById("load-more-btn")?.addEventListener("click", () => {
      state.visibleCount += PAGE_SIZE;
      renderProducts(false);
    });

    document.getElementById("clear-filters-btn")?.addEventListener("click", () => {
      state.activeBrandId = "all";
      state.search = "";
      state.availability = "all";
      state.sort = "default";
      const catInput = document.getElementById("catalog-search-input");
      if (catInput) catInput.value = "";
      const homeInput = document.getElementById("home-search-input");
      if (homeInput) homeInput.value = "";
      document.getElementById("catalog-search-clear")?.classList.add("hidden");
      document.getElementById("filter-in-stock-btn")?.classList.remove("active");
      const sortBtn = document.getElementById("sort-price-btn");
      if (sortBtn) {
        sortBtn.textContent = "Цена: по умолчанию";
        sortBtn.classList.remove("active");
      }
      renderAll();
    });

    document.getElementById("close-product-modal")?.addEventListener("click", () => {
      document.getElementById("product-modal").classList.add("hidden");
    });

    document.getElementById("product-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "product-modal") {
        e.target.classList.add("hidden");
      }
    });

    document.getElementById("close-cart-btn")?.addEventListener("click", () => {
      document.getElementById("cart-drawer").classList.add("hidden");
    });

    document.getElementById("cart-drawer")?.addEventListener("click", (e) => {
      if (e.target.id === "cart-drawer") {
        e.target.classList.add("hidden");
      }
    });

    ["customer-name", "customer-contact", "customer-address", "cart-note"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", () => renderCart());
    });

    document.getElementById("checkout-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const s = state.catalog?.settings || {};
      const minOrderEur = Number(s.minOrderEur) || 50;
      const productsById = Object.fromEntries((state.catalog?.products || []).map((p) => [p.id, p]));
      let totalEur = 0;
      let totalRub = 0;
      state.cart.forEach((item) => {
        const p = productsById[item.productId];
        if (!p) return;
        totalEur += (Number(p.priceEur) || 0) * item.qty;
        totalRub += computeRubPrice(p.priceEur) * item.qty;
      });
      if (!state.cart.length || totalEur < minOrderEur) {
        showToast(`Минимальный заказ от ${minOrderEur} €`);
        return;
      }

      const submitBtn = document.getElementById("submit-order-btn");
      submitBtn.disabled = true;
      submitBtn.textContent = "ОТПРАВКА...";

      let orderNumber = generateOrderNumber();
      let sentToBot = false;

      if (state.serverOnline) {
        try {
          const apiRes = await fetch("/api/orders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              customerName: (document.getElementById("customer-name")?.value || "").trim(),
              customerContact: (document.getElementById("customer-contact")?.value || "").trim(),
              customerAddress: (document.getElementById("customer-address")?.value || "").trim(),
              note: (document.getElementById("cart-note")?.value || "").trim(),
              items: state.cart,
            }),
          });
          const apiData = await apiRes.json();
          if (!apiRes.ok) {
            throw new Error(apiData.error || "Ошибка оформления заказа");
          }
          orderNumber = apiData.orderNumber || orderNumber;
          sentToBot = Boolean(apiData.sentToBot);
        } catch (err) {
          showToast(err.message);
          submitBtn.disabled = false;
          submitBtn.textContent = "ОФОРМИТЬ ЗАКАЗ";
          return;
        }
      } else {
        const botToken = (s.telegramBotToken || "").trim();
        const chatId = (s.telegramChatId || "").trim();
        if (botToken && chatId) {
          try {
            const fallbackText = buildOrderSummaryText(totalEur, totalRub, orderNumber);
            const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: chatId,
                text: fallbackText,
                disable_web_page_preview: true,
              }),
            });
            sentToBot = tgRes.ok;
          } catch {
            sentToBot = false;
          }
        }
      }

      const orderText = buildOrderSummaryText(totalEur, totalRub, orderNumber);
      const tgHandle = (s.telegramHandle || "buyculture_buyer").replace(/^@/, "");
      document.getElementById("send-telegram-btn").href =
        `https://t.me/${encodeURIComponent(tgHandle)}?text=${encodeURIComponent(orderText)}`;
      document.getElementById("issued-order-number").textContent = orderNumber;
      document.getElementById("order-success-desc").textContent = sentToBot
        ? "Заказ со всеми ссылками отправлен в Telegram-бот. Сохраните номер заказа."
        : "Номер заказа выдан. Добавьте TELEGRAM_BOT_TOKEN и TELEGRAM_ADMIN_CHAT_ID в .env для авто-отправки в бота.";

      document.getElementById("checkout-form").classList.add("hidden");
      document.getElementById("order-success-box").classList.remove("hidden");

      state.cart = [];
      saveCart();
      renderCart();
      submitBtn.disabled = false;
      submitBtn.textContent = "ОФОРМИТЬ ЗАКАЗ";
    });

    document.getElementById("new-order-btn")?.addEventListener("click", () => {
      document.getElementById("order-success-box").classList.add("hidden");
      document.getElementById("checkout-form").classList.remove("hidden");
      document.getElementById("cart-drawer").classList.add("hidden");
    });

    document.getElementById("open-cart-btn")?.addEventListener("click", () => {
      document.getElementById("order-success-box")?.classList.add("hidden");
      document.getElementById("checkout-form")?.classList.remove("hidden");
      document.getElementById("cart-drawer").classList.remove("hidden");
    });

    document.getElementById("copy-order-btn")?.addEventListener("click", async () => {
      const productsById = Object.fromEntries((state.catalog?.products || []).map((p) => [p.id, p]));
      let totalEur = 0;
      let totalRub = 0;
      state.cart.forEach((item) => {
        const p = productsById[item.productId];
        if (!p) return;
        totalEur += (Number(p.priceEur) || 0) * item.qty;
        totalRub += computeRubPrice(p.priceEur) * item.qty;
      });
      const text = buildOrderSummaryText(totalEur, totalRub);
      try {
        await navigator.clipboard.writeText(text);
        showToast("Текст заявки скопирован");
      } catch {
        showToast("Выделите и скопируйте текст вручную");
      }
    });
  }

  window.AppStore = {
    state,
    saveCatalog,
    renderAll,
    showToast,
    formatEur,
    computeRubPrice,
    formatRub,
    escapeHtml,
    uploadImageFile,
    LOCAL_STORAGE_CATALOG_KEY,
  };

  document.addEventListener("DOMContentLoaded", () => {
    bindUiEvents();
    initCatalog();
  });
})();

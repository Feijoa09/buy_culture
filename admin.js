(() => {
  let activeAdminTab = "products";
  let editingProductId = null;
  let editingBrandId = null;
  let importedDraft = null;

  function slugify(str) {
    return (
      String(str || "")
        .toLowerCase()
        .replace(/[^a-z0-9а-яё]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || `item-${Date.now()}`
    );
  }

  function cloneCatalog() {
    return JSON.parse(JSON.stringify(window.AppStore.state.catalog));
  }

  function openAdminModal() {
    document.getElementById("admin-modal").classList.remove("hidden");
    renderAdminBody();
  }

  function closeAdminModal() {
    document.getElementById("admin-modal").classList.add("hidden");
  }

  function renderAdminBody() {
    const body = document.getElementById("admin-body");
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.adminTab === activeAdminTab);
    });

    if (activeAdminTab === "products") renderProductsTab(body);
    else if (activeAdminTab === "import") renderImportTab(body);
    else if (activeAdminTab === "brands") renderBrandsTab(body);
    else if (activeAdminTab === "settings") renderSettingsTab(body);
  }

  function renderProductsTab(container) {
    const { catalog, escapeHtml, formatEur } = window.AppStore;
    const brands = catalog.brands || [];
    const products = catalog.products || [];
    const editingProd = editingProductId
      ? products.find((p) => p.id === editingProductId)
      : null;

    const currentSection = editingProd?.section || "clothing";
    const sectionBrands = brands.filter((b) => b.section === currentSection);

    container.innerHTML = `
      <div class="admin-grid-2">
        <div class="admin-panel">
          <h3>${editingProd ? "Редактировать товар" : "Добавить новый товар"}</h3>
          <form id="admin-product-form" class="form-grid">
            <div class="form-field">
              <label>Раздел</label>
              <select name="section" id="prod-section-select" class="blush-input">
                <option value="clothing" ${currentSection === "clothing" ? "selected" : ""}>Одежда</option>
                <option value="cosmetics" ${currentSection === "cosmetics" ? "selected" : ""}>Косметика</option>
              </select>
            </div>
            <div class="form-field">
              <label>Бренд</label>
              <select name="brandId" id="prod-brand-select" class="blush-input">
                ${sectionBrands
                  .map(
                    (b) =>
                      `<option value="${escapeHtml(b.id)}" ${editingProd?.brandId === b.id ? "selected" : ""}>${escapeHtml(b.name)}</option>`
                  )
                  .join("")}
              </select>
            </div>
            <div class="form-field full">
              <label>Название товара</label>
              <input name="name" class="blush-input" required value="${escapeHtml(editingProd?.name || "")}" placeholder="Например: Сумка Le Bambino" />
            </div>
            <div class="form-field">
              <label>Цена в Европе (€)</label>
              <input name="priceEur" type="number" step="0.01" min="0" class="blush-input" required value="${escapeHtml(editingProd?.priceEur ?? "")}" placeholder="450" />
            </div>
            <div class="form-field">
              <label>Город / Бутик</label>
              <input name="origin" class="blush-input" value="${escapeHtml(editingProd?.origin || "Париж")}" placeholder="Париж / Милан" />
            </div>
            <div class="form-field">
              <label>Наличие</label>
              <select name="availability" class="blush-input">
                <option value="in_stock" ${editingProd?.availability !== "preorder" ? "selected" : ""}>В наличии в Европе</option>
                <option value="preorder" ${editingProd?.availability === "preorder" ? "selected" : ""}>Под заказ</option>
              </select>
            </div>
            <div class="form-field">
              <label>Размеры / объём (через запятую)</label>
              <input name="sizes" class="blush-input" value="${escapeHtml((editingProd?.sizes || ["One Size"]).join(", "))}" placeholder="XS, S, M, L" />
            </div>
            <div class="form-field full">
              <label>Фото (ссылка или загрузите файл ниже)</label>
              <input name="image" id="prod-image-input" class="blush-input" value="${escapeHtml(editingProd?.image || "")}" placeholder="assets/images/prod-bag.jpg или https://..." />
              <input type="file" id="prod-image-file" accept="image/*" style="margin-top: 6px; font-size: 12px;" />
            </div>
            <div class="form-field full">
              <label>Ссылка на товар на сайте бренда</label>
              <input name="sourceUrl" class="blush-input" value="${escapeHtml(editingProd?.sourceUrl || "")}" placeholder="https://..." />
            </div>
            <div class="form-field full">
              <label>Описание</label>
              <textarea name="description" class="blush-input" rows="3">${escapeHtml(editingProd?.description || "")}</textarea>
            </div>
            <div class="form-field full" style="display: flex; flex-direction: row; gap: 10px;">
              <button type="submit" class="btn-primary">${editingProd ? "Сохранить изменения" : "Добавить товар"}</button>
              ${editingProd ? `<button type="button" class="btn-outline" id="cancel-edit-prod">Отмена</button>` : ""}
            </div>
          </form>
        </div>

        <div class="admin-panel">
          <h3>Список товаров (${products.length})</h3>
          <div class="admin-list">
            ${products
              .map((p) => {
                const brand = brands.find((b) => b.id === p.brandId);
                return `
                  <div class="admin-row-card">
                    <img src="${escapeHtml(p.image || "assets/images/prod-coat.jpg")}" alt="" />
                    <div>
                      <div style="font-size: 11px; color: var(--black); text-transform: uppercase;">
                        ${p.section === "clothing" ? "Одежда" : "Косметика"} · ${escapeHtml(brand?.name || p.brandId)}
                      </div>
                      <div style="font-weight: 600; font-size: 14px;">${escapeHtml(p.name)}</div>
                      <div style="font-size: 12px; color: var(--black-muted);">${formatEur(p.priceEur)} · ${escapeHtml(p.origin || "Европа")}</div>
                    </div>
                    <div class="admin-row-actions">
                      <button type="button" class="btn-outline" style="padding: 6px 12px; font-size: 12px;" data-edit-prod="${escapeHtml(p.id)}">Изм.</button>
                      <button type="button" class="btn-danger" data-del-prod="${escapeHtml(p.id)}">Удалить</button>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      </div>
    `;

    const secSelect = document.getElementById("prod-section-select");
    const brandSelect = document.getElementById("prod-brand-select");
    secSelect?.addEventListener("change", () => {
      const filtered = (catalog.brands || []).filter((b) => b.section === secSelect.value);
      brandSelect.innerHTML = filtered
        .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`)
        .join("");
    });

    document.getElementById("prod-image-file")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const path = await window.AppStore.uploadImageFile(file);
        document.getElementById("prod-image-input").value = path;
        window.AppStore.showToast("Фото загружено");
      } catch (err) {
        window.AppStore.showToast(err.message);
      }
    });

    document.getElementById("cancel-edit-prod")?.addEventListener("click", () => {
      editingProductId = null;
      renderAdminBody();
    });

    document.getElementById("admin-product-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const next = cloneCatalog();
      const item = {
        id: editingProductId || `prod-${slugify(fd.get("name"))}-${Date.now().toString().slice(-4)}`,
        section: fd.get("section"),
        brandId: fd.get("brandId"),
        name: String(fd.get("name") || "").trim(),
        priceEur: Number(fd.get("priceEur")) || 0,
        origin: String(fd.get("origin") || "Европа").trim(),
        availability: fd.get("availability"),
        sizes: String(fd.get("sizes") || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        image: String(fd.get("image") || "assets/images/prod-coat.jpg").trim(),
        sourceUrl: String(fd.get("sourceUrl") || "").trim(),
        description: String(fd.get("description") || "").trim(),
      };
      if (editingProductId) {
        const idx = next.products.findIndex((p) => p.id === editingProductId);
        if (idx !== -1) next.products[idx] = item;
      } else {
        next.products.unshift(item);
      }
      await window.AppStore.saveCatalog(next);
      editingProductId = null;
      window.AppStore.showToast("Товар сохранён");
      renderAdminBody();
    });

    container.querySelectorAll("[data-edit-prod]").forEach((btn) => {
      btn.addEventListener("click", () => {
        editingProductId = btn.dataset.editProd;
        renderAdminBody();
      });
    });

    container.querySelectorAll("[data-del-prod]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = cloneCatalog();
        next.products = next.products.filter((p) => p.id !== btn.dataset.delProd);
        if (editingProductId === btn.dataset.delProd) editingProductId = null;
        await window.AppStore.saveCatalog(next);
        window.AppStore.showToast("Товар удалён");
        renderAdminBody();
      });
    });
  }

  function renderImportTab(container) {
    const { catalog, serverOnline, escapeHtml } = window.AppStore;
    const brands = catalog.brands || [];

    container.innerHTML = `
      <div class="admin-panel" style="max-width: 820px;">
        <h3>Импорт товара с европейского сайта</h3>
        <p style="font-size: 13px; color: var(--black-soft); margin-top: 0;">
          Вставьте ссылку на карточку товара (например, с сайта бренда или европейского бутика).
          Система автоматически считает название, цену, описание и скачает фотографию к вам на сайт.
        </p>
        ${
          !serverOnline
            ? `<div style="padding: 12px 14px; background: var(--paper); border: 1px solid var(--black); font-size: 13px; margin-bottom: 14px;">
                Для автоматического скачивания страниц с других сайтов запустите локальный сервер командой:
                <code>python3 server.py</code> (из папки проекта).
              </div>`
            : ""
        }
        <div class="import-box">
          <input type="url" id="import-url-input" class="blush-input" placeholder="https://www.jacquemus.com/..." value="${escapeHtml(importedDraft?.sourceUrl || "")}" />
          <button type="button" class="btn-primary" id="run-import-btn">Загрузить с сайта</button>
        </div>

        <div id="import-preview-area">
          ${
            importedDraft
              ? `
                <form id="save-imported-form" class="form-grid" style="margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--hairline);">
                  <div class="form-field full" style="display: flex; flex-direction: row; gap: 14px; align-items: center;">
                    <img src="${escapeHtml(importedDraft.image || "assets/images/prod-coat.jpg")}" alt="" style="width: 84px; height: 105px; object-fit: cover; border-radius: 12px; border: none;" />
                    <div style="font-size: 12px; color: var(--black-soft);">
                      <strong>Распознанный бренд:</strong> ${escapeHtml(importedDraft.brandName || "Не указан")}<br />
                      <strong>Валюта источника:</strong> ${escapeHtml(importedDraft.currency || "EUR")}<br />
                      <strong>Фото:</strong> ${escapeHtml(importedDraft.image || "Не найдено")}
                    </div>
                  </div>
                  <div class="form-field">
                    <label>Раздел каталога</label>
                    <select name="section" id="imp-section" class="blush-input">
                      <option value="clothing">Одежда</option>
                      <option value="cosmetics">Косметика</option>
                    </select>
                  </div>
                  <div class="form-field">
                    <label>Бренд в каталоге</label>
                    <select name="brandId" id="imp-brand" class="blush-input">
                      <option value="__new__">+ Создать новый бренд (${escapeHtml(importedDraft.brandName || "Новый")})</option>
                      ${brands
                        .map(
                          (b) =>
                            `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)} (${b.section === "clothing" ? "Одежда" : "Косметика"})</option>`
                        )
                        .join("")}
                    </select>
                  </div>
                  <div class="form-field full">
                    <label>Название товара</label>
                    <input name="name" class="blush-input" required value="${escapeHtml(importedDraft.name || "")}" />
                  </div>
                  <div class="form-field">
                    <label>Цена (€)</label>
                    <input name="priceEur" type="number" step="0.01" class="blush-input" required value="${escapeHtml(importedDraft.price ?? "")}" />
                  </div>
                  <div class="form-field">
                    <label>Город / Бутик</label>
                    <input name="origin" class="blush-input" value="${escapeHtml(importedDraft.origin || "Европа")}" />
                  </div>
                  <div class="form-field full">
                    <label>Фото (путь или URL)</label>
                    <input name="image" class="blush-input" value="${escapeHtml(importedDraft.image || "")}" />
                  </div>
                  <div class="form-field full">
                    <label>Описание</label>
                    <textarea name="description" class="blush-input" rows="3">${escapeHtml(importedDraft.description || "")}</textarea>
                  </div>
                  <div class="form-field full">
                    <button type="submit" class="btn-primary">Добавить импортированный товар в каталог</button>
                  </div>
                </form>
              `
              : `<p style="font-size: 13px; color: var(--black-muted);">Также вы всегда можете просто прислать мне ссылки прямо в чат — я сам соберу товары, цены и фото и добавлю их на сайт.</p>`
          }
        </div>
      </div>
    `;

    document.getElementById("run-import-btn")?.addEventListener("click", async () => {
      const url = document.getElementById("import-url-input").value.trim();
      if (!url) {
        window.AppStore.showToast("Вставьте ссылку на товар");
        return;
      }
      if (!serverOnline) {
        window.AppStore.showToast("Запустите python3 server.py для импорта по URL");
        return;
      }
      const btn = document.getElementById("run-import-btn");
      btn.disabled = true;
      btn.textContent = "Загрузка...";
      try {
        const res = await fetch("/api/import-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, downloadImage: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Ошибка импорта");
        importedDraft = data.product;
        window.AppStore.showToast("Данные товара получены");
        renderAdminBody();
      } catch (err) {
        window.AppStore.showToast(err.message);
        btn.disabled = false;
        btn.textContent = "Загрузить с сайта";
      }
    });

    document.getElementById("save-imported-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const next = cloneCatalog();
      const section = fd.get("section");
      let brandId = fd.get("brandId");

      if (brandId === "__new__") {
        const brandName = (importedDraft?.brandName || "European Brand").trim();
        brandId = `${slugify(brandName)}-${section}`;
        if (!next.brands.some((b) => b.id === brandId)) {
          next.brands.push({
            id: brandId,
            name: brandName,
            section,
            country: "Европа",
            tagline: "Официальный бутик в Европе",
          });
        }
      }

      next.products.unshift({
        id: `prod-${slugify(fd.get("name"))}-${Date.now().toString().slice(-4)}`,
        section,
        brandId,
        name: String(fd.get("name") || "").trim(),
        priceEur: Number(fd.get("priceEur")) || 0,
        origin: String(fd.get("origin") || "Европа").trim(),
        availability: "in_stock",
        sizes: section === "clothing" ? ["XS", "S", "M", "L"] : ["Стандарт"],
        image: String(fd.get("image") || "assets/images/prod-coat.jpg").trim(),
        sourceUrl: importedDraft?.sourceUrl || "",
        description: String(fd.get("description") || "").trim(),
      });

      await window.AppStore.saveCatalog(next);
      importedDraft = null;
      window.AppStore.showToast("Товар добавлен в каталог!");
      activeAdminTab = "products";
      renderAdminBody();
    });
  }

  function renderBrandsTab(container) {
    const { catalog, escapeHtml } = window.AppStore;
    const brands = catalog.brands || [];
    const editingBrand = editingBrandId ? brands.find((b) => b.id === editingBrandId) : null;

    container.innerHTML = `
      <div class="admin-grid-2">
        <div class="admin-panel">
          <h3>${editingBrand ? "Редактировать бренд" : "Добавить бренд"}</h3>
          <form id="admin-brand-form" class="form-grid">
            <div class="form-field">
              <label>Раздел</label>
              <select name="section" class="blush-input">
                <option value="clothing" ${editingBrand?.section !== "cosmetics" ? "selected" : ""}>Одежда</option>
                <option value="cosmetics" ${editingBrand?.section === "cosmetics" ? "selected" : ""}>Косметика</option>
              </select>
            </div>
            <div class="form-field">
              <label>Страна / город</label>
              <input name="country" class="blush-input" value="${escapeHtml(editingBrand?.country || "Франция · Париж")}" />
            </div>
            <div class="form-field full">
              <label>Название бренда</label>
              <input name="name" class="blush-input" required value="${escapeHtml(editingBrand?.name || "")}" placeholder="Например: Miu Miu" />
            </div>
            <div class="form-field full">
              <label>Короткое описание</label>
              <input name="tagline" class="blush-input" value="${escapeHtml(editingBrand?.tagline || "")}" placeholder="Например: Игривая парижская классика" />
            </div>
            <div class="form-field full" style="display: flex; flex-direction: row; gap: 10px;">
              <button type="submit" class="btn-primary">${editingBrand ? "Сохранить бренд" : "Добавить бренд"}</button>
              ${editingBrand ? `<button type="button" class="btn-outline" id="cancel-edit-brand">Отмена</button>` : ""}
            </div>
          </form>
        </div>

        <div class="admin-panel">
          <h3>Бренды (${brands.length})</h3>
          <div class="admin-list">
            ${brands
              .map(
                (b) => `
                  <div class="admin-row-card" style="grid-template-columns: 1fr auto;">
                    <div>
                      <div style="font-size: 11px; color: var(--black); text-transform: uppercase;">
                        ${b.section === "clothing" ? "Одежда" : "Косметика"} · ${escapeHtml(b.country || "Европа")}
                      </div>
                      <div style="font-family: var(--font-main); font-size: 16px; font-weight: 600;">${escapeHtml(b.name)}</div>
                      <div style="font-size: 12px; color: var(--black-muted);">${escapeHtml(b.tagline || "")}</div>
                    </div>
                    <div class="admin-row-actions">
                      <button type="button" class="btn-outline" style="padding: 6px 12px; font-size: 12px;" data-edit-brand="${escapeHtml(b.id)}">Изм.</button>
                      <button type="button" class="btn-danger" data-del-brand="${escapeHtml(b.id)}">Удалить</button>
                    </div>
                  </div>
                `
              )
              .join("")}
          </div>
        </div>
      </div>
    `;

    document.getElementById("cancel-edit-brand")?.addEventListener("click", () => {
      editingBrandId = null;
      renderAdminBody();
    });

    document.getElementById("admin-brand-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const next = cloneCatalog();
      const brand = {
        id: editingBrandId || `${slugify(fd.get("name"))}-${Date.now().toString().slice(-3)}`,
        name: String(fd.get("name") || "").trim(),
        section: fd.get("section"),
        country: String(fd.get("country") || "Европа").trim(),
        tagline: String(fd.get("tagline") || "").trim(),
      };
      if (editingBrandId) {
        const idx = next.brands.findIndex((b) => b.id === editingBrandId);
        if (idx !== -1) next.brands[idx] = brand;
      } else {
        next.brands.push(brand);
      }
      await window.AppStore.saveCatalog(next);
      editingBrandId = null;
      window.AppStore.showToast("Бренд сохранён");
      renderAdminBody();
    });

    container.querySelectorAll("[data-edit-brand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        editingBrandId = btn.dataset.editBrand;
        renderAdminBody();
      });
    });

    container.querySelectorAll("[data-del-brand]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = cloneCatalog();
        next.brands = next.brands.filter((b) => b.id !== btn.dataset.delBrand);
        await window.AppStore.saveCatalog(next);
        window.AppStore.showToast("Бренд удалён");
        renderAdminBody();
      });
    });
  }

  function renderSettingsTab(container) {
    const { catalog, escapeHtml } = window.AppStore;
    const s = catalog.settings || {};

    container.innerHTML = `
      <div class="admin-panel" style="max-width: 860px;">
        <h3>Настройки сайта, курса и фото-кнопок</h3>
        <form id="admin-settings-form" class="form-grid">
          <div class="form-field">
            <label>Название сайта</label>
            <input name="siteName" class="blush-input" value="${escapeHtml(s.siteName || "")}" />
          </div>
          <div class="form-field">
            <label>Подзаголовок логотипа</label>
            <input name="tagline" class="blush-input" value="${escapeHtml(s.tagline || "")}" />
          </div>
          <div class="form-field full">
            <label>Заголовок на главной</label>
            <input name="heroTitle" class="blush-input" value="${escapeHtml(s.heroTitle || "")}" />
          </div>
          <div class="form-field full">
            <label>Подзаголовок на главной</label>
            <input name="heroSubtitle" class="blush-input" value="${escapeHtml(s.heroSubtitle || "")}" />
          </div>
          <div class="form-field">
            <label>Курс EUR → RUB (₽)</label>
            <input name="eurToRub" type="number" step="0.1" class="blush-input" value="${escapeHtml(s.eurToRub ?? 110)}" />
          </div>
          <div class="form-field">
            <label>Комиссия байера (%)</label>
            <input name="buyerFeePercent" type="number" step="0.5" class="blush-input" value="${escapeHtml(s.buyerFeePercent ?? 0)}" />
          </div>
          <div class="form-field">
            <label>Минимальный заказ (€)</label>
            <input name="minOrderEur" type="number" step="1" class="blush-input" value="${escapeHtml(s.minOrderEur ?? 50)}" />
          </div>
          <div class="form-field">
            <label>Доставка (₽ / кг)</label>
            <input name="shippingPerKgRub" type="number" step="10" class="blush-input" value="${escapeHtml(s.shippingPerKgRub ?? 560)}" />
          </div>
          <div class="form-field">
            <label>Telegram байера (без @)</label>
            <input name="telegramHandle" class="blush-input" value="${escapeHtml(s.telegramHandle || "")}" />
          </div>
          <div class="form-field">
            <label>Telegram Bot Token (для авто-отправки)</label>
            <input name="telegramBotToken" class="blush-input" value="${escapeHtml(s.telegramBotToken || "")}" placeholder="123456:ABC-DEF..." />
          </div>
          <div class="form-field">
            <label>Telegram Chat ID (кому приходят заказы)</label>
            <input name="telegramChatId" class="blush-input" value="${escapeHtml(s.telegramChatId || "")}" placeholder="123456789" />
          </div>
          <div class="form-field">
            <label>Верхняя строка доставки</label>
            <input name="deliveryNote" class="blush-input" value="${escapeHtml(s.deliveryNote || "")}" />
          </div>

          <div class="form-field">
            <label>Заголовок фото-кнопки 1</label>
            <input name="clothingButtonTitle" class="blush-input" value="${escapeHtml(s.clothingButtonTitle || "Одежда")}" />
          </div>
          <div class="form-field">
            <label>Фото для кнопки «Одежда»</label>
            <input name="clothingButtonImage" id="set-img-clothing" class="blush-input" value="${escapeHtml(s.clothingButtonImage || "")}" />
            <input type="file" id="upload-hero-clothing" accept="image/*" style="font-size: 12px; margin-top: 4px;" />
          </div>

          <div class="form-field">
            <label>Заголовок фото-кнопки 2</label>
            <input name="cosmeticsButtonTitle" class="blush-input" value="${escapeHtml(s.cosmeticsButtonTitle || "Косметика")}" />
          </div>
          <div class="form-field">
            <label>Фото для кнопки «Косметика»</label>
            <input name="cosmeticsButtonImage" id="set-img-cosmetics" class="blush-input" value="${escapeHtml(s.cosmeticsButtonImage || "")}" />
            <input type="file" id="upload-hero-cosmetics" accept="image/*" style="font-size: 12px; margin-top: 4px;" />
          </div>

          <div class="form-field full" style="display: flex; flex-direction: row; flex-wrap: wrap; gap: 10px; margin-top: 6px;">
            <button type="submit" class="btn-primary">Сохранить настройки</button>
            <button type="button" class="btn-outline" id="export-json-btn">Скачать catalog.json</button>
            <label class="btn-outline" style="cursor: pointer;">
              Загрузить catalog.json
              <input type="file" id="import-json-file" accept=".json,application/json" style="display: none;" />
            </label>
          </div>
        </form>
      </div>
    `;

    document.getElementById("upload-hero-clothing")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const path = await window.AppStore.uploadImageFile(file);
      document.getElementById("set-img-clothing").value = path;
      window.AppStore.showToast("Фото раздела «Одежда» обновлено");
    });

    document.getElementById("upload-hero-cosmetics")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const path = await window.AppStore.uploadImageFile(file);
      document.getElementById("set-img-cosmetics").value = path;
      window.AppStore.showToast("Фото раздела «Косметика» обновлено");
    });

    document.getElementById("admin-settings-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const next = cloneCatalog();
      next.settings = {
        ...next.settings,
        siteName: String(fd.get("siteName") || "").trim(),
        tagline: String(fd.get("tagline") || "").trim(),
        heroTitle: String(fd.get("heroTitle") || "").trim(),
        heroSubtitle: String(fd.get("heroSubtitle") || "").trim(),
        eurToRub: Number(fd.get("eurToRub")) || 110,
        buyerFeePercent: Number(fd.get("buyerFeePercent")) || 0,
        minOrderEur: Number(fd.get("minOrderEur")) || 50,
        shippingPerKgRub: Number(fd.get("shippingPerKgRub")) || 560,
        telegramHandle: String(fd.get("telegramHandle") || "").replace(/^@/, "").trim(),
        telegramBotToken: String(fd.get("telegramBotToken") || "").trim(),
        telegramChatId: String(fd.get("telegramChatId") || "").trim(),
        deliveryNote: String(fd.get("deliveryNote") || "").trim(),
        clothingButtonTitle: String(fd.get("clothingButtonTitle") || "Одежда").trim(),
        clothingButtonImage: String(fd.get("clothingButtonImage") || "").trim(),
        cosmeticsButtonTitle: String(fd.get("cosmeticsButtonTitle") || "Косметика").trim(),
        cosmeticsButtonImage: String(fd.get("cosmeticsButtonImage") || "").trim(),
      };
      await window.AppStore.saveCatalog(next);
      window.AppStore.showToast("Настройки сохранены");
    });

    document.getElementById("export-json-btn")?.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(window.AppStore.state.catalog, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "catalog.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("import-json-file")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed.products || !parsed.brands) throw new Error("Неверный формат catalog.json");
        await window.AppStore.saveCatalog(parsed);
        window.AppStore.showToast("Каталог импортирован");
        renderAdminBody();
      } catch (err) {
        window.AppStore.showToast(err.message);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("open-admin-btn")?.addEventListener("click", openAdminModal);
    document.getElementById("footer-admin-btn")?.addEventListener("click", openAdminModal);
    document.getElementById("close-admin-btn")?.addEventListener("click", closeAdminModal);
    document.getElementById("admin-modal")?.addEventListener("click", (e) => {
      if (e.target.id === "admin-modal") closeAdminModal();
    });
    document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeAdminTab = btn.dataset.adminTab;
        renderAdminBody();
      });
    });
  });
})();

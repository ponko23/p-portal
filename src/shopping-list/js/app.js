import {
  createItem,
  exportBackup,
  listItems,
  parseBackup,
  recordConsumption,
  recordPurchase,
  replaceDatabase,
} from "./opfs-store.js";

/** @typedef {"all" | Category} CategoryFilter */

/**
 * IDで要素を取得し、指定したHTML要素型であることを確認します。
 *
 * @template {typeof HTMLElement} T
 * @param {string} id
 * @param {T} elementType
 * @returns {InstanceType<T>}
 */
function getElement(id, elementType) {
  const element = document.getElementById(id);
  if (!(element instanceof elementType)) {
    throw new Error(`画面要素 #${id} を取得できません。`);
  }
  return /** @type {InstanceType<T>} */ (element);
}

/**
 * 捕捉した値からエラーメッセージを取得します。
 *
 * @param {unknown} error
 * @param {string} fallback
 * @returns {string}
 */
function getErrorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}

/**
 * 対応している商品カテゴリか確認します。
 *
 * @param {unknown} value
 * @returns {value is Category}
 */
function isCategory(value) {
  return value === "usual" || value === "considering" || value === "temporary";
}

const itemContainer = getElement("items", HTMLElement);
const searchInput = getElement("search", HTMLInputElement);
const exportButton = getElement("export-backup", HTMLButtonElement);
const importButton = getElement("import-backup", HTMLButtonElement);
const helpToggle = getElement("help-toggle", HTMLButtonElement);
const helpPanel = getElement("help-panel", HTMLElement);
const backupFileInput = getElement("backup-file", HTMLInputElement);
const quickAddForm = getElement("quick-add-form", HTMLFormElement);
const quickAddTitle = getElement("quick-add-title", HTMLInputElement);
const categoryButtons = [...document.querySelectorAll("[data-category-filter]")].map((element) => {
  if (!(element instanceof HTMLButtonElement)) {
    throw new Error("カテゴリフィルターボタンを取得できません。");
  }
  return element;
});
/** @type {Record<Category, string>} */
const categoryLabels = {
  usual: "いつもの",
  considering: "あとで検討",
  temporary: "今回だけ",
};

/** @type {ShoppingItem[]} */
let items = [];
/** @type {CategoryFilter} */
let selectedCategory = "all";
/** @type {HTMLElement | null} */
let errorNotice = null;

/**
 * 保存URLのホスト名を返します。URLがない場合は空文字列を返します。
 *
 * @param {string} url
 * @returns {string}
 */
function getSiteName(url) {
  if (!url) {
    return "";
  }

  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/**
 * 一覧表示用の商品名を選びます。旧データに備えて代替名も返します。
 *
 * @param {ShoppingItem} item
 * @returns {string}
 */
function getDisplayTitle(item) {
  return item.title || getSiteName(item.url) || "名称未設定";
}

/**
 * 円単位の価格を日本円の形式で表示します。
 *
 * @param {number} priceYen
 * @returns {string}
 */
function formatPrice(priceYen) {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(priceYen);
}

/**
 * 小数の在庫数を、不要な末尾のゼロを付けずに表示します。
 *
 * @param {number} quantity
 * @returns {string}
 */
function formatQuantity(quantity) {
  return new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 3 }).format(quantity);
}

/**
 * 今日の日付をdate入力用の形式で返します。
 *
 * @returns {string}
 */
function getTodayDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * いつもの以外の商品は、購入履歴があれば購入済みと判定します。
 *
 * @param {ShoppingItem} item
 * @returns {boolean}
 */
function isPurchased(item) {
  return item.category !== "usual" && item.purchases.length > 0;
}

/**
 * 保存データをテキストとして設定し、商品カードを作成します。
 *
 * @param {ShoppingItem} item
 * @returns {HTMLElement}
 */
function createCard(item) {
  const card = document.createElement("article");
  card.className = "item-card";

  const category = document.createElement("span");
  category.className = "category-badge";
  category.dataset.category = item.category;
  category.textContent = categoryLabels[item.category];

  const heading = document.createElement("h2");
  const titleLink = document.createElement("a");
  titleLink.href = `./items/edit.html?id=${encodeURIComponent(item.id)}`;
  titleLink.textContent = getDisplayTitle(item);
  heading.append(titleLink);
  card.append(heading);

  const siteName = getSiteName(item.url);
  if (siteName) {
    const site = document.createElement("span");
    site.className = "item-site";
    site.textContent = siteName;
    card.append(site);
  }

  const tagList = document.createElement("div");
  tagList.className = "tag-list";
  tagList.append(category);
  for (const tagText of item.tags) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = tagText;
    tagList.append(tag);
  }
  card.append(tagList);

  if (item.priceYen !== null) {
    const price = document.createElement("p");
    price.className = "item-price";
    price.textContent = formatPrice(item.priceYen);
    card.append(price);

    if (item.priceCheckedAt) {
      const date = document.createElement("p");
      date.className = "item-meta";
      date.textContent = `価格確認: ${new Date(item.priceCheckedAt).toLocaleDateString("ja-JP")}`;
      card.append(date);
    }
  }

  const footer = document.createElement("div");
  footer.className = "item-card-footer";
  const actions = document.createElement("div");
  actions.className = "item-card-actions";
  if (item.category === "usual") {
    const stock = document.createElement("p");
    stock.className = "item-meta";
    stock.textContent = item.currentStock === null
      ? "在庫: 未設定"
      : `在庫: ${formatQuantity(item.currentStock)} ${item.stockUnit}`;
    card.append(stock);

    const consumeButton = document.createElement("button");
    consumeButton.className = "button button-secondary";
    consumeButton.type = "button";
    consumeButton.textContent = `${formatQuantity(item.consumptionQuantity)} ${item.stockUnit}を消費`;
    consumeButton.addEventListener("click", async () => {
      clearError();
      try {
        const updated = await recordConsumption(item.id, {
          date: getTodayDate(),
          quantity: String(item.consumptionQuantity),
        });
        items = items.map((savedItem) => savedItem.id === updated.id ? updated : savedItem);
        renderItems();
      } catch (error) {
        showError(error);
      }
    });
    actions.append(consumeButton);
  }

  if (item.category === "usual" || !isPurchased(item)) {
    const purchaseButton = document.createElement("button");
    purchaseButton.className = "button button-secondary";
    purchaseButton.type = "button";
    purchaseButton.textContent = "購入を記録";
    purchaseButton.addEventListener("click", async () => {
      clearError();
      try {
        const updated = await recordPurchase(item.id, {
          date: getTodayDate(),
          quantity: "1",
          priceYen: "",
          store: "",
        });
        items = items.map((savedItem) => savedItem.id === updated.id ? updated : savedItem);
        renderItems();
      } catch (error) {
        showError(error);
      }
    });
    actions.append(purchaseButton);
  }

  const editLink = document.createElement("a");
  editLink.className = "text-link";
  editLink.href = `./items/edit.html?id=${encodeURIComponent(item.id)}`;
  editLink.textContent = "詳細・編集";
  if (actions.childElementCount > 0) {
    footer.append(actions);
  }
  footer.append(editLink);
  card.append(footer);

  return card;
}

/**
 * カテゴリと検索条件で商品を絞り込み、一覧を再描画します。
 *
 * @returns {void}
 */
function renderItems() {
  const searchTerm = searchInput.value.trim().toLocaleLowerCase("ja");
  const visibleItems = items.filter((item) => {
    const matchesCategory = selectedCategory === "all" || item.category === selectedCategory;
    const matchesPurchaseState = selectedCategory !== "all" || !isPurchased(item);
    const searchableText = [
      item.title,
      getSiteName(item.url),
      ...item.tags,
      item.memo,
    ].join(" ").toLocaleLowerCase("ja");
    return matchesCategory && matchesPurchaseState && searchableText.includes(searchTerm);
  });

  itemContainer.replaceChildren();

  if (visibleItems.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = items.length === 0
      ? "まだ商品がありません。商品名だけで追加するか、「詳しく入力」から登録できます。"
      : "条件に一致する商品はありません。";
    itemContainer.append(empty);
    return;
  }

  visibleItems
    .sort((left, right) => {
      if (selectedCategory !== "all" && isPurchased(left) !== isPurchased(right)) {
        return isPurchased(left) ? 1 : -1;
      }
      return right.updatedAt.localeCompare(left.updatedAt);
    })
    .forEach((item) => itemContainer.append(createCard(item)));
}

/**
 * 商品一覧の上に操作エラーを表示します。
 *
 * @param {unknown} error
 * @returns {void}
 */
function showError(error) {
  errorNotice?.remove();
  errorNotice = document.createElement("p");
  errorNotice.className = "status status-error";
  errorNotice.setAttribute("role", "alert");
  errorNotice.textContent = getErrorMessage(error, "処理に失敗しました。");
  itemContainer.before(errorNotice);
}

/**
 * 表示中の操作エラーを取り除きます。
 *
 * @returns {void}
 */
function clearError() {
  errorNotice?.remove();
  errorNotice = null;
}

/**
 * カテゴリフィルターを選択し、各ボタンの状態を同期します。
 *
 * @param {CategoryFilter} category
 * @returns {void}
 */
function selectCategoryFilter(category) {
  selectedCategory = category;
  for (const button of categoryButtons) {
    const isSelected = button.dataset.categoryFilter === category;
    button.classList.toggle("is-active", isSelected);
    button.setAttribute("aria-pressed", String(isSelected));
  }
}

quickAddForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearError();
  const title = quickAddTitle.value.trim();
  if (!title) {
    quickAddTitle.value = "";
    quickAddTitle.focus();
    return;
  }

  try {
    const item = await createItem({
      url: "",
      title,
      category: "temporary",
      tags: [],
      priceYen: "",
      memo: "",
      stockUnit: "個",
      consumptionQuantity: "1",
    });
    items.push(item);
    searchInput.value = "";
    quickAddTitle.value = "";
    selectCategoryFilter("all");
    renderItems();
    quickAddTitle.focus();
  } catch (error) {
    showError(error);
  }
});

exportButton.addEventListener("click", async () => {
  clearError();

  try {
    const backup = await exportBackup();
    const blob = new Blob([backup], { type: "application/json" });
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `shopping-list-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  } catch (error) {
    showError(error);
  }
});

importButton.addEventListener("click", () => backupFileInput.click());

helpToggle.addEventListener("click", () => {
  const isOpening = helpPanel.hidden;
  helpPanel.hidden = !isOpening;
  helpToggle.setAttribute("aria-expanded", String(isOpening));
  helpToggle.setAttribute("aria-label", isOpening ? "使い方を閉じる" : "使い方を開く");
  helpToggle.title = isOpening ? "使い方を閉じる" : "使い方を開く";
});

backupFileInput.addEventListener("change", async () => {
  const file = backupFileInput.files?.[0];
  if (!file) {
    return;
  }

  clearError();

  try {
    const backup = parseBackup(await file.text());
    const accepted = window.confirm(
      `${backup.items.length}件のデータを読み込み、現在の保存データをすべて置き換えます。続行しますか？`,
    );

    if (!accepted) {
      return;
    }

    await replaceDatabase(backup);
    items = await listItems();
    searchInput.value = "";
    selectCategoryFilter("all");
    renderItems();
  } catch (error) {
    showError(error);
  } finally {
    backupFileInput.value = "";
  }
});

for (const button of categoryButtons) {
  button.addEventListener("click", () => {
    const categoryFilter = button.dataset.categoryFilter;
    if (categoryFilter === "all") {
      selectCategoryFilter("all");
    } else if (isCategory(categoryFilter)) {
      selectCategoryFilter(categoryFilter);
    } else {
      showError(new Error("カテゴリフィルターの指定が正しくありません。"));
      return;
    }

    renderItems();
  });
}

searchInput.addEventListener("input", renderItems);

try {
  items = await listItems();
  renderItems();
} catch (error) {
  showError(error);
}

import "../../common/components/link-button.js";
import "../../common/components/help-content.js";
import "../../common/components/help-toggle.js";
import { IntegerStepperElement } from "../../common/components/integer-stepper.js";
import { setHelpVisibility } from "../../common/help-state.js";
import {
  createItem,
  exportBackup,
  listItems,
  parseBackup,
  recordConsumption,
  recordPurchase,
  replaceDatabase,
} from "./opfs-store.js";
import {
  formatQuantity,
  getElement,
  getErrorMessage,
  getTodayDate,
} from "../../common/ui-utils.js";

/** @typedef {"all" | Category} CategoryFilter */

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
const HIDDEN_HELP_IDS_STORAGE_KEY = "p-portal.shopping-list.hidden-help-ids";
/** @type {Set<string>} */
const hiddenHelpIds = new Set();

/** @type {ShoppingItem[]} */
let items = [];
/** @type {CategoryFilter} */
let selectedCategory = "all";
/** @type {HTMLElement | null} */
let errorNotice = null;
/** @type {Map<string, string>} */
const cardQuantities = new Map();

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
  if (item.url) {
    const linkButton = document.createElement("link-button");
    linkButton.className = "item-card-link-button";
    linkButton.setAttribute("href", item.url);
    linkButton.setAttribute("label", "開く");
    card.append(linkButton);
  }
  card.append(heading);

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

  const footer = document.createElement("div");
  footer.className = "item-card-footer";
  if (item.priceYen !== null) {
    const price = document.createElement("p");
    price.className = "item-price";
    price.textContent = formatPrice(item.priceYen);
    footer.append(price);
  }

  const actions = document.createElement("div");
  actions.className = "item-card-actions";
  const quantityStepper = document.createElement("integer-stepper");
  if (!(quantityStepper instanceof IntegerStepperElement)) {
    throw new Error("数量ステッパーを作成できません。");
  }
  quantityStepper.setAttribute("value", cardQuantities.get(item.id) ?? "1");
  quantityStepper.setAttribute("min", "1");
  quantityStepper.setAttribute("step", "1");
  quantityStepper.setAttribute("label", `${getDisplayTitle(item)}の数量`);
  if (item.category === "usual" || !isPurchased(item)) {
    actions.append(quantityStepper);
  }

  if (item.category === "usual") {
    const stockRow = document.createElement("div");
    stockRow.className = "item-card-stock-row";
    const stock = document.createElement("p");
    stock.className = "item-card-stock";
    stock.textContent = item.currentStock === null
      ? "在庫：未設定"
      : `在庫：${formatQuantity(item.currentStock)}${item.stockUnit}`;
    stockRow.append(stock);

    const consumeButton = document.createElement("button");
    consumeButton.className = "button button-secondary";
    consumeButton.type = "button";
    consumeButton.textContent = "消費";
    consumeButton.addEventListener("click", async () => {
      if (!quantityStepper.commit()) {
        return;
      }
      cardQuantities.set(item.id, quantityStepper.value);
      clearError();
      try {
        const updated = await recordConsumption(item.id, {
          date: getTodayDate(),
          quantity: quantityStepper.value,
        });
        items = items.map((savedItem) => savedItem.id === updated.id ? updated : savedItem);
        renderItems();
      } catch (error) {
        showError(error);
      }
    });
    actions.append(consumeButton);
    card.append(stockRow);
  }

  if (item.category === "usual" || !isPurchased(item)) {
    const purchaseButton = document.createElement("button");
    purchaseButton.className = "button button-secondary";
    purchaseButton.type = "button";
    purchaseButton.textContent = "購入";
    purchaseButton.addEventListener("click", async () => {
      if (!quantityStepper.commit()) {
        return;
      }
      cardQuantities.set(item.id, quantityStepper.value);
      clearError();
      try {
        const updated = await recordPurchase(item.id, {
          date: getTodayDate(),
          quantity: quantityStepper.value,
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

  if (actions.childElementCount > 0) {
    footer.append(actions);
  }
  if (footer.childElementCount > 0) {
    card.append(footer);
  }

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
 * @typedef {object} HelpVisibilityChangeDetail
 * @property {string} helpId ヘルプ項目のID
 * @property {boolean} visible 変更後の表示状態
 */

/**
 * help-toggleが発行した表示変更イベントか確認します。
 *
 * @param {Event} event
 * @returns {event is CustomEvent<HelpVisibilityChangeDetail>}
 */
function isHelpVisibilityChangeEvent(event) {
  if (!(event instanceof CustomEvent)) {
    return false;
  }

  const detail = event.detail;
  return typeof detail === "object"
    && detail !== null
    && !Array.isArray(detail)
    && typeof detail.helpId === "string"
    && detail.helpId.length > 0
    && detail.helpId === detail.helpId.trim()
    && typeof detail.visible === "boolean";
}

/**
 * 非表示にしたヘルプIDの配列か確認します。
 *
 * @param {unknown} value
 * @returns {value is string[]}
 */
function isHiddenHelpIdArray(value) {
  return Array.isArray(value) && value.every((helpId) => (
    typeof helpId === "string"
    && helpId.length > 0
    && helpId === helpId.trim()
  ));
}

/**
 * 保存済みの非表示ヘルプIDを読み込みます。
 *
 * @returns {string[]}
 */
function loadHiddenHelpIds() {
  const savedSettings = localStorage.getItem(HIDDEN_HELP_IDS_STORAGE_KEY);
  if (savedSettings === null) {
    return [];
  }

  /** @type {unknown} */
  let parsedSettings;
  try {
    parsedSettings = JSON.parse(savedSettings);
  } catch {
    throw new Error("保存されたヘルプ設定をJSONとして読み込めません。");
  }

  if (!isHiddenHelpIdArray(parsedSettings)) {
    throw new Error("保存されたヘルプ設定の形式が正しくありません。");
  }

  return [...new Set(parsedSettings)];
}

/**
 * ヘルプの表示変更をアプリの設定に保存します。
 *
 * @param {Event} event
 * @returns {void}
 */
function handleHelpVisibilityChange(event) {
  if (!isHelpVisibilityChangeEvent(event)) {
    showError(new Error("ヘルプの表示変更イベントが正しくありません。"));
    return;
  }

  clearError();
  const { helpId, visible } = event.detail;
  const wasHidden = hiddenHelpIds.has(helpId);
  if (visible) {
    hiddenHelpIds.delete(helpId);
  } else {
    hiddenHelpIds.add(helpId);
  }

  try {
    localStorage.setItem(HIDDEN_HELP_IDS_STORAGE_KEY, JSON.stringify([...hiddenHelpIds]));
  } catch (error) {
    if (wasHidden) {
      hiddenHelpIds.add(helpId);
    } else {
      hiddenHelpIds.delete(helpId);
    }
    setHelpVisibility(helpId, !wasHidden);
    showError(error);
  }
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

document.addEventListener("help-visibility-change", handleHelpVisibilityChange);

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
  for (const helpId of loadHiddenHelpIds()) {
    hiddenHelpIds.add(helpId);
    setHelpVisibility(helpId, false);
  }
} catch (error) {
  showError(error);
}

try {
  items = await listItems();
  renderItems();
} catch (error) {
  showError(error);
}

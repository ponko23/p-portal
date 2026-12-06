import {
  createItem,
  deleteConsumption,
  deleteItem,
  deletePurchase,
  listItems,
  recordConsumption,
  recordPurchase,
  recordStockAdjustment,
  updateConsumption,
  updateItem,
  updatePurchase,
} from "./opfs-store.js";
import "../../common/components/link-button.js";
import { IntegerStepperElement } from "../../common/components/integer-stepper.js";
import {
  formatQuantity,
  getElement,
  getErrorMessage,
  getTodayDate,
} from "../../common/ui-utils.js";

const form = getElement("item-form", HTMLFormElement);
const status = getElement("status", HTMLParagraphElement);
const pageError = getElement("page-error", HTMLParagraphElement);
const pageTitle = getElement("page-title", HTMLHeadingElement);
const pageDescription = getElement("page-description", HTMLParagraphElement);
const saveButton = getElement("save-item", HTMLButtonElement);
const priceDate = getElement("price-date", HTMLParagraphElement);
const urlLinkButton = getElement("url-link-button", HTMLElement);
const deleteButton = getElement("delete-item", HTMLButtonElement);
const tagsInput = getElement("tags", HTMLInputElement);
const tagSuggestions = getElement("tag-suggestions", HTMLDivElement);
const tagSuggestionList = getElement("tag-suggestion-list", HTMLDivElement);
const urlInput = getElement("url", HTMLInputElement);
const titleInput = getElement("title", HTMLInputElement);
const categoryInput = getElement("category", HTMLSelectElement);
const priceInput = getElement("price-yen", HTMLInputElement);
const memoInput = getElement("memo", HTMLTextAreaElement);
const stockFields = getElement("stock-fields", HTMLDivElement);
const stockUnitInput = getElement("stock-unit", HTMLInputElement);
const consumptionQuantityInput = getElement("consumption-quantity", IntegerStepperElement);
const historySection = getElement("history-section", HTMLElement);
const purchaseHistory = getElement("purchase-history", HTMLDivElement);
const purchaseEventForm = getElement("purchase-event-form", HTMLFormElement);
const purchaseDateInput = getElement("purchase-date", HTMLInputElement);
const purchaseQuantityInput = getElement("purchase-quantity", IntegerStepperElement);
const purchasePriceInput = getElement("purchase-price", HTMLInputElement);
const purchaseStoreInput = getElement("purchase-store", HTMLInputElement);
const inventorySection = getElement("inventory-section", HTMLElement);
const currentStock = getElement("current-stock", HTMLParagraphElement);
const stockAdjustForm = getElement("stock-adjust-form", HTMLFormElement);
const stockAdjustDateInput = getElement("stock-adjust-date", HTMLInputElement);
const stockAdjustQuantityInput = getElement("stock-adjust-quantity", IntegerStepperElement);
const consumptionEventForm = getElement("consumption-event-form", HTMLFormElement);
const consumptionDateInput = getElement("consumption-date", HTMLInputElement);
const consumptionEventQuantityInput = getElement("consumption-event-quantity", IntegerStepperElement);
const consumptionUnit = getElement("consumption-unit", HTMLSpanElement);
const consumptionHistory = getElement("consumption-history", HTMLDivElement);
const stockAdjustmentHistory = getElement("stock-adjustment-history", HTMLDivElement);
const historyError = getElement("history-error", HTMLParagraphElement);
const searchParams = new URL(window.location.href).searchParams;
const itemId = searchParams.get("id");
const hasItemId = searchParams.has("id");
/** @type {ShoppingItem[]} */
let savedItems = [];
/** @type {string[]} */
let knownTags = [];
let stockAdjustmentQuantityEntered = false;

/**
 * 消費記録の期間から、在庫が何日分あるかを推定します。
 *
 * @param {ShoppingItem} item
 * @returns {string}
 */
function getUsageEstimate(item) {
  const records = [...item.consumptions].sort((left, right) => left.date.localeCompare(right.date));
  const firstDate = records[0]?.date;
  const lastDate = records.at(-1)?.date;
  if (!firstDate || !lastDate || firstDate === lastDate) {
    return "消費日が複数日に記録されると、平均消費量から目安を表示します。";
  }

  const spanDays = Math.floor(
    (Date.parse(`${lastDate}T00:00:00Z`) - Date.parse(`${firstDate}T00:00:00Z`)) / 86_400_000,
  ) + 1;
  const averagePerDay = records.reduce((total, record) => total + record.quantity, 0) / spanDays;
  const averageText = `平均消費量は約${formatQuantity(averagePerDay)}${item.stockUnit}/日です。`;

  if (item.currentStock === null) {
    return `${averageText}在庫数を設定すると、残り日数の目安を表示します。`;
  }
  if (item.currentStock <= 0) {
    return `${averageText}在庫がありません。補充を検討してください。`;
  }

  const remainingDays = Math.ceil(item.currentStock / averagePerDay);
  return `${averageText}現在庫は約${remainingDays}日分です。`;
}

/**
 * 編集可能な履歴用の日付または数値入力欄を作成します。
 *
 * @param {string} label
 * @param {"date" | "number" | "text"} type
 * @param {string | number} value
 * @param {string} [min]
 * @param {string} [step]
 * @param {boolean} [required]
 * @returns {{container: HTMLLabelElement, input: HTMLInputElement}}
 */
function createHistoryField(label, type, value, min, step, required = true) {
  const container = document.createElement("label");
  container.className = "field";
  const caption = document.createElement("span");
  caption.textContent = label;
  const input = document.createElement("input");
  input.type = type;
  input.value = String(value);
  if (min !== undefined) {
    input.min = min;
  }
  if (step !== undefined) {
    input.step = step;
  }
  input.required = required;
  container.append(caption, input);
  return { container, input };
}

/**
 * 数量履歴用の整数ステッパーを作成します。
 *
 * @param {string} label
 * @param {number} value
 * @param {number} min
 * @returns {{container: HTMLLabelElement, stepper: IntegerStepperElement}}
 */
function createHistoryStepper(label, value, min) {
  const container = document.createElement("label");
  container.className = "field";
  const caption = document.createElement("span");
  caption.textContent = label;
  const stepper = document.createElement("integer-stepper");
  if (!(stepper instanceof IntegerStepperElement)) {
    throw new Error("数量ステッパーを作成できません。");
  }
  stepper.setAttribute("value", String(value));
  stepper.setAttribute("min", String(min));
  stepper.setAttribute("step", "1");
  stepper.setAttribute("label", label);
  container.append(caption, stepper);
  return { container, stepper };
}

/**
 * 商品フォームの編集値を読み取り、カテゴリを検証します。
 *
 * @returns {ItemInput}
 */
function readForm() {
  const category = categoryInput.value;
  if (category !== "usual" && category !== "considering" && category !== "temporary") {
    throw new Error("カテゴリを選択してください。");
  }

  return {
    url: urlInput.value,
    title: titleInput.value,
    category,
    tags: tagsInput.value.split(","),
    priceYen: priceInput.value,
    memo: memoInput.value,
    stockUnit: stockUnitInput.value,
    consumptionQuantity: consumptionQuantityInput.value,
  };
}

/**
 * 保存済み商品の情報をフォームと商品ページリンクに反映します。
 *
 * @param {ShoppingItem} item
 * @returns {void}
 */
function fillForm(item) {
  urlInput.value = item.url;
  titleInput.value = item.title;
  categoryInput.value = item.category;
  tagsInput.value = item.tags.join(", ");
  priceInput.value = String(item.priceYen ?? "");
  memoInput.value = item.memo;
  stockUnitInput.value = item.stockUnit;
  consumptionQuantityInput.value = String(item.consumptionQuantity);
  stockFields.hidden = item.category !== "usual";
  inventorySection.hidden = item.category !== "usual";
  historySection.hidden = false;
  purchaseDateInput.value = getTodayDate();
  purchaseQuantityInput.value = "1";
  purchasePriceInput.value = "";
  purchaseStoreInput.value = "";
  stockAdjustDateInput.value = getTodayDate();
  stockAdjustQuantityInput.value = "0";
  stockAdjustmentQuantityEntered = false;
  consumptionDateInput.value = getTodayDate();
  consumptionEventQuantityInput.value = "1";
  consumptionUnit.textContent = item.stockUnit;

  priceDate.textContent = item.priceCheckedAt
    ? `価格確認日: ${new Date(item.priceCheckedAt).toLocaleString("ja-JP")}`
    : "価格確認日は、価格を入力・変更した時点で記録されます。";

  if (item.url) {
    urlLinkButton.setAttribute("href", item.url);
  } else {
    urlLinkButton.removeAttribute("href");
  }
  renderHistory(item);
  renderTagSuggestions();
}

/**
 * 保存済み商品を画面状態に反映し、関連表示を更新します。
 *
 * @param {ShoppingItem} item
 * @returns {void}
 */
function applyUpdatedItem(item) {
  savedItems = savedItems.map((savedItem) => savedItem.id === item.id ? item : savedItem);
  fillForm(item);
  refreshKnownTags();
}

/**
 * 購入履歴を新しい順に編集可能な形で表示します。
 *
 * @param {ShoppingItem} item
 * @returns {void}
 */
function renderPurchaseHistory(item) {
  purchaseHistory.replaceChildren();
  const records = [...item.purchases].sort((left, right) => right.date.localeCompare(left.date));
  if (records.length === 0) {
    const empty = document.createElement("p");
    empty.className = "form-note";
    empty.textContent = "購入履歴はありません。";
    purchaseHistory.append(empty);
    return;
  }

  for (const record of records) {
    const entry = document.createElement("form");
    entry.className = "history-entry";
    const date = createHistoryField("購入日", "date", record.date);
    const quantity = createHistoryStepper("数量", record.quantity, 1);
    const price = createHistoryField("支払額（円）", "number", record.priceYen ?? "", "0", "1", false);
    const store = createHistoryField("購入店舗", "text", record.store, undefined, undefined, false);
    store.input.maxLength = 120;
    const actions = document.createElement("div");
    actions.className = "history-actions";
    const save = document.createElement("button");
    save.className = "button button-secondary";
    save.type = "submit";
    save.textContent = "保存";
    const remove = document.createElement("button");
    remove.className = "button button-danger";
    remove.type = "button";
    remove.textContent = "削除";
    actions.append(save, remove);
    entry.append(date.container, quantity.container, price.container, store.container, actions);

    entry.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!itemId || !quantity.stepper.commit()) {
        return;
      }
      clearHistoryError();
      try {
        const updated = await updatePurchase(itemId, record.id, {
          date: date.input.value,
          quantity: quantity.stepper.value,
          priceYen: price.input.value,
          store: store.input.value,
        });
        applyUpdatedItem(updated);
      } catch (error) {
        showHistoryError(error);
      }
    });

    remove.addEventListener("click", async () => {
      if (!itemId || !window.confirm("この購入履歴を削除しますか？")) {
        return;
      }
      clearHistoryError();
      try {
        applyUpdatedItem(await deletePurchase(itemId, record.id));
      } catch (error) {
        showHistoryError(error);
      }
    });
    purchaseHistory.append(entry);
  }
}

/**
 * 消費履歴を新しい順に編集可能な形で表示します。
 *
 * @param {ShoppingItem} item
 * @returns {void}
 */
function renderConsumptionHistory(item) {
  consumptionHistory.replaceChildren();
  const records = [...item.consumptions].sort((left, right) => right.date.localeCompare(left.date));
  if (records.length === 0) {
    const empty = document.createElement("p");
    empty.className = "form-note";
    empty.textContent = "消費履歴はありません。";
    consumptionHistory.append(empty);
    return;
  }

  for (const record of records) {
    const entry = document.createElement("form");
    entry.className = "history-entry";
    const date = createHistoryField("消費日", "date", record.date);
    const quantity = createHistoryStepper("数量", record.quantity, 1);
    const actions = document.createElement("div");
    actions.className = "history-actions";
    const save = document.createElement("button");
    save.className = "button button-secondary";
    save.type = "submit";
    save.textContent = "保存";
    const remove = document.createElement("button");
    remove.className = "button button-danger";
    remove.type = "button";
    remove.textContent = "削除";
    actions.append(save, remove);
    entry.append(date.container, quantity.container, actions);

    entry.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!itemId || !quantity.stepper.commit()) {
        return;
      }
      clearHistoryError();
      try {
        const updated = await updateConsumption(itemId, record.id, {
          date: date.input.value,
          quantity: quantity.stepper.value,
        });
        applyUpdatedItem(updated);
      } catch (error) {
        showHistoryError(error);
      }
    });

    remove.addEventListener("click", async () => {
      if (!itemId || !window.confirm("この消費履歴を削除しますか？")) {
        return;
      }
      clearHistoryError();
      try {
        applyUpdatedItem(await deleteConsumption(itemId, record.id));
      } catch (error) {
        showHistoryError(error);
      }
    });
    consumptionHistory.append(entry);
  }
}

/**
 * 在庫の増減記録を新しい順に表示します。
 *
 * @param {ShoppingItem} item
 * @returns {void}
 */
function renderStockAdjustmentHistory(item) {
  stockAdjustmentHistory.replaceChildren();
  const records = [...item.stockAdjustments].sort((left, right) => right.date.localeCompare(left.date));
  if (records.length === 0) {
    const empty = document.createElement("p");
    empty.className = "form-note";
    empty.textContent = "在庫調整履歴はありません。";
    stockAdjustmentHistory.append(empty);
    return;
  }

  for (const record of records) {
    const entry = document.createElement("p");
    entry.className = "history-entry";
    const sign = record.quantity > 0 ? "+" : "";
    const description = record.migrationBaseline ? "旧形式からの移行差分 " : "";
    const legacyCount = record.legacyCount === undefined
      ? ""
      : `（旧形式の実在庫数: ${formatQuantity(record.legacyCount)} ${item.stockUnit}）`;
    entry.textContent = `${record.date}: ${description}${sign}${formatQuantity(record.quantity)} ${item.stockUnit}${legacyCount}`;
    stockAdjustmentHistory.append(entry);
  }
}

/**
 * 商品の在庫・履歴表示をすべて更新します。
 *
 * @param {ShoppingItem} item
 * @returns {void}
 */
function renderHistory(item) {
  currentStock.textContent = item.currentStock === null
    ? `現在庫: 未設定。購入・消費または在庫調整を記録すると表示されます。 ${getUsageEstimate(item)}`
    : `現在庫: ${formatQuantity(item.currentStock)} ${item.stockUnit}。${getUsageEstimate(item)}`;
  renderPurchaseHistory(item);
  renderConsumptionHistory(item);
  renderStockAdjustmentHistory(item);
}

/**
 * 選択済みタグを除いた候補タグを表示します。
 *
 * @returns {void}
 */
function renderTagSuggestions() {
  const selectedTags = new Set(
    tagsInput.value.split(",").map((tag) => tag.trim()).filter(Boolean),
  );
  const suggestions = knownTags.filter((tag) => !selectedTags.has(tag));
  tagSuggestionList.replaceChildren();

  for (const tag of suggestions) {
    const button = document.createElement("button");
    button.className = "tag-suggestion";
    button.type = "button";
    button.textContent = tag;
    button.addEventListener("click", () => {
      const currentTags = tagsInput.value.split(",").map((value) => value.trim()).filter(Boolean);
      if (!currentTags.includes(tag)) {
        currentTags.push(tag);
        tagsInput.value = currentTags.join(", ");
      }
      tagsInput.focus();
      renderTagSuggestions();
    });
    tagSuggestionList.append(button);
  }

  tagSuggestions.hidden = suggestions.length === 0;
}

/**
 * 保存済み商品からメモリ上のタグ候補を作り直します。
 *
 * @returns {void}
 */
function refreshKnownTags() {
  knownTags = [...new Set(
    savedItems.flatMap((item) => item.tags).filter((tag) => tag.trim()),
  )].sort((left, right) => left.localeCompare(right, "ja"));
  renderTagSuggestions();
}

/**
 * フォーム操作のエラーを表示します。
 *
 * @param {unknown} error
 * @returns {void}
 */
function showFormError(error) {
  status.classList.add("status-error");
  status.textContent = getErrorMessage(error, "保存に失敗しました。");
}

/**
 * 購入・消費・在庫調整の操作エラーを表示します。
 *
 * @param {unknown} error
 * @returns {void}
 */
function showHistoryError(error) {
  historyError.textContent = getErrorMessage(error, "履歴を保存できませんでした。");
  historyError.hidden = false;
}

/**
 * 履歴操作で表示したエラーを消去します。
 *
 * @returns {void}
 */
function clearHistoryError() {
  historyError.textContent = "";
  historyError.hidden = true;
}

/**
 * ページまたは商品の読み込みエラーを表示します。
 *
 * @param {unknown} error
 * @returns {void}
 */
function showPageError(error) {
  pageError.textContent = getErrorMessage(error, "商品を読み込めませんでした。");
  pageError.hidden = false;
}

/**
 * 新規商品登録用に画面を設定します。
 *
 * @returns {void}
 */
function configureNewItem() {
  document.title = "商品を登録 | 買い物リスト";
  pageTitle.textContent = "商品を登録";
  pageDescription.textContent = "商品名は必須です。URLはなくても登録できます。";
  saveButton.textContent = "商品を登録";
  priceDate.textContent = "価格確認日は、価格を入力・変更した時点で記録されます。";
  stockUnitInput.value = "個";
  consumptionQuantityInput.value = "1";
  stockFields.hidden = categoryInput.value !== "usual";
  inventorySection.hidden = true;
  historySection.hidden = true;
  deleteButton.hidden = true;
  form.hidden = false;
}

/**
 * 既存商品編集用に画面と入力欄を設定します。
 *
 * @param {ShoppingItem} item
 * @returns {void}
 */
function configureExistingItem(item) {
  document.title = "商品を編集 | 買い物リスト";
  pageTitle.textContent = "商品を編集";
  pageDescription.textContent = "登録した情報はすべて編集できます。";
  saveButton.textContent = "変更を保存";
  fillForm(item);
  deleteButton.hidden = false;
  form.hidden = false;
}

tagsInput.addEventListener("input", renderTagSuggestions);

categoryInput.addEventListener("change", () => {
  const isUsual = categoryInput.value === "usual";
  stockFields.hidden = !isUsual;
  inventorySection.hidden = !isUsual;
});

stockAdjustQuantityInput.addEventListener("input", () => {
  const rawValue = stockAdjustQuantityInput.value;
  stockAdjustmentQuantityEntered = /^\d+$/.test(rawValue)
    && Number.isSafeInteger(Number(rawValue))
    && Number(rawValue) >= 0;
});

stockAdjustQuantityInput.addEventListener("value-change", () => {
  stockAdjustmentQuantityEntered = true;
});

purchaseEventForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!itemId || !purchaseQuantityInput.commit()) {
    return;
  }

  clearHistoryError();
  try {
    applyUpdatedItem(await recordPurchase(itemId, {
      date: purchaseDateInput.value,
      quantity: purchaseQuantityInput.value,
      priceYen: purchasePriceInput.value,
      store: purchaseStoreInput.value,
    }));
  } catch (error) {
    showHistoryError(error);
  }
});

stockAdjustForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!itemId) {
    return;
  }

  clearHistoryError();
  if (!stockAdjustmentQuantityEntered) {
    showHistoryError(new Error("実在庫数を入力してください。"));
    return;
  }
  if (!stockAdjustQuantityInput.commit()) {
    return;
  }

  try {
    applyUpdatedItem(await recordStockAdjustment(itemId, {
      date: stockAdjustDateInput.value,
      quantity: stockAdjustQuantityInput.value,
    }));
  } catch (error) {
    showHistoryError(error);
  }
});

consumptionEventForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!itemId || !consumptionEventQuantityInput.commit()) {
    return;
  }

  clearHistoryError();
  try {
    applyUpdatedItem(await recordConsumption(itemId, {
      date: consumptionDateInput.value,
      quantity: consumptionEventQuantityInput.value,
    }));
  } catch (error) {
    showHistoryError(error);
  }
});

try {
  if (hasItemId && !itemId) {
    throw new Error("商品IDが指定されていません。");
  }

  savedItems = await listItems();
  refreshKnownTags();

  if (hasItemId) {
    const item = savedItems.find((savedItem) => savedItem.id === itemId);
    if (!item) {
      throw new Error("商品が見つかりません。一覧から開き直してください。");
    }

    configureExistingItem(item);
  } else {
    configureNewItem();
  }
} catch (error) {
  showPageError(error);
}

if (!form.hidden) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.classList.remove("status-error");
    status.textContent = "";

    try {
      if (itemId) {
        const updated = await updateItem(itemId, readForm());
        savedItems = savedItems.map((item) => item.id === itemId ? updated : item);
        refreshKnownTags();
        fillForm(updated);
        status.textContent = "変更を保存しました。";
      } else {
        const item = await createItem(readForm());
        window.location.replace(`./edit.html?id=${encodeURIComponent(item.id)}`);
      }
    } catch (error) {
      showFormError(error);
    }
  });
}

if (!deleteButton.hidden && itemId) {
  deleteButton.addEventListener("click", async () => {
    if (!window.confirm("この商品を削除しますか？")) {
      return;
    }

    try {
      await deleteItem(itemId);
      window.location.href = "../index.html";
    } catch (error) {
      showFormError(error);
    }
  });
}

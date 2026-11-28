import {
  readOPFSTextFile,
  withOPFSWriteLock,
  writeOPFSTextFile,
} from "../../common/opfs-storage.js";

const FILE_NAME = "shopping-list.json";
const DATA_VERSION = 3;

/**
 * 配列以外のオブジェクトか確認します。
 *
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * アプリで扱うカテゴリか確認します。
 *
 * @param {unknown} value
 * @returns {value is Category}
 */
function isCategory(value) {
  return value === "usual" || value === "considering" || value === "temporary";
}

/**
 * 文字列だけを含む配列か確認します。
 *
 * @param {unknown} value
 * @returns {value is string[]}
 */
function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

/**
 * 日付として解釈できる文字列か確認します。
 *
 * @param {unknown} value
 * @returns {value is string}
 */
function isValidTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

/**
 * 日付入力として有効なYYYY-MM-DDか確認します。
 *
 * @param {unknown} value
 * @returns {value is string}
 */
function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * 正の数量か確認します。
 *
 * @param {unknown} value
 * @returns {value is number}
 */
function isPositiveQuantity(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * 0以上の在庫数か確認します。
 *
 * @param {unknown} value
 * @returns {value is number}
 */
function isStockCount(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * 購入記録を検証します。
 *
 * @param {unknown} value
 * @param {number} itemNumber
 * @param {Set<string>} eventIds
 * @returns {PurchaseRecord}
 */
function validatePurchaseRecord(value, itemNumber, eventIds) {
  if (
    !isRecord(value)
    || typeof value.id !== "string"
    || !value.id
    || eventIds.has(value.id)
    || !isValidDate(value.date)
    || !isPositiveQuantity(value.quantity)
    || (value.priceYen !== null && (
      typeof value.priceYen !== "number"
      || !Number.isSafeInteger(value.priceYen)
      || value.priceYen < 0
    ))
    || typeof value.store !== "string"
  ) {
    throw new Error(`${itemNumber}件目の購入履歴が正しくありません。`);
  }

  eventIds.add(value.id);
  return {
    id: value.id,
    date: value.date,
    quantity: value.quantity,
    priceYen: value.priceYen,
    store: value.store,
  };
}

/**
 * 消費記録を検証します。
 *
 * @param {unknown} value
 * @param {number} itemNumber
 * @param {Set<string>} eventIds
 * @returns {ConsumptionRecord}
 */
function validateConsumptionRecord(value, itemNumber, eventIds) {
  if (
    !isRecord(value)
    || typeof value.id !== "string"
    || !value.id
    || eventIds.has(value.id)
    || !isValidDate(value.date)
    || !isPositiveQuantity(value.quantity)
  ) {
    throw new Error(`${itemNumber}件目の消費履歴が正しくありません。`);
  }

  eventIds.add(value.id);
  return { id: value.id, date: value.date, quantity: value.quantity };
}

/**
 * 在庫調整記録を検証します。
 *
 * @param {unknown} value
 * @param {number} itemNumber
 * @param {Set<string>} eventIds
 * @returns {StockAdjustmentRecord}
 */
function validateStockAdjustmentRecord(value, itemNumber, eventIds) {
  if (
    !isRecord(value)
    || typeof value.id !== "string"
    || !value.id
    || eventIds.has(value.id)
    || !isValidDate(value.date)
    || !isStockCount(value.quantity)
  ) {
    throw new Error(`${itemNumber}件目の在庫調整履歴が正しくありません。`);
  }

  eventIds.add(value.id);
  return { id: value.id, date: value.date, quantity: value.quantity };
}

/**
 * 保存データまたはインポートするバックアップを検証します。
 *
 * @param {unknown} database
 * @returns {ShoppingListDatabase}
 */
function validateDatabase(database) {
  if (
    !isRecord(database)
    || (database.version !== 1 && database.version !== 2 && database.version !== DATA_VERSION)
    || !Array.isArray(database.items)
  ) {
    throw new Error("バックアップの形式またはバージョンに対応していません。");
  }

  const sourceVersion = database.version;
  const ids = new Set();
  /** @type {ShoppingItem[]} */
  const items = [];

  for (const [index, rawItem] of database.items.entries()) {
    const itemNumber = index + 1;
    const item = /** @type {unknown} */ (rawItem);

    if (!isRecord(item)) {
      throw new Error(`${itemNumber}件目の商品情報が正しくありません。`);
    }

    if (typeof item.url !== "string") {
      throw new Error(`${itemNumber}件目のURLが正しくありません。`);
    }

    if (item.url) {
      let url;

      try {
        url = new URL(item.url);
      } catch {
        throw new Error(`${itemNumber}件目のURLが正しくありません。`);
      }

      if (!["http:", "https:"].includes(url.protocol)) {
        throw new Error(`${itemNumber}件目のURLにはhttpまたはhttpsを指定してください。`);
      }
    }

    if (typeof item.id !== "string" || !item.id || ids.has(item.id)) {
      throw new Error(`${itemNumber}件目のIDが空、または重複しています。`);
    }
    ids.add(item.id);

    if (
      typeof item.title !== "string"
      || !isCategory(item.category)
      || !isStringArray(item.tags)
      || typeof item.memo !== "string"
    ) {
      throw new Error(`${itemNumber}件目の商品情報が正しくありません。`);
    }

    if (item.priceYen !== null && (
      typeof item.priceYen !== "number"
      || !Number.isSafeInteger(item.priceYen)
      || item.priceYen < 0
    )) {
      throw new Error(`${itemNumber}件目の価格が正しくありません。`);
    }

    if (
      (item.priceCheckedAt !== null && !isValidTimestamp(item.priceCheckedAt))
      || !isValidTimestamp(item.createdAt)
      || !isValidTimestamp(item.updatedAt)
    ) {
      throw new Error(`${itemNumber}件目の日付が正しくありません。`);
    }

    const stockUnit = sourceVersion === 1 || (sourceVersion < DATA_VERSION && item.stockUnit === undefined)
      ? "個"
      : item.stockUnit;
    const consumptionQuantity = sourceVersion === 1
      || (sourceVersion < DATA_VERSION && item.consumptionQuantity === undefined)
      ? 1
      : item.consumptionQuantity;
    const currentStock = sourceVersion === 1
      || (sourceVersion < DATA_VERSION && item.currentStock === undefined)
      ? null
      : item.currentStock;
    if (
      typeof stockUnit !== "string"
      || !stockUnit.trim()
      || stockUnit.length > 20
      || !isPositiveQuantity(consumptionQuantity)
      || (currentStock !== null && (
        typeof currentStock !== "number"
        || !Number.isFinite(currentStock)
      ))
    ) {
      throw new Error(`${itemNumber}件目の在庫単位または消費量が正しくありません。`);
    }

    const eventIds = new Set();
    const rawPurchases = sourceVersion === 1
      || (sourceVersion < DATA_VERSION && item.purchases === undefined)
      ? []
      : item.purchases;
    const rawConsumptions = sourceVersion === 1
      || (sourceVersion < DATA_VERSION && item.consumptions === undefined)
      ? []
      : item.consumptions;
    const rawStockAdjustments = sourceVersion === 1
      || (sourceVersion < DATA_VERSION && item.stockAdjustments === undefined)
      ? []
      : item.stockAdjustments;
    if (
      !Array.isArray(rawPurchases)
      || !Array.isArray(rawConsumptions)
      || !Array.isArray(rawStockAdjustments)
    ) {
      throw new Error(`${itemNumber}件目の履歴データが正しくありません。`);
    }

    items.push({
      ...item,
      id: item.id,
      url: item.url,
      title: item.title,
      category: item.category,
      tags: item.tags,
      priceYen: item.priceYen,
      priceCheckedAt: item.priceCheckedAt,
      memo: item.memo,
      stockUnit,
      consumptionQuantity,
      currentStock,
      purchases: rawPurchases.map((record) => validatePurchaseRecord(record, itemNumber, eventIds)),
      consumptions: rawConsumptions.map((record) => validateConsumptionRecord(record, itemNumber, eventIds)),
      stockAdjustments: rawStockAdjustments.map(
        (record) => validateStockAdjustmentRecord(record, itemNumber, eventIds),
      ),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }

  return { ...database, version: DATA_VERSION, items };
}

/**
 * OPFSからデータを読み込み、初回利用時は空のデータを返します。
 *
 * @returns {Promise<ShoppingListDatabase>}
 */
async function readDatabase() {
  const contents = await readOPFSTextFile(FILE_NAME);
  if (contents === null) {
    return { version: DATA_VERSION, items: [] };
  }

  /** @type {unknown} */
  let database;

  try {
    database = JSON.parse(contents);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`保存データを読み込めません。データ形式を確認してください。 (${detail})`);
  }

  const validatedDatabase = validateDatabase(database);
  if (isRecord(database) && database.version !== DATA_VERSION) {
    await writeDatabase(validatedDatabase);
  }
  return validatedDatabase;
}

/**
 * データ全体をOPFSに保存します。
 *
 * @param {ShoppingListDatabase} database
 * @returns {Promise<void>}
 */
async function writeDatabase(database) {
  await writeOPFSTextFile(FILE_NAME, JSON.stringify(database, null, 2));
}

/**
 * 商品フォームの入力値を検証して正規化します。
 *
 * @param {ItemInput} input
 * @returns {Omit<ShoppingItem, "id" | "priceCheckedAt" | "purchases" | "consumptions" | "stockAdjustments" | "currentStock" | "createdAt" | "updatedAt">}
 */
function normalizeInput(input) {
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) {
    throw new Error("商品名を入力してください。");
  }

  const rawUrl = typeof input.url === "string" ? input.url.trim() : "";
  let url = "";

  if (rawUrl) {
    /** @type {URL} */
    let parsedUrl;

    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      throw new Error("商品ページのURLを確認してください。");
    }

    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      throw new Error("URLにはhttpまたはhttpsを指定してください。");
    }

    url = parsedUrl.href;
  }

  if (!isCategory(input.category)) {
    throw new Error("カテゴリを選択してください。");
  }

  const priceYen = input.priceYen === "" || input.priceYen == null
    ? null
    : Number(input.priceYen);

  if (priceYen !== null && (!Number.isSafeInteger(priceYen) || priceYen < 0)) {
    throw new Error("価格は0以上の整数で入力してください。");
  }

  const stockUnit = input.stockUnit.trim();
  const consumptionQuantity = Number(input.consumptionQuantity);
  if (!stockUnit || stockUnit.length > 20) {
    throw new Error("在庫単位は1〜20文字で入力してください。");
  }
  if (!isPositiveQuantity(consumptionQuantity)) {
    throw new Error("1回あたりの消費量は0より大きい数値で入力してください。");
  }

  return {
    url,
    title,
    category: input.category,
    tags: [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))],
    priceYen,
    memo: input.memo.trim(),
    stockUnit,
    consumptionQuantity,
  };
}

/**
 * 保存済みの商品を格納順で返します。
 *
 * @returns {Promise<ShoppingItem[]>}
 */
export async function listItems() {
  const database = await readDatabase();
  return database.items;
}

/**
 * 現在のデータをダウンロード用バックアップ形式に変換します。
 *
 * @returns {Promise<string>}
 */
export async function exportBackup() {
  const database = await readDatabase();
  return JSON.stringify(database, null, 2);
}

/**
 * インポートするJSONバックアップを解析して検証します。
 *
 * @param {string} text
 * @returns {ShoppingListDatabase}
 */
export function parseBackup(text) {
  /** @type {unknown} */
  let database;

  try {
    database = JSON.parse(text);
  } catch {
    throw new Error("選択したファイルは有効なJSONではありません。");
  }

  return validateDatabase(database);
}

/**
 * 検証済みバックアップで保存データ全体を置き換えます。
 *
 * @param {ShoppingListDatabase} database
 * @returns {Promise<void>}
 */
export async function replaceDatabase(database) {
  const validatedDatabase = validateDatabase(database);
  await withOPFSWriteLock(() => writeDatabase(validatedDatabase));
}

/**
 * IDから保存済みの商品を検索します。
 *
 * @param {string} id
 * @returns {Promise<ShoppingItem | null>}
 */
export async function getItem(id) {
  const database = await readDatabase();
  return database.items.find((item) => item.id === id) ?? null;
}

/**
 * IDと日時を付与した商品を作成して保存します。
 *
 * @param {ItemInput} input
 * @returns {Promise<ShoppingItem>}
 */
export async function createItem(input) {
  return withOPFSWriteLock(async () => {
    const database = await readDatabase();
    const normalized = normalizeInput(input);
    const now = new Date().toISOString();
    const item = {
      id: crypto.randomUUID(),
      ...normalized,
      priceCheckedAt: normalized.priceYen === null ? null : now,
      currentStock: null,
      purchases: [],
      consumptions: [],
      stockAdjustments: [],
      createdAt: now,
      updatedAt: now,
    };

    database.items.push(item);
    await writeDatabase(database);
    return item;
  });
}

/**
 * 商品を更新し、価格変更時は価格確認日時も更新します。
 *
 * @param {string} id
 * @param {ItemInput} input
 * @returns {Promise<ShoppingItem>}
 */
export async function updateItem(id, input) {
  return withOPFSWriteLock(async () => {
    const database = await readDatabase();
    const current = database.items.find((item) => item.id === id);

    if (!current) {
      throw new Error("商品が見つかりません。一覧を再読み込みしてください。");
    }

    const index = database.items.indexOf(current);
    const normalized = normalizeInput(input);
    const priceChanged = current.priceYen !== normalized.priceYen;
    const updated = {
      ...current,
      ...normalized,
      priceCheckedAt: normalized.priceYen === null
        ? null
        : priceChanged
          ? new Date().toISOString()
          : current.priceCheckedAt,
      updatedAt: new Date().toISOString(),
    };

    database.items[index] = updated;
    await writeDatabase(database);
    return updated;
  });
}

/**
 * Validate and normalize the values used by a purchase record.
 *
 * @param {PurchaseInput} input
 * @returns {Omit<PurchaseRecord, "id">}
 */
function normalizePurchaseInput(input) {
  const date = input.date.trim();
  const quantity = Number(input.quantity);
  const priceYen = input.priceYen.trim() ? Number(input.priceYen) : null;
  const store = input.store.trim();

  if (!isValidDate(date) || !isPositiveQuantity(quantity)) {
    throw new Error("購入日と購入数を確認してください。");
  }
  if (priceYen !== null && (!Number.isSafeInteger(priceYen) || priceYen < 0)) {
    throw new Error("購入価格は0以上の整数で入力してください。");
  }
  if (store.length > 120) {
    throw new Error("購入店舗は120文字以内で入力してください。");
  }

  return { date, quantity, priceYen, store };
}

/**
 * Validate and normalize a dated quantity record.
 *
 * @param {QuantityEventInput} input
 * @returns {Omit<ConsumptionRecord, "id">}
 */
function normalizeQuantityEventInput(input) {
  const date = input.date.trim();
  const quantity = Number(input.quantity);
  if (!isValidDate(date) || !isPositiveQuantity(quantity)) {
    throw new Error("日付と数量を確認してください。");
  }
  return { date, quantity };
}

/**
 * Update one product, persist the database, and return the updated product.
 *
 * @param {string} id
 * @param {(item: ShoppingItem) => ShoppingItem} update
 * @returns {Promise<ShoppingItem>}
 */
async function updateStoredItem(id, update) {
  return withOPFSWriteLock(async () => {
    const database = await readDatabase();
    const index = database.items.findIndex((item) => item.id === id);
    const current = database.items[index];
    if (!current) {
      throw new Error("商品が見つかりません。一覧を再読み込みしてください。");
    }

    const updated = update(current);
    database.items[index] = updated;
    await writeDatabase(database);
    return updated;
  });
}

/**
 * Record a purchase and increase known stock.
 *
 * @param {string} id
 * @param {PurchaseInput} input
 * @returns {Promise<ShoppingItem>}
 */
export async function recordPurchase(id, input) {
  const normalized = normalizePurchaseInput(input);
  return updateStoredItem(id, (item) => {
    const record = { id: crypto.randomUUID(), ...normalized };
    return {
      ...item,
      purchases: [...item.purchases, record],
      currentStock: item.currentStock === null
        ? null
        : item.currentStock + record.quantity,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Edit a purchase record and apply the quantity difference to known stock.
 *
 * @param {string} id
 * @param {string} recordId
 * @param {PurchaseInput} input
 * @returns {Promise<ShoppingItem>}
 */
export async function updatePurchase(id, recordId, input) {
  const normalized = normalizePurchaseInput(input);
  return updateStoredItem(id, (item) => {
    const previous = item.purchases.find((record) => record.id === recordId);
    if (!previous) {
      throw new Error("購入履歴が見つかりません。");
    }

    return {
      ...item,
      purchases: item.purchases.map((record) => record.id === recordId
        ? { id: recordId, ...normalized }
        : record),
      currentStock: item.currentStock === null
        ? null
        : item.currentStock + normalized.quantity - previous.quantity,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Delete a purchase record and subtract its quantity from known stock.
 *
 * @param {string} id
 * @param {string} recordId
 * @returns {Promise<ShoppingItem>}
 */
export async function deletePurchase(id, recordId) {
  return updateStoredItem(id, (item) => {
    const previous = item.purchases.find((record) => record.id === recordId);
    if (!previous) {
      throw new Error("購入履歴が見つかりません。");
    }

    return {
      ...item,
      purchases: item.purchases.filter((record) => record.id !== recordId),
      currentStock: item.currentStock === null
        ? null
        : item.currentStock - previous.quantity,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Record a consumption event and decrease known stock.
 *
 * @param {string} id
 * @param {QuantityEventInput} input
 * @returns {Promise<ShoppingItem>}
 */
export async function recordConsumption(id, input) {
  const normalized = normalizeQuantityEventInput(input);
  return updateStoredItem(id, (item) => {
    const record = { id: crypto.randomUUID(), ...normalized };
    return {
      ...item,
      consumptions: [...item.consumptions, record],
      currentStock: item.currentStock === null
        ? null
        : item.currentStock - record.quantity,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Edit a consumption record and apply the quantity difference to known stock.
 *
 * @param {string} id
 * @param {string} recordId
 * @param {QuantityEventInput} input
 * @returns {Promise<ShoppingItem>}
 */
export async function updateConsumption(id, recordId, input) {
  const normalized = normalizeQuantityEventInput(input);
  return updateStoredItem(id, (item) => {
    const previous = item.consumptions.find((record) => record.id === recordId);
    if (!previous) {
      throw new Error("消費履歴が見つかりません。");
    }

    return {
      ...item,
      consumptions: item.consumptions.map((record) => record.id === recordId
        ? { id: recordId, ...normalized }
        : record),
      currentStock: item.currentStock === null
        ? null
        : item.currentStock + previous.quantity - normalized.quantity,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Delete a consumption record and restore its quantity to known stock.
 *
 * @param {string} id
 * @param {string} recordId
 * @returns {Promise<ShoppingItem>}
 */
export async function deleteConsumption(id, recordId) {
  return updateStoredItem(id, (item) => {
    const previous = item.consumptions.find((record) => record.id === recordId);
    if (!previous) {
      throw new Error("消費履歴が見つかりません。");
    }

    return {
      ...item,
      consumptions: item.consumptions.filter((record) => record.id !== recordId),
      currentStock: item.currentStock === null
        ? null
        : item.currentStock + previous.quantity,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * Save a physical stock count as the new current quantity.
 *
 * @param {string} id
 * @param {QuantityEventInput} input
 * @returns {Promise<ShoppingItem>}
 */
export async function recordStockAdjustment(id, input) {
  const date = input.date.trim();
  const quantity = Number(input.quantity);
  if (!isValidDate(date) || !isStockCount(quantity)) {
    throw new Error("在庫調整の日付と0以上の在庫数を確認してください。");
  }

  return updateStoredItem(id, (item) => {
    const record = { id: crypto.randomUUID(), date, quantity };
    return {
      ...item,
      stockAdjustments: [...item.stockAdjustments, record],
      currentStock: quantity,
      updatedAt: new Date().toISOString(),
    };
  });
}

/**
 * IDを指定して商品を削除します。
 *
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteItem(id) {
  await withOPFSWriteLock(async () => {
    const database = await readDatabase();
    const remainingItems = database.items.filter((item) => item.id !== id);

    if (remainingItems.length === database.items.length) {
      throw new Error("商品が見つかりません。一覧を再読み込みしてください。");
    }

    database.items = remainingItems;
    await writeDatabase(database);
  });
}

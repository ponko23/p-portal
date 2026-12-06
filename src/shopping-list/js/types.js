/** JavaScript各モジュールで共有するデータ型定義です。 */

/** @typedef {"usual" | "considering" | "temporary"} Category */

/**
 * 保存済みの商品データです。
 *
 * @typedef {object} ShoppingItem
 * @property {string} id
 * @property {string} url
 * @property {string} title
 * @property {Category} category
 * @property {string[]} tags
 * @property {number | null} priceYen
 * @property {string | null} priceCheckedAt
 * @property {string} memo
 * @property {string} stockUnit
 * @property {number} consumptionQuantity 1以上の整数
 * @property {number | null} currentStock 履歴から計算した在庫数
 * @property {PurchaseRecord[]} purchases
 * @property {ConsumptionRecord[]} consumptions
 * @property {StockAdjustmentRecord[]} stockAdjustments
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * 購入時の数量・価格・店舗の記録です。
 *
 * @typedef {object} PurchaseRecord
 * @property {string} id
 * @property {string} date
 * @property {number} quantity 正の整数
 * @property {number | null} priceYen
 * @property {string} store
 */

/**
 * 消費した日と数量の記録です。
 *
 * @typedef {object} ConsumptionRecord
 * @property {string} id
 * @property {string} date
 * @property {number} quantity 正の整数
 */

/**
 * 商品フォームで編集する購入記録の値です。
 *
 * @typedef {object} PurchaseInput
 * @property {string} date
 * @property {string} quantity
 * @property {string} priceYen
 * @property {string} store
 */

/**
 * 商品フォームで編集する消費・在庫調整の値です。
 *
 * @typedef {object} QuantityEventInput
 * @property {string} date
 * @property {string} quantity
 */

/**
 * 在庫に加減した数量です。正数は加算、負数は減算します。
 *
 * @typedef {object} StockAdjustmentRecord
 * @property {string} id
 * @property {string} date
 * @property {number} quantity 整数の増減量
 * @property {boolean=} migrationBaseline
 * @property {number=} legacyCount 旧形式に保存されていた実在庫数
 */

/**
 * OPFSの保存データおよびバックアップファイル全体の形式です。
 *
 * @typedef {object} ShoppingListDatabase
 * @property {5} version
 * @property {ShoppingItem[]} items
 */

/**
 * 商品フォームから取得した入力値です。
 *
 * @typedef {object} ItemInput
 * @property {string} url
 * @property {string} title
 * @property {Category} category
 * @property {string[]} tags
 * @property {string} priceYen
 * @property {string} memo
 * @property {string} stockUnit
 * @property {string} consumptionQuantity
 */

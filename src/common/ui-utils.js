/**
 * IDで要素を取得し、指定したHTML要素型であることを確認します。
 *
 * @template {typeof HTMLElement} T
 * @param {string} id
 * @param {T} elementType
 * @returns {InstanceType<T>}
 */
export function getElement(id, elementType) {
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
export function getErrorMessage(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}

/**
 * 小数の数量を、不要な末尾のゼロを付けずに表示します。
 *
 * @param {number} quantity
 * @returns {string}
 */
export function formatQuantity(quantity) {
  return new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 3 }).format(quantity);
}

/**
 * 今日の日付をdate入力用の形式で返します。
 *
 * @returns {string}
 */
export function getTodayDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

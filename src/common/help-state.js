/**
 * @typedef {(visible: boolean) => void} HelpVisibilitySubscriber
 */

/** @type {Set<string>} */
const hiddenHelpIds = new Set();
/** @type {Map<string, Set<HelpVisibilitySubscriber>>} */
const subscribersByHelpId = new Map();

/**
 * ヘルプIDとして使える値か確認します。
 *
 * @param {unknown} helpId
 * @returns {void}
 */
function validateHelpId(helpId) {
  if (typeof helpId !== "string" || !helpId || helpId !== helpId.trim()) {
    throw new Error("help-idには空でなく、前後に空白のない文字列を指定してください。");
  }
}

/**
 * ヘルプ項目の表示状態を返します。未登録のIDは表示状態として扱います。
 *
 * @param {string} helpId
 * @returns {boolean}
 */
export function getHelpVisibility(helpId) {
  validateHelpId(helpId);
  return !hiddenHelpIds.has(helpId);
}

/**
 * ヘルプ項目の表示状態を更新し、そのIDを購読している関数に通知します。
 *
 * @param {string} helpId
 * @param {boolean} visible
 * @returns {void}
 */
export function setHelpVisibility(helpId, visible) {
  validateHelpId(helpId);
  if (typeof visible !== "boolean") {
    throw new Error("ヘルプの表示状態にはbooleanを指定してください。");
  }

  if (getHelpVisibility(helpId) === visible) {
    return;
  }

  if (visible) {
    hiddenHelpIds.delete(helpId);
  } else {
    hiddenHelpIds.add(helpId);
  }

  const subscribers = subscribersByHelpId.get(helpId);
  if (subscribers) {
    for (const subscriber of [...subscribers]) {
      // 直前の購読者から解除された関数は呼び出しません。
      if (subscribers.has(subscriber)) {
        subscriber(visible);
      }
    }
  }
}

/**
 * ヘルプ項目の表示状態を購読し、現在の状態をすぐに通知します。
 *
 * @param {string} helpId
 * @param {HelpVisibilitySubscriber} subscriber
 * @returns {() => void}
 */
export function subscribeToHelpVisibility(helpId, subscriber) {
  validateHelpId(helpId);
  if (typeof subscriber !== "function") {
    throw new Error("ヘルプStateの購読には関数を指定してください。");
  }

  let subscribers = subscribersByHelpId.get(helpId);
  if (!subscribers) {
    subscribers = new Set();
    subscribersByHelpId.set(helpId, subscribers);
  }

  subscribers.add(subscriber);
  let subscribed = true;
  const unsubscribe = () => {
    if (!subscribed) {
      return;
    }
    subscribed = false;
    subscribers.delete(subscriber);
    if (subscribers.size === 0) {
      subscribersByHelpId.delete(helpId);
    }
  };

  try {
    subscriber(getHelpVisibility(helpId));
  } catch (error) {
    unsubscribe();
    throw error;
  }

  return unsubscribe;
}

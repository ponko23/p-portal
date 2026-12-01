import { subscribeToHelpVisibility } from "../help-state.js";

/**
 * help-idで指定されたヘルプ項目の表示状態を反映する領域です。
 *
 * 使用例: <help-content help-id="guide">ヘルプ本文</help-content>
 */
class HelpContentElement extends HTMLElement {
  /**
   * 監視する属性名を返します。
   *
   * @returns {string[]}
   */
  static get observedAttributes() {
    return ["help-id"];
  }

  /**
   * Shadow DOMと購読解除用の関数を初期化します。
   */
  constructor() {
    super();
    const shadowRoot = this.attachShadow({ mode: "open" });
    /** @type {(() => void) | null} */
    this.unsubscribe = null;

    const style = document.createElement("style");
    style.textContent = `
      :host {
        display: block;
      }

      :host([hidden]) {
        display: none;
      }
    `;

    shadowRoot.append(style, document.createElement("slot"));
  }

  /**
   * DOMへの接続時に表示状態を購読します。
   *
   * @returns {void}
   */
  connectedCallback() {
    this.subscribe();
  }

  /**
   * DOMからの切り離し時に表示状態の購読を解除します。
   *
   * @returns {void}
   */
  disconnectedCallback() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  /**
   * help-idが変更された場合に購読を更新します。
   *
   * @param {string} name
   * @param {string | null} oldValue
   * @param {string | null} newValue
   * @returns {void}
   */
  attributeChangedCallback(name, oldValue, newValue) {
    if (name === "help-id" && oldValue !== newValue && this.isConnected) {
      this.subscribe();
    }
  }

  /**
   * help-id属性の値を返します。
   *
   * @returns {string}
   */
  getHelpId() {
    const helpId = this.getAttribute("help-id");
    if (!helpId || helpId !== helpId.trim()) {
      throw new Error("<help-content>には前後に空白のないhelp-idが必要です。");
    }
    return helpId;
  }

  /**
   * help-idで指定された表示状態を購読します。
   *
   * @returns {void}
   */
  subscribe() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.unsubscribe = subscribeToHelpVisibility(
      this.getHelpId(),
      (visible) => this.render(visible),
    );
  }

  /**
   * ヘルプ項目の表示状態を要素に反映します。
   *
   * @param {boolean} visible
   * @returns {void}
   */
  render(visible) {
    this.hidden = !visible;
    this.setAttribute("aria-hidden", String(!visible));
  }
}

if (!customElements.get("help-content")) {
  customElements.define("help-content", HelpContentElement);
}

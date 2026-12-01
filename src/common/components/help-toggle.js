import {
  getHelpVisibility,
  setHelpVisibility,
  subscribeToHelpVisibility,
} from "../help-state.js";

/**
 * ヘルプ項目の表示状態を切り替えるボタンです。
 *
 * 使用例: <help-toggle help-id="guide" label="使い方"></help-toggle>
 */
class HelpToggleElement extends HTMLElement {
  /**
   * 監視する属性名を返します。
   *
   * @returns {string[]}
   */
  static get observedAttributes() {
    return ["help-id", "label"];
  }

  /**
   * Shadow DOMと購読解除用の関数を初期化します。
   */
  constructor() {
    super();
    /** @type {ShadowRoot} */
    this.shadow = this.attachShadow({ mode: "open" });
    /** @type {(() => void) | null} */
    this.unsubscribe = null;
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
   * help-idまたはlabelの変更を反映します。
   *
   * @param {string} name
   * @param {string | null} oldValue
   * @param {string | null} newValue
   * @returns {void}
   */
  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue || !this.isConnected) {
      return;
    }

    if (name === "help-id") {
      this.subscribe();
    } else if (name === "label") {
      this.render(getHelpVisibility(this.getHelpId()));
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
      throw new Error("<help-toggle>には前後に空白のないhelp-idが必要です。");
    }
    return helpId;
  }

  /**
   * ボタンのアクセシブル名に使うlabel属性の値を返します。
   *
   * @returns {string}
   */
  getLabel() {
    return this.getAttribute("label")?.trim() || "ヘルプ";
  }

  /**
   * help-idで指定された表示状態を購読します。
   *
   * @returns {void}
   */
  subscribe() {
    this.unsubscribe?.();
    this.unsubscribe = null;
    const helpId = this.getHelpId();
    this.unsubscribe = subscribeToHelpVisibility(helpId, (visible) => this.render(visible));
  }

  /**
   * 表示状態に合わせてボタンを描画します。
   *
   * @param {boolean} visible
   * @returns {void}
   */
  render(visible) {
    const style = document.createElement("style");
    style.textContent = `
      :host {
        display: inline-flex;
        vertical-align: middle;
      }

      button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        min-height: 0;
        padding: 0;
        color: inherit;
        background: transparent;
        border: 0;
        border-radius: inherit;
        font: inherit;
        font-size: 1.8rem;
        font-weight: 500;
        line-height: 1;
        cursor: pointer;
      }

      button:focus-visible {
        outline: 3px solid #9dc8ad;
        outline-offset: 2px;
      }
    `;

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = visible ? "×" : "?";
    button.setAttribute("aria-expanded", String(visible));
    button.setAttribute(
      "aria-label",
      visible ? `${this.getLabel()}を非表示にする` : `${this.getLabel()}を表示する`,
    );
    button.title = button.getAttribute("aria-label") ?? "";
    button.addEventListener("click", () => this.toggle());

    this.shadow.replaceChildren(style, button);
  }

  /**
   * 表示状態を反転し、変更をアプリに通知します。
   *
   * @returns {void}
   */
  toggle() {
    const helpId = this.getHelpId();
    const visible = !getHelpVisibility(helpId);
    setHelpVisibility(helpId, visible);
    this.dispatchEvent(new CustomEvent("help-visibility-change", {
      bubbles: true,
      composed: true,
      detail: { helpId, visible },
    }));
  }
}

if (!customElements.get("help-toggle")) {
  customElements.define("help-toggle", HelpToggleElement);
}

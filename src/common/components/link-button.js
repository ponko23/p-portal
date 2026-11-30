/**
 * 商品ページなどの外部URLを別タブで開く、共通リンクボタンです。
 *
 * 使用例: <link-button href="https://example.com/" label="開く"></link-button>
 */
class LinkButtonElement extends HTMLElement {
  /**
   * 監視する属性名を返します。
   *
   * @returns {string[]}
   */
  static get observedAttributes() {
    return ["href", "label"];
  }

  /**
   * Shadow DOMを初期化します。
   */
  constructor() {
    super();
    /** @type {ShadowRoot} */
    this.shadow = this.attachShadow({ mode: "open" });
  }

  /**
   * DOMへの接続時にリンクを描画します。
   *
   * @returns {void}
   */
  connectedCallback() {
    this.render();
  }

  /**
   * 属性の変更時に、DOMへ接続済みであればリンクを再描画します。
   *
   * @returns {void}
   */
  attributeChangedCallback() {
    if (this.isConnected) {
      this.render();
    }
  }

  /**
   * 属性に応じてリンクボタンを描画します。
   *
   * @returns {void}
   */
  render() {
    const href = this.getAttribute("href")?.trim() ?? "";
    const label = this.getAttribute("label")?.trim() || "開く";
    let safeUrl = "";

    if (href) {
      try {
        const url = new URL(href, document.baseURI);
        if (url.protocol === "https:" || url.protocol === "http:") {
          safeUrl = url.href;
        }
      } catch {
        // Invalid URLs are treated as unavailable.
      }
    }

    this.hidden = !safeUrl;
    this.shadow.replaceChildren();

    if (!safeUrl) {
      return;
    }

    const style = document.createElement("style");
    style.textContent = `
      :host {
        display: inline-flex;
        vertical-align: middle;
      }

      :host([hidden]) {
        display: none;
      }

      a {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.3rem;
        min-height: 2.25rem;
        padding: 0.4rem 0.65rem;
        color: var(--link-button-color, #344139);
        background: var(--link-button-background, #fff);
        border: 1px solid var(--link-button-border, #dce2dc);
        border-radius: 0.5rem;
        font: inherit;
        font-size: 0.85rem;
        font-weight: 650;
        line-height: 1.2;
        text-decoration: none;
        white-space: nowrap;
      }

      a:hover {
        background: var(--link-button-hover-background, #f1f5f1);
      }

      a:focus-visible {
        outline: 3px solid var(--link-button-focus, #9dc8ad);
        outline-offset: 2px;
      }

      svg {
        width: 1rem;
        height: 1rem;
        flex: 0 0 auto;
      }
    `;

    const link = document.createElement("a");
    link.href = safeUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", `${label}（新しいタブで開く）`);
    link.title = `${label}（新しいタブで開く）`;

    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "2");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("aria-hidden", "true");

    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M14 3h7v7m-1-6L10 14M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6");
    icon.append(path);
    link.append(icon);

    this.shadow.append(style, link);
  }
}

if (!customElements.get("link-button")) {
  customElements.define("link-button", LinkButtonElement);
}

/**
 * 商品ページなどの外部URLを別タブで開く、共通リンクボタンです。
 *
 * 使用例: <link-button href="https://example.com/" label="開く"></link-button>
 */
class LinkButtonElement extends HTMLElement {
  static get observedAttributes() {
    return ["href", "label"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this.render();
  }

  attributeChangedCallback() {
    if (this.isConnected) {
      this.render();
    }
  }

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
    this.shadowRoot.replaceChildren();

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
    link.append(document.createTextNode(label));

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

    this.shadowRoot.append(style, link);
  }
}

if (!customElements.get("link-button")) {
  customElements.define("link-button", LinkButtonElement);
}

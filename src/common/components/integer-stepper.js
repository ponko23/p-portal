const INTEGER_PATTERN = /^-?\d+$/;

/**
 * 整数値を入力し、増減操作できるステッパーです。
 *
 * 使用例: <integer-stepper value="1" min="1" step="1" label="数量"></integer-stepper>
 * 確定した値が変わると、value-changeイベントを発行します。
 */
export class IntegerStepperElement extends HTMLElement {
  /**
   * 監視する属性名を返します。
   *
   * @returns {string[]}
   */
  static get observedAttributes() {
    return ["value", "min", "max", "step", "label", "disabled"];
  }

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: "open" });
    /** @type {number} */
    this.currentValue = 1;
    this.initialized = false;
    /** @type {HTMLButtonElement} */
    this.decreaseButton = document.createElement("button");
    /** @type {HTMLInputElement} */
    this.input = document.createElement("input");
    /** @type {HTMLButtonElement} */
    this.increaseButton = document.createElement("button");
  }

  connectedCallback() {
    const config = this.configuration();
    if (!this.initialized) {
      this.currentValue = this.normalizeValue(this.getAttribute("value") ?? "1");
    } else {
      this.currentValue = this.clampValue(this.currentValue, config);
    }
    this.initialized = true;
    this.render();
  }

  /**
   * 属性の変更を検証し、値と操作ボタンへ反映します。
   *
   * @param {string} name
   * @param {string | null} oldValue
   * @param {string | null} newValue
   */
  attributeChangedCallback(name, oldValue, newValue) {
    if (oldValue === newValue || !this.isConnected) {
      return;
    }

    const config = this.configuration();
    if (name === "value") {
      this.setCurrentValue(this.normalizeValue(newValue ?? "1"), false);
    } else if (name === "min" || name === "max") {
      this.setCurrentValue(this.clampValue(this.currentValue, config), true);
    } else {
      this.updateControls();
    }
  }

  /**
   * 現在の入力値を返します。
   *
   * @returns {string}
   */
  get value() {
    return this.shadow.hasChildNodes() ? this.input.value : String(this.currentValue);
  }

  /**
   * 整数値を設定し、min/maxの範囲に収めます。
   *
   * @param {number | string} value
   */
  set value(value) {
    const nextValue = this.normalizeValue(String(value));
    if (!this.isConnected && !this.initialized) {
      this.currentValue = nextValue;
      this.initialized = true;
      return;
    }
    this.setCurrentValue(nextValue, false);
  }

  /**
   * 入力欄の値を確定します。空欄などの不正値は直前の値に戻します。
   *
   * @returns {boolean} 入力値を整数として確定できた場合はtrue
   */
  commit() {
    const rawValue = this.input.value;
    if (!INTEGER_PATTERN.test(rawValue) || !Number.isSafeInteger(Number(rawValue))) {
      this.input.value = String(this.currentValue);
      this.updateControls();
      return false;
    }

    const nextValue = this.clampValue(Number(rawValue), this.configuration());
    this.setCurrentValue(nextValue, true);
    return true;
  }

  /**
   * コンポーネントの属性を検証して設定値を返します。
   *
   * @returns {{min: number | null, max: number | null, step: number, disabled: boolean}}
   */
  configuration() {
    const min = this.readIntegerAttribute("min");
    const max = this.readIntegerAttribute("max");
    const step = this.readIntegerAttribute("step") ?? 1;
    if (step <= 0) {
      throw new RangeError("<integer-stepper>のstepは1以上の整数にしてください。");
    }
    if (min !== null && max !== null && min > max) {
      throw new RangeError("<integer-stepper>のminはmax以下にしてください。");
    }

    return { min, max, step, disabled: this.hasAttribute("disabled") };
  }

  /**
   * 整数属性を読み込みます。
   *
   * @param {"min" | "max" | "step"} name
   * @returns {number | null}
   */
  readIntegerAttribute(name) {
    const value = this.getAttribute(name);
    if (value === null && name !== "step") {
      return null;
    }
    if (value === null || !INTEGER_PATTERN.test(value) || !Number.isSafeInteger(Number(value))) {
      throw new TypeError(`<integer-stepper>の${name}は安全な整数にしてください。`);
    }
    return Number(value);
  }

  /**
   * 整数値を検証して範囲内に収めます。
   *
   * @param {string} value
   * @returns {number}
   */
  normalizeValue(value) {
    if (!INTEGER_PATTERN.test(value) || !Number.isSafeInteger(Number(value))) {
      throw new TypeError("<integer-stepper>のvalueは安全な整数にしてください。");
    }
    return this.clampValue(Number(value), this.configuration());
  }

  /**
   * 値をmin/maxの範囲に収めます。
   *
   * @param {number} value
   * @param {{min: number | null, max: number | null}} config
   * @returns {number}
   */
  clampValue(value, config) {
    return Math.max(config.min ?? Number.MIN_SAFE_INTEGER, Math.min(config.max ?? Number.MAX_SAFE_INTEGER, value));
  }

  /**
   * 現在値を更新し、必要なら変更イベントを発行します。
   *
   * @param {number} value
   * @param {boolean} notify
   */
  setCurrentValue(value, notify) {
    if (!this.initialized) {
      this.currentValue = value;
      return;
    }
    const previousValue = this.currentValue;
    this.currentValue = value;
    this.input.value = String(value);
    this.updateControls();
    if (notify && previousValue !== value) {
      this.dispatchEvent(new CustomEvent("value-change", {
        bubbles: true,
        composed: true,
        detail: { value },
      }));
    }
  }

  /**
   * 入力値に応じて確定状態と操作ボタンを更新します。
   */
  updateControls() {
    if (!this.isConnected || !this.shadow.hasChildNodes()) {
      return;
    }

    const config = this.configuration();
    const label = this.getAttribute("label")?.trim() || "整数";
    const parsedValue = this.input.value;
    const isValid = INTEGER_PATTERN.test(parsedValue)
      && Number.isSafeInteger(Number(parsedValue))
      && Number(parsedValue) >= (config.min ?? Number.MIN_SAFE_INTEGER)
      && Number(parsedValue) <= (config.max ?? Number.MAX_SAFE_INTEGER);
    this.input.setAttribute("aria-label", label);
    this.input.setAttribute("aria-invalid", String(!isValid));
    this.decreaseButton.disabled = config.disabled
      || this.currentValue <= (config.min ?? Number.MIN_SAFE_INTEGER)
      || !Number.isSafeInteger(this.currentValue - config.step);
    this.increaseButton.disabled = config.disabled
      || this.currentValue >= (config.max ?? Number.MAX_SAFE_INTEGER)
      || !Number.isSafeInteger(this.currentValue + config.step);
    this.decreaseButton.setAttribute("aria-label", `${label}を${config.step}減らす`);
    this.increaseButton.setAttribute("aria-label", `${label}を${config.step}増やす`);
    this.input.disabled = config.disabled;
  }

  /**
   * 入力欄と増減ボタンを描画します。
   */
  render() {
    const style = document.createElement("style");
    style.textContent = `
      :host {
        display: inline-flex;
        align-items: stretch;
        min-height: 2.3rem;
        border: 1px solid var(--integer-stepper-border, #dce2dc);
        border-radius: 0.55rem;
        background: var(--integer-stepper-background, #fff);
      }

      button {
        min-width: 2.25rem;
        padding: 0.35rem;
        color: inherit;
        background: transparent;
        border: 0;
        font: inherit;
        cursor: pointer;
      }

      button:disabled {
        color: #9aa39d;
        cursor: not-allowed;
      }

      input {
        width: 4.5rem;
        min-width: 0;
        padding: 0.35rem 0.2rem;
        color: inherit;
        background: transparent;
        border: 0;
        border-radius: 0;
        font: inherit;
        text-align: center;
      }

      input:focus-visible,
      button:focus-visible {
        position: relative;
        z-index: 1;
        outline: 3px solid #9dc8ad;
        outline-offset: 1px;
      }
    `;

    const decreaseButton = document.createElement("button");
    decreaseButton.type = "button";
    decreaseButton.textContent = "−";
    decreaseButton.addEventListener("click", () => this.changeBy(-1));
    decreaseButton.setAttribute("aria-label", "1減らす");

    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "numeric";
    input.pattern = "-?[0-9]*";
    input.autocomplete = "off";
    input.addEventListener("input", () => this.updateControls());
    input.addEventListener("blur", () => this.commit());
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        this.commit();
      }
    });

    const increaseButton = document.createElement("button");
    increaseButton.type = "button";
    increaseButton.textContent = "+";
    increaseButton.addEventListener("click", () => this.changeBy(1));
    increaseButton.setAttribute("aria-label", "1増やす");

    this.shadow.replaceChildren(style, decreaseButton, input, increaseButton);
    this.decreaseButton = decreaseButton;
    this.input = input;
    this.increaseButton = increaseButton;
    this.setCurrentValue(this.currentValue, false);
  }

  /**
   * step属性の幅で値を増減します。
   *
   * @param {-1 | 1} direction
   */
  changeBy(direction) {
    if (!this.commit()) {
      return;
    }

    const config = this.configuration();
    const change = config.step * direction;
    const bound = direction < 0 ? config.min : config.max;
    let nextValue = this.currentValue + change;
    if (!Number.isSafeInteger(nextValue) && bound === null) {
      return;
    }
    if (bound !== null && (direction < 0 ? nextValue < bound : nextValue > bound)) {
      nextValue = bound;
    }
    if (Number.isSafeInteger(nextValue)) {
      this.setCurrentValue(nextValue, true);
    }
  }
}

if (!customElements.get("integer-stepper")) {
  customElements.define("integer-stepper", IntegerStepperElement);
}

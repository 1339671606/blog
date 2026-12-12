// Measure the first character of each source line. Soft wraps and syntax spans
// remain presentation only, so selection, search marks and copying keep the source.
function alignWrappedNumbers(pre: HTMLElement) {
    const gutter = pre.querySelector<HTMLElement>(":scope > .code-gutter");
    const code = pre.querySelector("code");
    if (!gutter || !code) return;
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const numbers = document.createDocumentFragment();
    let number = 1;
    let startOfLine = true;
    let firstTop: number | undefined;
    while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const text = node.data;
        if (!text || node.parentElement?.closest("[hidden]")) continue;
        let offset = 0;
        while (offset < text.length) {
            if (startOfLine) {
                range.setStart(node, offset);
                range.setEnd(node, offset + 1);
                const top = range.getBoundingClientRect().top;
                firstTop ??= top;
                const mark = document.createElement("span");
                mark.dataset.number = String(number);
                mark.style.top = (top - firstTop) + "px";
                numbers.append(mark);
            }
            const newline = text.indexOf("\n", offset);
            startOfLine = newline >= 0;
            if (!startOfLine) break;
            number++;
            offset = newline + 1;
        }
    }
    gutter.replaceChildren(numbers);
}

export function setupCodeWrapping() {
    const buttons = new Map<HTMLElement, HTMLButtonElement>();
    const touch = window.matchMedia("(pointer: coarse)");
    const preference = document.querySelector<HTMLButtonElement>("[data-wrap-default]");
    const key = "proli:wrap-long-lines:v1";
    const overrides = new Map<HTMLElement, boolean>();
    let auto = false;
    try { auto = localStorage.getItem(key) === "on"; } catch { /* Session only. */ }

    // Measure each batch before writing classes. The source text never changes.
    const refresh = (blocks: HTMLElement[]) => {
        const measurements = blocks.map(pre => {
            const button = buttons.get(pre)!;
            const container = button.parentElement!;
            const code = pre.querySelector("code");
            const overflow = pre.scrollWidth > pre.clientWidth + 1;
            const wasWrapped = pre.classList.contains("code-wrapped");
            const wrapped = (overrides.get(pre) ?? auto) && (overflow || wasWrapped);
            const copyNeedsRoom = !overflow && !wrapped && touch.matches && !!container.querySelector(".copyCodeButton")
                && !!code && code.getBoundingClientRect().right > container.getBoundingClientRect().right - 48;
            return { pre, button, container, overflow, wasWrapped, wrapped, copyNeedsRoom };
        });
        for (const { pre, button, container, overflow, wasWrapped, wrapped, copyNeedsRoom } of measurements) {
            container.classList.toggle("code-copy-above", copyNeedsRoom);
            button.hidden = !overflow && !wrapped && !wasWrapped;
            if (wrapped === wasWrapped) continue;
            pre.classList.toggle("code-wrapped", wrapped);
            button.setAttribute("aria-pressed", String(wrapped));
            button.textContent = wrapped ? "取消换行" : "换行";
            if (wrapped) pre.scrollLeft = 0;
            else pre.querySelector(".code-gutter")?.replaceChildren();
        }
        for (const { pre, wrapped } of measurements) {
            if (wrapped) alignWrappedNumbers(pre);
        }
    };
    const observer = typeof ResizeObserver === "function"
        ? new ResizeObserver(entries => refresh(entries.map(entry => entry.target as HTMLElement)))
        : null;

    for (const pre of document.querySelectorAll<HTMLElement>(".main-article .article-content pre.numbered-code")) {
        const container = pre.closest(".highlight, .codeblock-plain");
        if (!container || container.querySelector(".code-wrap-toggle")) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "code-wrap-toggle";
        button.textContent = "换行";
        button.title = "切换长行自动换行";
        button.setAttribute("aria-label", "代码自动换行");
        button.setAttribute("aria-pressed", "false");
        button.hidden = true;
        container.prepend(button);
        buttons.set(pre, button);
        button.addEventListener("click", () => {
            overrides.set(pre, !pre.classList.contains("code-wrapped"));
            refresh([pre]);
        });
        observer?.observe(pre);
    }
    if (!buttons.size) return;
    const refreshAll = () => refresh([...buttons.keys()]);
    const applyPreference = () => {
        if (preference) {
            preference.disabled = false;
            preference.setAttribute("aria-pressed", String(auto));
            preference.title = auto ? "关闭长代码默认换行" : "开启长代码默认换行";
        }
        overrides.clear();
        refreshAll();
    };
    preference?.addEventListener("click", () => {
        auto = !auto;
        try { localStorage.setItem(key, auto ? "on" : "off"); } catch { /* Session only. */ }
        applyPreference();
    });
    window.addEventListener("storage", event => {
        if (event.key && event.key !== key) return;
        auto = event.newValue === "on";
        applyPreference();
    });
    applyPreference();
    touch.addEventListener("change", refreshAll);
    if (!observer) window.addEventListener("resize", refreshAll);
    document.fonts?.ready.then(refreshAll);
}

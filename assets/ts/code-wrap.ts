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
    const refresh = (pre: HTMLElement) => {
        const button = buttons.get(pre);
        if (!button) return;
        const wrapped = pre.classList.contains("code-wrapped");
        button.hidden = !wrapped && pre.scrollWidth <= pre.clientWidth + 1;
        const container = button.parentElement!;
        const code = pre.querySelector("code");
        const copyNeedsRoom = button.hidden && touch.matches && !!container.querySelector(".copyCodeButton")
            && !!code && code.getBoundingClientRect().right > container.getBoundingClientRect().right - 48;
        container.classList.toggle("code-copy-above", copyNeedsRoom);
        if (wrapped) alignWrappedNumbers(pre);
    };
    const observer = typeof ResizeObserver === "function"
        ? new ResizeObserver(entries => entries.forEach(entry => refresh(entry.target as HTMLElement)))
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
            const wrapped = pre.classList.toggle("code-wrapped");
            button.setAttribute("aria-pressed", String(wrapped));
            button.textContent = wrapped ? "取消换行" : "换行";
            if (wrapped) pre.scrollLeft = 0;
            else pre.querySelector(".code-gutter")?.replaceChildren();
            refresh(pre);
        });
        refresh(pre);
        observer?.observe(pre);
    }
    const refreshAll = () => buttons.forEach((_, pre) => refresh(pre));
    touch.addEventListener("change", refreshAll);
    if (!observer) window.addEventListener("resize", refreshAll);
    document.fonts?.ready.then(refreshAll);
}

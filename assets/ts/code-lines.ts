// The gutter is decorative. Code, selection and clipboard all keep the original text.
export function setupCodeLineNumbers() {
    const blocks = document.querySelectorAll<HTMLElement>(".article-content pre > code");
    for (const code of blocks) {
        const pre = code.parentElement!;
        if (pre.closest(".mermaid, .lntable") || code.querySelector(".ln") || pre.classList.contains("numbered-code")) continue;
        const source = code.textContent ?? "";
        if (!source) continue;

        const count = source.replace(/\r?\n$/, "").split("\n").length;
        const gutter = document.createElement("span");
        gutter.className = "code-gutter";
        gutter.setAttribute("aria-hidden", "true");
        gutter.dataset.numbers = Array.from({ length: count }, (_, i) => i + 1).join("\n");
        gutter.style.setProperty("--number-width", String(count).length + "ch");
        pre.classList.add("numbered-code");
        pre.prepend(gutter);
    }
}

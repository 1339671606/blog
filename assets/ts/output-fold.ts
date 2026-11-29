const previewLines = 8;

function isTerminalOutput(language: string, lines: string[]) {
    if (["log", "output", "console", "shell-session", "shellsession"].includes(language)) return true;
    if (!["", "bash", "sh", "shell", "text", "plaintext"].includes(language)) return false;

    // Older notes label both executable examples and captured output as bash.
    const first = lines[0].trim();
    if (/^[\w.@-]+:\s+flags=\d+</.test(first)) return true;
    const logPrefix = /^(?:\[?\d{4}-\d\d-\d\d[T ]\d\d:\d\d|[A-Z][a-z]{2}\s+\d{1,2}\s+\d\d:\d\d:\d\d\s|\[(?:INFO|WARN|ERROR|DEBUG)\])/;
    if (lines.slice(0, previewLines).filter(line => logPrefix.test(line)).length >= 3) return true;

    const prompt = /^\[[\w.-]+@[\w.-]+ [^\]]+\][#$]\s/;
    return lines.slice(0, previewLines).some(line => prompt.test(line)) &&
        !lines.slice(previewLines).some(line => prompt.test(line));
}

export function setupOutputFolds() {
    const blocks = document.querySelectorAll<HTMLElement>(".main-article .article-content pre > code");
    blocks.forEach((code, index) => {
        const pre = code.parentElement!;
        if (pre.closest(".mermaid, .lntable") || code.querySelector(".output-tail")) return;
        const text = code.textContent || "";
        const lines = text.replace(/\r?\n$/, "").split(/\r?\n/);
        const language = code.dataset.lang || [...code.classList].find(c => c.startsWith("language-"))?.slice(9) || "";
        if (lines.length < 12 || !isTerminalOutput(language, lines)) return;

        const tail = document.createElement("span");
        tail.className = "output-tail";
        tail.id = "terminal-output-tail-" + index;
        const start = code.children[previewLines];
        if (start?.matches(".line") && code.firstElementChild?.matches(".line")) {
            while (start.nextSibling) tail.append(start.nextSibling);
            tail.prepend(start);
        } else if (code.childNodes.length === 1 && code.firstChild instanceof Text) {
            let offset = 0;
            for (let i = 0; i < previewLines; i++) offset = text.indexOf("\n", offset) + 1;
            tail.append(code.firstChild.splitText(offset));
        } else {
            // Keep unfamiliar markup intact, including pre-highlighted plain text.
            return;
        }
        code.append(tail);

        const button = document.createElement("button");
        button.type = "button";
        button.className = "output-fold-toggle";
        button.setAttribute("aria-controls", tail.id);
        const setExpanded = (expanded: boolean) => {
            if (expanded) tail.removeAttribute("hidden");
            else tail.setAttribute("hidden", "until-found");
            button.setAttribute("aria-expanded", String(expanded));
            const label = expanded ? "收起输出" : "展开全部 " + lines.length + " 行";
            button.textContent = expanded ? "" : label;
            button.setAttribute("aria-label", label);
            button.title = label;
        };
        // A search result must stay visible even when it lands in the folded part.
        setExpanded(!!tail.querySelector(".search-reading-match, :target"));
        tail.addEventListener("beforematch", () => setExpanded(true));
        button.addEventListener("click", () => setExpanded(tail.hasAttribute("hidden")));
        const block = pre.closest(".highlight, .codeblock-plain") || pre;
        const frame = document.createElement("div");
        frame.className = "output-fold";
        block.before(frame);
        frame.append(block, button);
    });
}

// Use the rendered ID, including Hugo's suffix for duplicate headings.
export function setupHeadingLinks() {
    const content = document.querySelector(".article-page .main-article .article-content");
    if (!content) return;
    const base = new URL(location.pathname, location.origin);
    const feedback = document.createElement("span");
    feedback.className = "heading-copy-status";
    feedback.setAttribute("role", "status");
    document.body.append(feedback);
    let timer: number | undefined;
    const notify = (message: string) => {
        feedback.textContent = message;
        clearTimeout(timer);
        timer = window.setTimeout(() => feedback.textContent = "", 1800);
    };
    for (const heading of content.querySelectorAll<HTMLElement>("h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]")) {
        const link = document.createElement("a");
        link.className = "heading-permalink";
        link.href = base.href + "#" + encodeURIComponent(heading.id);
        link.title = "复制章节链接";
        link.setAttribute("aria-label", "复制章节链接 · " + heading.textContent!.trim());
        link.innerHTML = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
        link.addEventListener("click", async event => {
            if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            event.preventDefault();
            try {
                await navigator.clipboard.writeText(link.href);
                notify("章节链接已复制");
            } catch {
                notify("无法自动复制，请右键复制链接地址");
            }
        });
        heading.append(link);
    }
}

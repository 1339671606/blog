// Save the real heading ID, so editing text above a section does not move the bookmark.
export function setupReadingResume() {
    const link = document.querySelector<HTMLAnchorElement>("a[data-resume-key]");
    const content = document.querySelector<HTMLElement>(".main-article .article-content");
    if (!link || !content) return;
    const headings = [...content.querySelectorAll<HTMLElement>("h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]")];
    if (!headings.length) return;
    const key = link.dataset.resumeKey!;
    let stored: string | null;
    try { stored = localStorage.getItem(key); } catch { return; }
    const saved = headings.find(heading => heading.id === stored);
    if (saved && !location.hash && !new URLSearchParams(location.search).has("find")) {
        link.href = "#" + encodeURIComponent(saved.id);
        link.textContent = "继续阅读 · " + saved.textContent!.trim();
        link.hidden = false;
        link.addEventListener("click", event => {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            link.hidden = true;
            saved.scrollIntoView({ behavior: "instant", block: "start" });
            saved.tabIndex = -1;
            saved.focus({ preventScroll: true });
        });
    }
    // Only write after scrolling. Reopening at the title, or closing an idle tab,
    // must not replace the last chapter with an empty or stale position.
    let timer: number | undefined;
    const save = () => {
        if (timer === undefined) return;
        window.clearTimeout(timer);
        timer = undefined;
        if (window.scrollY <= 0) return;
        const line = Math.min(120, window.innerHeight * .2);
        let lo = 0, hi = headings.length;
        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (headings[mid].getBoundingClientRect().top <= line) lo = mid + 1;
            else hi = mid;
        }
        const id = headings[lo - 1]?.id;
        if (!id || id === stored) return;
        try { localStorage.setItem(key, id); stored = id; } catch { /* Storage can be disabled. */ }
    };
    window.addEventListener("scroll", () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(save, 180);
    }, { passive: true });
    document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
    window.addEventListener("pagehide", save);
}

// The desktop TOC, chapter drawer and saved section share a single reading line.
export function readingLine(): number {
    return Math.max(96, Math.min(120, window.innerHeight * .2));
}

export function setupScrollspy() {
    const toc = document.querySelector<HTMLElement>(".right-sidebar #TableOfContents");
    if (!toc) return;
    const chapters = [...toc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].flatMap(link => {
        const heading = document.getElementById(decodeURIComponent(link.hash.slice(1)));
        return heading ? [{ heading, link }] : [];
    });
    if (!chapters.length) return;

    let active: HTMLAnchorElement | undefined;
    let frame = 0;
    const update = () => {
        frame = 0;
        if (!toc.clientWidth) return;
        const line = readingLine();
        let lo = 0, hi = chapters.length;
        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (chapters[mid].heading.getBoundingClientRect().top <= line) lo = mid + 1;
            else hi = mid;
        }
        const next = chapters[lo - 1]?.link;
        if (next === active) return;
        active?.parentElement?.classList.remove("active-class");
        active?.removeAttribute("aria-current");
        active = next;
        if (!active) return;
        active.parentElement?.classList.add("active-class");
        active.setAttribute("aria-current", "location");
        if (toc.matches(":hover, :focus-within")) return;
        const box = toc.getBoundingClientRect();
        const item = active.getBoundingClientRect();
        if (item.top < box.top || item.bottom > box.bottom) {
            toc.scrollBy({ top: item.top - box.top + (item.height - box.height) / 2,
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
    };
    const schedule = () => {
        if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const article = document.querySelector(".main-article");
    if (article && "ResizeObserver" in window) new ResizeObserver(schedule).observe(article);
    schedule();
}

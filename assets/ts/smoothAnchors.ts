// Record the fragment before scrolling. scrollIntoView respects the sticky search offset.
export function setupSmoothAnchors() {
    document.addEventListener("click", event => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
            event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
        const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
        if (!link?.hash || link.target || link.hasAttribute("download")) return;
        let id: string;
        try { id = decodeURIComponent(link.hash.slice(1)); } catch { return; }
        const target = document.getElementById(id);
        if (!target || id === "article-outline") return;
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(null, "", link.hash);
        target.scrollIntoView({ block: "start", behavior:
            matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        if (target.matches("h1,h2,h3,h4,h5,h6")) {
            target.tabIndex = -1;
            target.focus({ preventScroll: true });
        }
    });
}

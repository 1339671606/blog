export function setupScrollableTables() {
    const wrappers = document.querySelectorAll<HTMLElement>(".article-content .table-wrapper");
    if (!wrappers.length) return;

    for (const wrapper of wrappers) {
        const table = wrapper.querySelector("table");
        if (!table) continue;
        const sync = () => {
            const range = wrapper.scrollWidth - wrapper.clientWidth;
            const overflow = range > 2;
            wrapper.toggleAttribute("data-scroll-right", overflow && wrapper.scrollLeft < range - 2);
            if (overflow) {
                wrapper.tabIndex = 0;
                wrapper.setAttribute("role", "region");
                wrapper.setAttribute("aria-label", "可横向滚动的表格");
            } else {
                wrapper.removeAttribute("tabindex");
                wrapper.removeAttribute("role");
                wrapper.removeAttribute("aria-label");
            }
        };
        wrapper.addEventListener("scroll", sync, { passive: true });
        if ("ResizeObserver" in window) {
            const observer = new ResizeObserver(sync);
            observer.observe(wrapper);
            observer.observe(table);
        } else {
            window.addEventListener("resize", sync);
        }
        sync();
    }
}

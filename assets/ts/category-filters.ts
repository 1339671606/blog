function setupCategoryFilters(nav: HTMLElement) {
    const row = nav.querySelector<HTMLElement>(".category-filter-row")!;
    const toggle = row.querySelector<HTMLButtonElement>(".category-more")!;
    const panel = nav.querySelector<HTMLElement>(".category-picker")!;
    const chips = Array.from(row.querySelectorAll<HTMLAnchorElement>(".filter-chip"));
    const current = chips.find(chip => chip.hasAttribute("aria-current"));
    const pinned = chips.filter(chip => chip === chips[0] || chip === current);

    function setExpanded(open: boolean) {
        toggle.setAttribute("aria-expanded", String(open));
        panel.hidden = !open;
    }

    function fit() {
        const width = row.getBoundingClientRect().width;
        if (!width) return;
        const focused = document.activeElement as HTMLElement | null;
        nav.classList.add("is-measuring");
        const widths = chips.map(chip => chip.getBoundingClientRect().width);
        const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
        const total = widths.reduce((sum, item) => sum + item, 0) + gap * (chips.length - 1);
        const overflow = total > width;
        const visible = new Set(pinned);
        if (overflow) {
            let remaining = width - toggle.getBoundingClientRect().width;
            chips.forEach((chip, i) => {
                if (visible.has(chip)) remaining -= widths[i] + gap;
            });
            for (const [i, chip] of chips.entries()) {
                if (visible.has(chip)) continue;
                const needed = widths[i] + gap;
                if (needed > remaining) break;
                remaining -= needed;
                visible.add(chip);
            }
        }
        chips.forEach(chip => { chip.hidden = overflow && !visible.has(chip); });
        toggle.hidden = !overflow;
        if (!overflow) setExpanded(false);
        nav.classList.remove("is-measuring");

        if (focused && nav.contains(focused) && focused.closest("[hidden]")) {
            (overflow ? toggle : current || chips[0]).focus({ preventScroll: true });
        }
    }

    nav.classList.add("is-ready");
    fit();
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(row);
    window.addEventListener("resize", fit);
    document.fonts?.ready.then(fit);
    window.addEventListener("pageshow", () => { setExpanded(false); fit(); });
    toggle.addEventListener("click", () => setExpanded(panel.hidden));
    nav.addEventListener("keydown", event => {
        if (event.key === "Escape" && !panel.hidden) {
            event.preventDefault();
            setExpanded(false);
            toggle.focus();
        }
    });
}

document.querySelectorAll<HTMLElement>(".category-filters").forEach(setupCategoryFilters);

const tagPicker = document.querySelector<HTMLDetailsElement>(".mobile-tag-picker");
if (tagPicker) {
    document.addEventListener("click", event => {
        if (tagPicker.open && event.target instanceof Node && !tagPicker.contains(event.target)) tagPicker.open = false;
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && tagPicker.open) {
            tagPicker.open = false;
            tagPicker.querySelector("summary")?.focus();
        }
    });
    window.addEventListener("pageshow", () => { tagPicker.open = false; });
}

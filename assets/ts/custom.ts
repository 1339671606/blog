import Stack from "./main";
import { setupArticleGallery } from "./article-gallery";
import { setupCodeLineNumbers } from "./code-lines";
import { setupReadingNavigation } from "./reading-navigation";
import { setupSearchTarget } from "./search-target";
import { setupHeadingLinks } from "./heading-links";
import { setupReadingResume } from "./reading-resume";
import { setupScrollableTables } from "./table-scroll";
import { setupOutputFolds } from "./output-fold";

function setupMobileMenu() {
    const toggle = document.getElementById("mobile-nav-toggle");
    const menu = document.getElementById("main-menu");
    if (!toggle || !menu) return;

    const mobile = matchMedia("(max-width: 767px)");
    const setOpen = (open: boolean) => {
        menu.classList.toggle("show", open);
        toggle.classList.toggle("is-active", open);
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
    };

    toggle.addEventListener("click", () => setOpen(!menu.classList.contains("show")));
    menu.addEventListener("click", (event) => {
        if (mobile.matches && event.target instanceof Element && event.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && mobile.matches && menu.classList.contains("show")) {
            setOpen(false);
            toggle.focus();
        }
    });
    mobile.addEventListener("change", () => setOpen(false));
    window.addEventListener("pageshow", () => setOpen(false));
}

function setupVisibleAccents() {
    const accents = document.querySelectorAll<HTMLElement>(".welcome-circuit, .arrival-seal");
    if (!accents.length || !("IntersectionObserver" in window) ||
        matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (entry.intersectionRatio < .5) continue;
            entry.target.classList.add("has-entered");
            observer.unobserve(entry.target);
        }
    }, { threshold: .5 });

    for (const accent of accents) {
        const disclosure = accent.closest("details");
        if (disclosure && !disclosure.open) {
            disclosure.addEventListener("toggle", () => {
                if (disclosure.open) observer.observe(accent);
            }, { once: true });
        } else {
            observer.observe(accent);
        }
    }
}

/* Project reading controls. Stack retains its TOC, code-copy and image behavior. */
function setupReadingTools() {
    const tools = document.querySelector<HTMLElement>(".reading-tools");
    if (!tools) return;
    const toggle = tools.querySelector<HTMLButtonElement>("[data-tools-toggle]")!;
    const compact = matchMedia("(max-width: 1023px)");
    const setExpanded = (open: boolean) => {
        tools.classList.toggle("is-expanded", open);
        toggle.setAttribute("aria-expanded", String(open));
    };
    toggle.addEventListener("click", () => setExpanded(!tools.classList.contains("is-expanded")));
    compact.addEventListener("change", () => setExpanded(false));
    document.addEventListener("click", event => {
        if (!tools.classList.contains("is-expanded") || toggle.contains(event.target as Node)) return;
        setExpanded(false);
    });
    tools.addEventListener("focusout", event => {
        if (event.relatedTarget && !tools.contains(event.relatedTarget as Node)) setExpanded(false);
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape" || !tools.classList.contains("is-expanded")) return;
        event.preventDefault();
        setExpanded(false);
        toggle.focus({ preventScroll: true });
    });
    const hasRelatedNotes = document.documentElement.classList.contains("reading-navigation-ready")
        && !!tools.querySelector('[data-reading-open="notes"]');
    const headingToggle = document.querySelector<HTMLButtonElement>("[data-reader-toggle]");
    const floatingToggle = tools.querySelector<HTMLButtonElement>("[data-reader-floating]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const behavior = (): ScrollBehavior => reduced.matches ? "auto" : "smooth";
    let queued = false;
    const update = () => {
        const nearTop = window.scrollY < Math.min(600, window.innerHeight * 0.75);
        tools.classList.toggle("at-article-start", nearTop);
        const showFloating = !!headingToggle && headingToggle.getBoundingClientRect().bottom <= 0;
        if (floatingToggle) floatingToggle.hidden = !showFloating;
        tools.hidden = nearTop && !hasRelatedNotes && !showFloating;
        queued = false;
    };
    window.addEventListener("scroll", () => {
        if (!queued) { queued = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener("resize", update);
    if (headingToggle && "IntersectionObserver" in window) {
        new IntersectionObserver(update).observe(headingToggle);
    }
    tools.querySelector<HTMLButtonElement>("[data-reading-top]")?.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: behavior() });
        const title = document.querySelector<HTMLElement>(".article-header .article-title");
        if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    });
    update();
}
function setupReaderMode() {
    const toggle = document.querySelector<HTMLButtonElement>("[data-reader-toggle]");
    if (!toggle) return;
    const root = document.documentElement;
    const floating = document.querySelector<HTMLButtonElement>("[data-reader-floating]");
    const controls = floating ? [toggle, floating] : [toggle];
    const focused = () => root.dataset.readerMode === "focus";
    const sync = () => {
        const active = focused();
        for (const button of controls) {
            button.setAttribute("aria-pressed", String(active));
            button.setAttribute("aria-label", active ? "退出沉浸阅读" : "开启沉浸阅读");
            button.title = active ? "退出沉浸阅读（Esc）" : "开启沉浸阅读";
        }
    };
    const setMode = (active: boolean) => {
        const anchor = [...document.querySelectorAll<HTMLElement>(".article-content > *")]
            .find(el => { const r = el.getBoundingClientRect(); return r.bottom > 90 && r.top < innerHeight; });
        const oldTop = anchor?.getBoundingClientRect().top;
        const keepPosition = scrollY > 150;
        root.dataset.readerMode = active ? "focus" : "normal";
        try { localStorage.setItem(toggle.dataset.readerKey!, active ? "focus" : "normal"); } catch (_) { }
        sync();
        if (anchor && oldTop !== undefined && keepPosition) {
            window.scrollBy({top:anchor.getBoundingClientRect().top - oldTop, behavior:"auto"});
        }
    };
    controls.forEach(button => button.addEventListener("click", () => setMode(!focused())));
    document.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.key !== "Escape" || !focused() || document.querySelector(".pswp--open, .reading-drawer[open]")) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
        setMode(false);
        (floating && !floating.hidden ? floating : toggle).focus({ preventScroll: true });
    });
    window.addEventListener("storage", event => {
        if (event.key === toggle.dataset.readerKey) {
            root.dataset.readerMode = event.newValue === "focus" ? "focus" : "normal";
            sync();
        }
    });
    sync();
}

function setupSchemeButton() {
    const primary = document.querySelector<HTMLButtonElement>("button#dark-mode-toggle");
    const buttons = [...document.querySelectorAll<HTMLButtonElement>("button.scheme-toggle")];
    if (!buttons.length) return;
    const sync = () => {
        const dark = document.documentElement.dataset.scheme === "dark";
        const label = dark ? "切换为浅色模式" : "切换为暗色模式";
        for (const button of buttons) {
            const visibleLabel = button.querySelector<HTMLElement>(".scheme-toggle-label");
            if (visibleLabel) {
                visibleLabel.textContent = dark ? "浅色模式" : "暗色模式";
            }
            button.setAttribute("aria-pressed", String(dark));
            button.setAttribute("aria-label", label);
            button.title = label;
        }
    };
    buttons.forEach(button => {
        if (button.hasAttribute("data-scheme-proxy")) {
            button.addEventListener("click", () => primary?.click());
        }
    });
    window.addEventListener("onColorSchemeChange", sync);
    sync();
}

function setupSearchShortcut() {
    document.addEventListener("keydown", event => {
        if (event.defaultPrevented || event.isComposing) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest("input, textarea, select, [contenteditable=true]")) return;
        if (document.querySelector(".pswp--open, .reading-drawer[open], .mermaid-modal.active")) return;

        const isSlash = event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey;
        const isModK = event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
        if (!isSlash && !isModK) return;

        const searchInput = document.querySelector<HTMLInputElement>("#blog-search-query");
        if (searchInput) {
            event.preventDefault();
            searchInput.focus();
            searchInput.select();
            return;
        }
        const searchPage = document.querySelector<HTMLLinkElement>('link[rel="search"]');
        if (searchPage) {
            event.preventDefault();
            const destination = new URL(searchPage.href);
            destination.hash = "blog-search-query";
            window.location.assign(destination.href);
        }
    });
}

function setupProjectUI() {
    setupMobileMenu();
    setupArticleGallery();
    setupVisibleAccents();
    setupReadingNavigation();
    setupReadingTools();
    setupScrollableTables();
    setupReaderMode();
    setupSchemeButton();
    setupReadingResume();
    setupSearchTarget();
    setupOutputFolds();
    setupCodeLineNumbers();
    setupHeadingLinks();
    setupSearchShortcut();
    Stack.init();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupProjectUI);
else setupProjectUI();
export {};

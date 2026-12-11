import gallery from "./gallery";
import { viewerCore, viewerStyle } from "@params";

function loadStyle() {
    return new Promise<void>((resolve, reject) => {
        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = viewerStyle;
        css.onload = () => resolve();
        css.onerror = () => { css.remove(); reject(new Error("PhotoSwipe CSS unavailable")); };
        document.head.appendChild(css);
    });
}

export function setupArticleGallery() {
    const container = document.querySelector<HTMLElement>(".article-content");
    if (!container?.querySelector("img.gallery-image, figure a.image-link")) return;

    // Stack builds captions and links from the original PNG, independently of srcset.
    // Retry the original if a browser cannot decode a generated preview.
    container.querySelectorAll<HTMLImageElement>("img.gallery-image[srcset]").forEach(image => {
        const original = () => image.removeAttribute("srcset");
        if (image.complete && !image.naturalWidth) original();
        else image.addEventListener("error", original, { once: true });
    });
    gallery(container);
    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>("figure a.image-link"));
    if (!links.length) return;

    let style: Promise<void> | undefined;
    let opening = false;
    container.addEventListener("click", async event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
            event.shiftKey || event.altKey || !(event.target instanceof Element)) return;
        const link = event.target.closest<HTMLAnchorElement>("a.image-link");
        if (!link || !links.includes(link)) return;
        event.preventDefault();
        if (opening) return;
        opening = true;
        link.setAttribute("aria-busy", "true");
        try {
            style ??= loadStyle().catch(error => { style = undefined; throw error; });
            const [{ default: PhotoSwipe }] = await Promise.all([import(viewerCore), style]);
            const viewer = new PhotoSwipe({ dataSource: links, index: links.indexOf(link) });
            viewer.init();
        } catch {
            // The original file is still usable when the external viewer fails.
            window.location.assign(link.href);
        } finally {
            opening = false;
            link.removeAttribute("aria-busy");
        }
    });
}

import { escapeRegExp, queryTerms, patternFor, termPattern } from "./search-terms";

interface SearchSection { title: string; anchor: string; content?: string; code?: string; }
interface SearchEntry {
    sections?: SearchSection[];
    title: string; permalink: string; content?: string; prose: string;
    date: string; dateLabel: string; draft: boolean; categories: string[]; tags: string[];
}
function countMatches(text: string, pattern: RegExp): number {
    return [...text.matchAll(pattern)].length;
}
function appendHighlighted(target: HTMLElement, text: string, pattern: RegExp) {
    let offset = 0;
    for (const match of text.matchAll(pattern)) {
        const index = match.index!;
        target.append(document.createTextNode(text.slice(offset, index)));
        const mark = document.createElement("mark");
        mark.textContent = match[0];
        target.append(mark);
        offset = index + match[0].length;
    }
    target.append(document.createTextNode(text.slice(offset)));
}
function excerptFor(entry: SearchEntry, pattern: RegExp): string {
    const prose = entry.prose || "";
    const content = entry.content || "";
    const useProse = countMatches(prose, pattern) > 0 || countMatches(content, pattern) === 0;
    const text = (useProse ? prose || content : content)
        .replace(/[\u2500-\u259f]+/g, " ").replace(/\s+/g, " ").trim();
    const first = text.matchAll(pattern).next().value;
    const start = first ? Math.max(0, first.index! - 35) : 0;
    const end = Math.min(text.length, start + 190);
    return (start ? "… " : "") + text.slice(start, end) + (end < text.length ? " …" : "");
}
function rankEntries(data: SearchEntry[], query: string, allowPartial: boolean) {
    const terms = queryTerms(query);
    const loose = terms.map(term => new RegExp(escapeRegExp(term), "i"));
    const exact = terms.map(term => new RegExp(termPattern(term), "i"));
    const normalized = query.toLowerCase().replace(/\s+/g, " ");
    const rank = (entry: SearchEntry, patterns: RegExp[]) => {
        const taxonomy = [...entry.categories, ...entry.tags].join(" ");
        const sections = entry.sections || [];
        const body = entry.content ?? sections.map(s => s.content || s.title).join("\n");
        const all = [entry.title, taxonomy, body].join("\n");
        if (!patterns.every(p => p.test(all))) return;
        let best: SearchSection | undefined;
        let bestScore = 0;
        for (const section of sections) {
            let score = 0;
            for (const pattern of patterns) {
                const heading = pattern.test(section.title);
                if (!heading && !pattern.test(section.content || "")) continue;
                const command = pattern.test(section.code || "");
                // Matching more terms beats repeating one term many times.
                const occurrences = countMatches(section.content || "", new RegExp(pattern.source, "gi"));
                score += 100 + (heading ? 40 : command ? 20 : 0) + Math.min(occurrences, 10);
            }
            if (score && section.title.toLowerCase() === normalized) score += 25;
            if (score > bestScore) { bestScore = score; best = section; }
        }
        const title = entry.title.trim().toLowerCase().replace(/\s+/g, " ");
        const score = bestScore + patterns.filter(p => p.test(title)).length * 80
            + patterns.filter(p => p.test(taxonomy)).length * 12;
        return { entry, section: best, score, exactTitle: title === normalized };
    };
    const collect = (patterns: RegExp[]) => data.map(entry => rank(entry, patterns))
        .filter((hit): hit is NonNullable<typeof hit> => !!hit)
        .sort((a, b) => Number(b.exactTitle) - Number(a.exactTitle) || b.score - a.score);
    // For short commands, prefer the literal case ("ss" vs. the process state "Ss").
    if (/^[a-z]{2}$/.test(query)) {
        const literal = collect([new RegExp(exact[0].source)]);
        if (literal.length) return { hits: literal, partial: false, pattern: new RegExp(exact[0].source, "g") };
    }
    const matches = collect(exact);
    const partial = allowPartial && !matches.length && terms.some(term => /^\w+$/.test(term));
    return { hits: partial ? collect(loose) : matches, partial,
        pattern: partial ? patternFor(query) : new RegExp(terms.map(termPattern).join("|"), "gi") };
}
function renderSearchEntry(entry: SearchEntry, pattern: RegExp, query: string, section?: SearchSection): HTMLElement {
    const article = document.createElement("article");
    article.className = "blog-search-card";
    const title = document.createElement("h2");
    const titleLink = document.createElement("a");
    titleLink.href = entry.permalink;
    appendHighlighted(titleLink, entry.title, pattern);
    title.append(titleLink);
    article.append(title);
    const meta = document.createElement("div");
    meta.className = "blog-search-meta";
    if (entry.date) {
        const time = document.createElement("time");
        time.dateTime = entry.date;
        time.textContent = (entry.dateLabel || "发布日期") + "：" + entry.date;
        meta.append(time);
    }
    if (entry.categories?.length) {
        const category = document.createElement("span");
        category.textContent = entry.categories[0];
        meta.append(category);
    }
    if (entry.draft) {
        const draft = document.createElement("span");
        draft.className = "collection-draft";
        draft.textContent = "草稿";
        meta.append(draft);
    }
    article.append(meta);
    article.append(document.createElement("p"));
    updateSearchDetails(article, entry, pattern, query, section);
    return article;
}
function updateSearchDetails(article: HTMLElement, entry: SearchEntry, pattern: RegExp, query: string, section?: SearchSection) {
    const excerpt = article.querySelector("p")!;
    let link = article.querySelector<HTMLAnchorElement>(".blog-search-section");
    if (section) {
        const destination = new URL(entry.permalink, document.baseURI);
        destination.searchParams.set("find", query.slice(0, 160));
        destination.hash = section.anchor;
        if (!link) {
            link = document.createElement("a");
            link.className = "blog-search-section";
            excerpt.before(link);
        }
        link.href = destination.href;
        link.textContent = "命中章节 · " + section.title + " →";
    } else {
        link?.remove();
    }
    const source = section?.content ? { ...entry, content: section.content, prose: section.content } : entry;
    excerpt.replaceChildren();
    appendHighlighted(excerpt, excerptFor(source, pattern), pattern);
}
function setupSearch(root: HTMLElement) {
    const form = root.querySelector<HTMLFormElement>("form")!;
    const input = form.querySelector<HTMLInputElement>("input")!;
    const clearBtn = form.querySelector<HTMLButtonElement>("[data-search-clear]");
    const results = root.querySelector<HTMLElement>("[data-search-results]")!;
    const status = root.querySelector<HTMLElement>("[data-search-status]")!;
    const empty = root.querySelector<HTMLElement>("[data-search-empty]")!;
    const quick: SearchEntry[] = JSON.parse(root.querySelector("[data-search-quick]")?.textContent || "[]");
    let index: Promise<SearchEntry[]> | undefined;
    let revision = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const syncClear = () => { if (clearBtn) clearBtn.hidden = input.value.length === 0; };
    const getIndex = () => {
        if (!index) {
            index = fetch(form.dataset.json!)
                .then(response => { if (!response.ok) throw new Error("Search index unavailable"); return response.json(); })
                .then(data => { if (!Array.isArray(data)) throw new Error("Invalid search index"); return data as SearchEntry[]; })
                .catch(error => { index = undefined; throw error; });
        }
        return index;
    };
    let selected: HTMLElement | undefined;
    let renderedQuery = "";
    let failed = false;
    const select = (card?: HTMLElement) => {
        selected?.classList.remove("is-selected");
        selected = card;
        selected?.classList.add("is-selected");
        if (selected) {
            selected.scrollIntoView({ block: "nearest" });
            status.textContent = "第 " + (Array.from(results.children).indexOf(selected) + 1)
                + " / " + results.childElementCount + " 篇 · " + selected.querySelector("h2")!.textContent;
        }
    };
    const search = async (updateURL = true) => {
        syncClear();
        const query = input.value.trim();
        const current = ++revision;
        if (updateURL) {
            const url = new URL(window.location.href);
            if (query) url.searchParams.set("keyword", query); else url.searchParams.delete("keyword");
            window.history.replaceState(null, "", url);
        }
        select();
        failed = false;
        renderedQuery = query;
        results.replaceChildren();
        empty.hidden = true;
        if (!query) { status.textContent = "输入关键词开始搜索。"; return; }
        const cards = new Map<string, HTMLElement>();
        const show = (data: SearchEntry[]) => {
            const { hits, pattern, partial } = rankEntries(data, query, data !== quick);
            const focused = document.activeElement;
            const stale = new Set(cards.keys());
            hits.forEach(({ entry, section }, index) => {
                let card = cards.get(entry.permalink);
                if (!card) {
                    card = renderSearchEntry(entry, pattern, query, section);
                    cards.set(entry.permalink, card);
                } else {
                    updateSearchDetails(card, entry, pattern, query, section);
                }
                stale.delete(entry.permalink);
                const before = results.children[index];
                if (before !== card) results.insertBefore(card, before || null);
            });
            for (const key of stale) {
                cards.get(key)!.remove();
                cards.delete(key);
            }
            if (focused instanceof HTMLElement && results.contains(focused) && focused !== document.activeElement)
                focused.focus({ preventScroll: true });
            if (selected && !selected.isConnected) select();
            return partial;
        };
        show(quick);
        status.textContent = cards.size ? "已找到 " + cards.size + " 篇笔记，正在搜索全文…" : "正在搜索全文…";
        try {
            const data = await getIndex();
            if (current !== revision) return;
            const partial = show(data);
            status.textContent = cards.size
                ? "找到 " + cards.size + " 篇笔记" + (partial ? "（部分匹配）" : "")
                : (queryTerms(query).length > 1 ? "没有同时包含所有关键词的笔记" : "没有找到匹配结果");
            if (selected) select(selected);
            empty.hidden = cards.size > 0;
        } catch {
            if (current !== revision) return;
            failed = true;
            status.textContent = cards.size
                ? "已显示标题、分类、标签和小节的匹配结果。全文暂时不可用，可按回车重试。"
                : "全文搜索暂时不可用，可按回车重试。";
        }
    };
    input.addEventListener("focus", () => { void getIndex().catch(() => {}); });
    form.addEventListener("submit", event => {
        event.preventDefault();
        clearTimeout(timer);
        void search();
    });
    clearBtn?.addEventListener("click", () => {
        clearTimeout(timer);
        input.value = "";
        syncClear();
        void search();
        input.focus();
    });
    root.querySelector<HTMLButtonElement>("[data-search-example]")?.addEventListener("click", event => {
        clearTimeout(timer);
        input.value = (event.currentTarget as HTMLButtonElement).value;
        void search();
    });
    const schedule = () => {
        revision++;
        syncClear();
        clearTimeout(timer);
        timer = setTimeout(() => { void search(); }, 60);
    };
    input.addEventListener("input", event => { if (!(event as InputEvent).isComposing) schedule(); else syncClear(); });
    input.addEventListener("compositionstart", () => { revision++; clearTimeout(timer); });
    input.addEventListener("compositionend", schedule);
    input.addEventListener("keydown", event => {
        if (event.isComposing || event.altKey || event.shiftKey) return;
        if (event.key === "Escape") {
            event.preventDefault();
            if (!input.value) { input.blur(); return; }
            clearTimeout(timer);
            input.value = "";
            void search();
            return;
        }
        if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key) || !input.value.trim()) return;
        if (renderedQuery !== input.value.trim()) {
            clearTimeout(timer);
            void search();
        }
        if (event.key === "Enter") {
            if (failed && !selected) return; // Submit retries the full index.
            event.preventDefault();
            const link = (selected || results.firstElementChild)?.querySelector<HTMLAnchorElement>("h2 a");
            if (!link) return;
            if (event.ctrlKey || event.metaKey) window.open(link.href, "_blank", "noopener");
            else link.click();
            return;
        }
        if (!results.childElementCount || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        const down = event.key === "ArrowDown";
        const next = down ? selected?.nextElementSibling : selected?.previousElementSibling;
        select((next || (down ? results.firstElementChild : results.lastElementChild)) as HTMLElement);
    });
    window.addEventListener("popstate", () => {
        clearTimeout(timer);
        input.value = new URL(window.location.href).searchParams.get("keyword") || "";
        syncClear();
        void search(false);
    });
    const url = new URL(window.location.href);
    const initialQuery = url.searchParams.get("keyword") || "";
    if (!input.value) input.value = initialQuery;
    if (document.activeElement === input) void getIndex().catch(() => {});
    if (url.hash === "#" + input.id) {
        input.focus();
        input.select();
        url.hash = "";
        history.replaceState(history.state, "", url);
    }
    syncClear();
    void search(input.value !== initialQuery);
}
function initSearch() {
    document.querySelectorAll<HTMLElement>("[data-blog-search]").forEach(setupSearch);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSearch);
else initSearch();
export {};

interface SearchSection { title: string; anchor: string; content: string; }
interface SearchEntry {
    sections?: SearchSection[];
    title: string; permalink: string; content: string; prose: string;
    date: string; dateLabel: string; draft: boolean; categories: string[]; tags: string[];
}
function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function queryTerms(query: string): string[] {
    return [...new Set(query.trim().split(/\s+/).filter(Boolean))];
}
function patternFor(query: string): RegExp {
    return new RegExp(queryTerms(query).map(escapeRegExp).join("|"), "gi");
}
function termPatternsFor(query: string): RegExp[] {
    return queryTerms(query).map(term => new RegExp(escapeRegExp(term), "gi"));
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
    const useProse = countMatches(prose, pattern) > 0 || countMatches(entry.content, pattern) === 0;
    const text = (useProse ? prose || entry.content : entry.content)
        .replace(/[\u2500-\u259f]+/g, " ").replace(/\s+/g, " ").trim();
    const first = text.matchAll(pattern).next().value;
    const start = first ? Math.max(0, first.index! - 35) : 0;
    const end = Math.min(text.length, start + 190);
    return (start ? "… " : "") + text.slice(start, end) + (end < text.length ? " …" : "");
}
function bestSection(entry: SearchEntry, query: string): SearchSection | undefined {
    const terms = query.trim().split(/\s+/).filter(Boolean).map(patternFor);
    return (entry.sections || []).map(section => ({ section, score:
        terms.filter(pattern => countMatches(section.content, pattern) > 0).length * 100
        + terms.filter(pattern => countMatches(section.title, pattern) > 0).length * 15
        + Math.min(countMatches(section.content, patternFor(query)), 20)
    })).filter(result => result.score > 0).sort((a, b) => b.score - a.score)[0]?.section;
}
function renderSearchEntry(entry: SearchEntry, pattern: RegExp, query: string): HTMLElement {
    const article = document.createElement("article");
    article.className = "blog-search-card";
    const title = document.createElement("h2");
    const titleLink = document.createElement("a");
    titleLink.href = entry.permalink;
    appendHighlighted(titleLink, entry.title, pattern);
    title.append(titleLink);
    article.append(title);
    const section = bestSection(entry, query);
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
    if (section) {
        const destination = new URL(titleLink.href);
        destination.searchParams.set("find", query.slice(0, 160));
        destination.hash = section.anchor;
        const sectionLink = document.createElement("a");
        sectionLink.className = "blog-search-section";
        sectionLink.href = destination.href;
        sectionLink.textContent = "命中章节 · " + section.title + " →";
        article.append(sectionLink);
    }
    const excerpt = document.createElement("p");
    appendHighlighted(excerpt, excerptFor(section ? { ...entry, content: section.content, prose: section.content } : entry, pattern), pattern);
    article.append(excerpt);
    return article;
}
function setupSearch(root: HTMLElement) {
    const form = root.querySelector<HTMLFormElement>("form")!;
    const input = form.querySelector<HTMLInputElement>("input")!;
    const clearBtn = form.querySelector<HTMLButtonElement>("[data-search-clear]");
    const results = root.querySelector<HTMLElement>("[data-search-results]")!;
    const status = root.querySelector<HTMLElement>("[data-search-status]")!;
    const empty = root.querySelector<HTMLElement>("[data-search-empty]")!;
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
    const search = async (updateURL = true) => {
        syncClear();
        const query = input.value.trim();
        const current = ++revision;
        if (updateURL) {
            const url = new URL(window.location.href);
            if (query) url.searchParams.set("keyword", query); else url.searchParams.delete("keyword");
            window.history.replaceState(null, "", url);
        }
        results.replaceChildren();
        empty.hidden = true;
        if (!query) { status.textContent = "输入关键词开始搜索。"; return; }
        status.textContent = "正在搜索…";
        try {
            const data = await getIndex();
            if (current !== revision) return;
            const pattern = patternFor(query);
            const termPatterns = termPatternsFor(query);
            const normalizedQuery = query.replace(/\s+/g, " ").toLowerCase();
            const matches = data.flatMap(entry => {
                const taxonomy = (entry.categories || []).concat(entry.tags || []).join(" ");
                const haystack = `${entry.title}\n${taxonomy}\n${entry.content}`;
                const allMatched = termPatterns.every(term => countMatches(haystack, term) > 0);
                if (!allMatched) return [];
                return [{
                    entry,
                    exactTitle: entry.title.trim().replace(/\s+/g, " ").toLowerCase() === normalizedQuery,
                    score: countMatches(entry.title, pattern) * 10
                        + countMatches(taxonomy, pattern) * 5
                        + countMatches(entry.content, pattern),
                }];
            }).sort((a, b) => Number(b.exactTitle) - Number(a.exactTitle) || b.score - a.score);
            for (const result of matches) results.append(renderSearchEntry(result.entry, pattern, query));
            status.textContent = matches.length
                ? "找到 " + matches.length + " 篇笔记"
                : (termPatterns.length > 1 ? "没有同时包含所有关键词的笔记" : "没有找到匹配结果");
            empty.hidden = matches.length > 0;
        } catch {
            if (current === revision) status.textContent = "搜索暂时不可用，请刷新页面后再试。";
        }
    };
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
        syncClear();
        clearTimeout(timer);
        timer = setTimeout(() => { void search(); }, 160);
    };
    input.addEventListener("input", event => { if (!(event as InputEvent).isComposing) schedule(); else syncClear(); });
    input.addEventListener("compositionend", schedule);
    input.addEventListener("keydown", event => {
        if (event.key === "Escape" && input.value) {
            event.preventDefault();
            clearTimeout(timer);
            input.value = "";
            syncClear();
            void search();
        }
    });
    window.addEventListener("popstate", () => {
        clearTimeout(timer);
        input.value = new URL(window.location.href).searchParams.get("keyword") || "";
        syncClear();
        void search(false);
    });
    const url = new URL(window.location.href);
    input.value = url.searchParams.get("keyword") || "";
    if (url.hash === "#" + input.id) {
        input.focus();
        input.select();
        url.hash = "";
        history.replaceState(history.state, "", url);
    }
    syncClear();
    void search(false);
}
function initSearch() {
    document.querySelectorAll<HTMLElement>("[data-blog-search]").forEach(setupSearch);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSearch);
else initSearch();
export {};

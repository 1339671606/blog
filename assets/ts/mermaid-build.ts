declare const mermaid: {
    startOnLoad: boolean;
    initialize(config: Record<string, any>): void;
    render(id: string, source: string, container: HTMLElement): Promise<{ svg: string }>;
};

interface MermaidConfig {
    transparentBackground?: boolean;
    lightTheme?: string;
    darkTheme?: string;
    lightThemeVariables?: Record<string, any>;
    darkThemeVariables?: Record<string, any>;
    securityLevel?: string;
    look?: string;
    htmlLabels?: boolean;
    maxTextSize?: number;
    maxEdges?: number;
    fontSize?: number;
    fontFamily?: string;
    curve?: string;
    logLevel?: number;
    sequence?: Record<string, any>;
    flowchart?: Record<string, any>;
}

type Scheme = 'light' | 'dark';

const DEFAULT_FONT_FAMILY = '"PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif';
const MEASUREMENT_CSS = [
    'foreignObject > div { white-space: break-spaces !important; word-break: keep-all; overflow-wrap: anywhere; }',
    '.node foreignObject > div { max-width: 240px !important; }',
    '.nodeLabel p, .edgeLabel p { margin: 0 !important; }',
    '.edgeLabel, .labelBkg { opacity: 1 !important; }',
    '.edgeLabel .labelBkg { padding: 0 4px; border-radius: 3px; }',
].join('\n');

function buildThemeConfig(cfg: MermaidConfig, scheme: Scheme) {
    const isLight = scheme === 'light';
    const theme = isLight ? (cfg.lightTheme ?? 'base') : (cfg.darkTheme ?? 'base');
    const vars = isLight ? (cfg.lightThemeVariables ?? {}) : (cfg.darkThemeVariables ?? {});
    const paper = isLight ? '#faf9f5' : '#151210';
    const ink = isLight ? '#2b2621' : '#e8dfd5';
    const muted = isLight ? '#72695e' : '#a7998b';
    const fill = isLight ? '#fffdf9' : '#221d19';
    const border = isLight ? '#d9cdbf' : '#4a3e35';
    const accent = isLight ? '#bc6a3a' : '#d59567';
    const accentFill = isLight ? '#f8ebe1' : '#33241b';
    const accentBorder = isLight ? '#e3bfa4' : '#7a523a';
    const line = isLight ? '#a39382' : '#8c7b6c';
    const clusterFill = isLight ? 'rgba(243, 237, 229, 0.45)' : 'rgba(42, 35, 30, 0.45)';
    const clusterBorder = isLight ? '#dccfbf' : '#45392f';
    const noteFill = isLight ? '#fbf4e7' : '#2a2219';
    const noteBorder = isLight ? '#e8d6b9' : '#5e4a35';
    const fontFamily = cfg.fontFamily ?? DEFAULT_FONT_FAMILY;
    return {
        theme,
        themeVariables: {
            darkMode: !isLight, background: paper,
            fontFamily, fontSize: `${cfg.fontSize ?? 16}px`,
            primaryColor: fill, primaryTextColor: ink, primaryBorderColor: border,
            secondaryColor: accentFill, secondaryTextColor: ink, secondaryBorderColor: accentBorder,
            tertiaryColor: clusterFill, tertiaryTextColor: muted, tertiaryBorderColor: clusterBorder,
            textColor: ink, lineColor: line, mainBkg: fill,
            nodeBorder: border, nodeTextColor: ink, clusterBkg: clusterFill, clusterBorder,
            edgeLabelBackground: paper,
            actorBkg: fill, actorBorder: border, actorTextColor: ink, actorLineColor: border,
            signalColor: line, signalTextColor: ink,
            noteBkgColor: noteFill, noteBorderColor: noteBorder, noteTextColor: ink,
            labelBoxBkgColor: accentFill, labelBoxBorderColor: accentBorder, labelTextColor: accent,
            loopTextColor: muted, activationBkgColor: accentFill, activationBorderColor: accentBorder,
            ...vars,
        },
    };
}

function buildBaseConfig(cfg: MermaidConfig): Record<string, any> {
    const fontFamily = cfg.fontFamily ?? DEFAULT_FONT_FAMILY;
    const base: Record<string, any> = {
        startOnLoad: false,
        securityLevel: cfg.securityLevel ?? 'strict',
        look: cfg.look ?? 'classic',
        fontFamily,
        themeCSS: MEASUREMENT_CSS,
        flowchart: {
            htmlLabels: cfg.htmlLabels ?? true, useMaxWidth: true,
            wrappingWidth: 240, curve: cfg.curve ?? 'basis',
            ...cfg.flowchart,
        },
        sequence: {
            useMaxWidth: true, wrap: true, wrapPadding: 10,
            diagramMarginX: 18, diagramMarginY: 14,
            width: 156, height: 56, actorMargin: 140, boxMargin: 12,
            noteMargin: 8, messageMargin: 40, mirrorActors: false,
            actorFontFamily: fontFamily, messageFontFamily: fontFamily, noteFontFamily: fontFamily,
            actorFontSize: cfg.fontSize ?? 16, messageFontSize: cfg.fontSize ?? 16, noteFontSize: cfg.fontSize ?? 16,
            ...cfg.sequence,
        },
        gantt: { useWidth: 800 },
    };
    const optional: (keyof MermaidConfig)[] = ['maxTextSize', 'maxEdges', 'fontSize', 'fontFamily', 'logLevel'];
    for (const key of optional) {
        if (cfg[key] != null) base[key] = cfg[key];
    }
    return base;
}

function labelsForBox(box: SVGGraphicsElement): SVGGraphicsElement[] {
    const selector = box.matches('rect.note') ? 'text.noteText' : 'text.actor';
    const labels: SVGGraphicsElement[] = [];
    for (let label = box.nextElementSibling; label?.matches(selector); label = label.nextElementSibling) {
        labels.push(label as SVGGraphicsElement);
    }
    return labels;
}

function boundsForLabels(labels: SVGGraphicsElement[]) {
    const boxes = labels.map(label => label.getBBox()).filter(box => box.width && box.height);
    if (!boxes.length) return null;
    const x = Math.min(...boxes.map(box => box.x));
    const y = Math.min(...boxes.map(box => box.y));
    return {
        x, y,
        width: Math.max(...boxes.map(box => box.x + box.width)) - x,
        height: Math.max(...boxes.map(box => box.y + box.height)) - y,
    };
}

function alignSequenceBoxes(svg: SVGSVGElement) {
    const lifelines = Array.from(svg.querySelectorAll<SVGGraphicsElement>('.actor-line'))
        .map(line => line.getBBox().x);
    if (!lifelines.length) return;

    svg.querySelectorAll<SVGGraphicsElement>('rect.note').forEach(box => {
        const text = boundsForLabels(labelsForBox(box));
        if (!text) return;
        const original = box.getBBox();
        const covered = lifelines.filter(x => x >= original.x && x <= original.x + original.width);
        // Preserve the note's scope: an annotation over two actors must cross both lifelines.
        const span = covered.length >= 2 ? Math.max(...covered) - Math.min(...covered) : 0;
        const center = covered.length >= 2
            ? (Math.min(...covered) + Math.max(...covered)) / 2
            : original.x + original.width / 2;
        const width = Math.min(original.width, Math.ceil(Math.max(text.width + 24, span + 24)));
        const height = Math.min(original.height, Math.ceil(text.height + 14));
        box.setAttribute('x', String(center - width / 2));
        box.setAttribute('y', String(original.y + (original.height - height) / 2));
        box.setAttribute('width', String(width));
        box.setAttribute('height', String(height));
    });

    svg.querySelectorAll<SVGGraphicsElement>('rect.actor, rect.note').forEach(box => {
        const labels = labelsForBox(box);
        const text = boundsForLabels(labels);
        if (!text) return;
        const bounds = box.getBBox();
        const x = bounds.x + bounds.width / 2 - text.x - text.width / 2;
        const y = bounds.y + bounds.height / 2 - text.y - text.height / 2;
        labels.forEach(label => label.setAttribute('transform', `translate(${x}, ${y})`));
    });
}

function prepareDiagram(el: HTMLElement) {
    const svg = el.querySelector<SVGSVGElement>('svg');
    if (!svg) return;
    alignSequenceBoxes(svg);
    const width = Number(svg.getAttribute('viewBox')?.split(/[\s,]+/)[2]);
    if (width > 0) {
        svg.style.width = `${width}px`;
        svg.style.maxWidth = '100%';
        // Keep labels readable on small screens; the diagram itself remains scrollable.
        svg.style.minWidth = `${Math.ceil(width * 0.8)}px`;
    }
}


// Some Mermaid diagrams use document-wide IDs such as "arrowhead" for their markers.
// Give each inline SVG its own definitions, including when two copies share the same source.
function scopeSvgIds(svg: SVGSVGElement, prefix: string) {
    const replacements = new Map<string, string>([[svg.id, prefix]]);
    const used = new Set([prefix]);
    svg.id = prefix;
    for (const child of svg.querySelectorAll('[id]')) {
        const original = child.id;
        let scoped = original.startsWith(prefix + '-') ? original : prefix + '-' + original;
        while (used.has(scoped)) scoped += '-copy';
        if (!replacements.has(original)) replacements.set(original, scoped);
        child.id = scoped;
        used.add(scoped);
    }

    const localFragment = (value: string) => {
        const hash = value.indexOf('#');
        if (hash < 0) return value;
        const name = replacements.get(value.slice(hash + 1));
        if (!name) return value;
        if (hash > 0 && value.slice(0, hash) !== document.URL.split('#')[0]) return value;
        return '#' + name;
    };
    const urls = (value: string) => value.replace(/url\(\s*(["']?)([^\s"'()]+)\1\s*\)/g,
        (match, _quote, url) => {
            const local = localFragment(url);
            return local === url ? match : 'url(' + local + ')';
        });
    const selectors = new Map(Array.from(replacements, ([oldId, newId]) => [CSS.escape(oldId), CSS.escape(newId)]));
    const idLists = new Set(['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns',
        'aria-flowto', 'aria-details', 'aria-errormessage', 'aria-activedescendant', 'for']);
    for (const element of [svg, ...svg.querySelectorAll('*')]) {
        for (const attr of element.attributes) {
            const value = attr.value;
            if (attr.localName === 'href') attr.value = localFragment(value);
            else if (idLists.has(attr.localName)) attr.value = value.replace(/\S+/g, id => replacements.get(id) ?? id);
            else if (value.includes('url(')) attr.value = urls(value);
        }
        if (element.localName === 'style') {
            // Rewrite selectors separately from declarations: a color such as #fff is not an ID reference.
            element.textContent = urls(element.textContent ?? '').replace(/(^|[{}])([^{}]+)\{/g,
                (_, boundary, selector: string) => boundary + selector.replace(/#((?:\\.|[\w\u00a0-\uffff-])+)/g,
                    (match, id: string) => selectors.has(id) ? '#' + selectors.get(id) : match) + '{');
        }
    }
}

interface BuildDiagram {
    source: string;
    scheme: Scheme;
    id: string;
    config?: MermaidConfig;
}

// The build renders each variant in the same stylesheet and offscreen container as an article.
async function renderBlogMermaid({ source, scheme, id, config = {} }: BuildDiagram): Promise<string> {
    document.documentElement.dataset.scheme = scheme;
    mermaid.startOnLoad = false;
    mermaid.initialize({
        ...buildBaseConfig(config),
        ...buildThemeConfig(config, scheme),
        deterministicIds: true,
        deterministicIDSeed: id,
    });

    const container = document.createElement('div');
    container.className = 'mermaid-offscreen';
    const node = document.createElement('div');
    node.className = 'mermaid';
    container.append(node);
    document.body.append(container);
    try {
        await document.fonts.ready;
        const rendered = await mermaid.render(id, source, node);
        node.innerHTML = rendered.svg;
        await document.fonts.ready;
        prepareDiagram(node);
        const svg = node.querySelector('svg');
        if (!svg || svg.classList.contains('error') || svg.getAttribute('aria-roledescription') === 'error') {
            throw new Error('Mermaid did not produce a diagram');
        }
        if (config.transparentBackground || /%%\s*transparent\s*%%/i.test(source)) {
            svg.style.background = 'transparent';
        }
        scopeSvgIds(svg, id);
        return new XMLSerializer().serializeToString(svg);
    } finally {
        container.remove();
    }
}

Object.assign(window, { renderBlogMermaid });

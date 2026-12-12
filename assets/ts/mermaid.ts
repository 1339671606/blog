const ZOOM_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5"/><path d="M15 4h5v5"/><path d="M20 15v5h-5"/><path d="M9 20H4v-5"/></svg>';

// Use the spare desktop margin first. Never squeeze a wide chart below 75% (12px for a 16px label).
function fitInlineDiagram(el: HTMLElement) {
    const available = el.clientWidth;
    const desktop = matchMedia("(min-width: 1024px)").matches;
    for (const svg of el.querySelectorAll<SVGSVGElement>(":scope > svg[data-diagram-theme]")) {
        const width = svg.viewBox.baseVal.width;
        svg.classList.toggle("fits-column", desktop && width > 0 && width * .75 <= available);
    }
    syncScrollState(el);
}

function syncScrollState(el: HTMLElement) {
    const wrapper = el.closest('.mermaid-wrapper');
    if (!wrapper) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const scrollable = maxScroll > 6;
    wrapper.classList.toggle('can-scroll-left', scrollable && el.scrollLeft > 4);
    wrapper.classList.toggle('can-scroll-right', scrollable && el.scrollLeft < maxScroll - 4);
}

export function initMermaidPage(zoomModule: string) {
    const modal = document.querySelector<HTMLElement>('#mermaid-modal');
    if (!modal) return;
    const body = modal.querySelector<HTMLElement>('.mermaid-modal-body')!;
    const content = modal.querySelector<HTMLElement>('.mermaid-modal-content')!;
    const closeButton = modal.querySelector<HTMLButtonElement>('.mermaid-modal-close')!;
    type PanZoom = import('panzoom').PanZoom;
    let controls: PanZoom | undefined;
    let origin: HTMLElement | undefined;
    let canvas: HTMLDivElement | undefined;
    let returnFocus: HTMLElement | undefined;
    let previousOverflow = '';

    function sizeCanvas() {
        const scheme = document.documentElement.dataset.scheme === 'dark' ? 'dark' : 'light';
        const svg = canvas?.querySelector<SVGSVGElement>(`svg[data-diagram-theme="${scheme}"]`);
        if (!canvas || !svg) return;
        const {width, height} = svg.viewBox.baseVal;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
    }

    function fit() {
        if (!controls || !canvas) return;
        const {width, height} = content.getBoundingClientRect();
        const scale = Math.max(0.05, Math.min((width - 40) / canvas.offsetWidth, (height - 40) / canvas.offsetHeight));
        controls.zoomAbs(0, 0, scale);
        controls.moveTo((width - canvas.offsetWidth * scale) / 2, (height - canvas.offsetHeight * scale) / 2);
    }

    function close() {
        if (!origin || !canvas) return;
        controls?.dispose();
        controls = undefined;
        origin.replaceChildren(...Array.from(canvas.children));
        origin.style.removeProperty('height');
        canvas.remove();
        canvas = undefined;
        modal!.classList.remove('active', 'native-zoom');
        content.removeAttribute('tabindex');
        document.body.style.overflow = previousOverflow;
        fitInlineDiagram(origin);
        origin = undefined;
        returnFocus?.focus({preventScroll: true});
    }

    async function open(diagram: HTMLElement, button: HTMLButtonElement) {
        if (origin) return;
        origin = diagram;
        returnFocus = button;
        previousOverflow = document.body.style.overflow;
        const frame = document.createElement('div');
        frame.className = 'mermaid-panzoom-container ready';
        // Keep the article's scroll position and each SVG's marker IDs intact while enlarged.
        diagram.style.height = diagram.getBoundingClientRect().height + 'px';
        frame.append(...Array.from(diagram.children));
        canvas = frame;
        content.replaceChildren(frame);
        sizeCanvas();
        modal!.classList.add('active', 'native-zoom');
        content.tabIndex = 0;
        document.body.style.overflow = 'hidden';
        closeButton.focus({preventScroll: true});
        try {
            const {default: panzoom} = await import(zoomModule);
            if (canvas !== frame) return;
            controls = panzoom(frame, {maxZoom: 10, minZoom: 0.05, bounds: false});
            modal!.classList.remove('native-zoom');
            content.removeAttribute('tabindex');
            fit();
        } catch {
            // The full-size diagram stays available through native scrolling.
        }
    }

    const resize = 'ResizeObserver' in window ? new ResizeObserver(entries => {
        for (const {target} of entries) fitInlineDiagram(target as HTMLElement);
    }) : null;
    document.querySelectorAll<HTMLElement>('.mermaid-wrapper > .mermaid').forEach(diagram => {
        const toolbar = document.createElement('div');
        toolbar.className = 'mermaid-toolbar';
        const button = document.createElement('button');
        button.type = 'button';
        button.title = '放大查看';
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-haspopup', 'dialog');
        button.innerHTML = ZOOM_ICON;
        toolbar.append(button);
        diagram.after(toolbar);
        button.addEventListener('click', () => open(diagram, button));
        diagram.addEventListener('click', e => {
            if (!(e.target as Element).closest('svg') || (e.target as Element).closest('a') || window.getSelection()?.isCollapsed === false) return;
            void open(diagram, button);
        });
        diagram.addEventListener('scroll', () => syncScrollState(diagram), {passive: true});
        fitInlineDiagram(diagram);
        resize?.observe(diagram);
    });

    modal.addEventListener('click', e => {
        const target = e.target as Element;
        if (target === body || target.closest('.mermaid-modal-close')) return close();
        const button = target.closest<HTMLButtonElement>('button[data-zoom]');
        if (!button || !controls) return;
        const action = button.dataset.zoom;
        if (action === 'fit') return fit();
        if (action === '0') {
            controls.zoomAbs(0, 0, 1);
            controls.moveTo(0, 0);
        } else {
            controls.smoothZoom(content.clientWidth / 2, content.clientHeight / 2, action === '1' ? 1.5 : 1 / 1.5);
        }
    });
    document.addEventListener('keydown', e => {
        if (!origin) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            close();
        } else if (e.key === 'Tab') {
            const focusable = Array.from(modal.querySelectorAll<HTMLElement>('button, [tabindex="0"]')).filter(el => el.getClientRects().length);
            const first = focusable[0], last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    }, true);
    window.addEventListener('onColorSchemeChange', () => {
        if (canvas) { sizeCanvas(); fit(); }
    });
}

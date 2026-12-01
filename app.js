(() => {
    const { meta, glyphs } = window.PLAY_FONT;

    // Export geometry (in 800px canvas space), measured from the reference export.
    const SIZE = 800;
    const CAP_PX = 130;          // rendered cap height of each letter
    const TOP_BASELINE = 387;
    const BOTTOM_BASELINE = 543; // = top baseline + cap height + 26px gap
    const MAX_LETTER_W = 684;    // widest letter allowed (matches the reference W)

    const css = getComputedStyle(document.documentElement);
    const BROWN = css.getPropertyValue('--brown').trim();
    const ORANGE = css.getPropertyValue('--orange').trim();

    const el = {
        first: document.getElementById('firstName'),
        last: document.getElementById('lastName'),
        top: document.getElementById('topWidth'),
        bottom: document.getElementById('bottomWidth'),
        canvas: document.getElementById('avatar'),
        name: document.getElementById('displayName'),
        email: document.getElementById('displayEmail'),
        download: document.getElementById('download'),
    };
    const ctx = el.canvas.getContext('2d');

    const stripAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

    // First letter of a name, as a glyph the font has.
    function initialOf(name, fallback) {
        const ch = [...name.trim()][0];
        if (!ch) return fallback;
        const up = ch.toLocaleUpperCase();
        if (glyphs[up]) return up;
        const base = stripAccents(up);
        return glyphs[base] ? base : fallback;
    }

    // Interpolate a glyph between the font's two width masters and measure its
    // horizontal extent (the font's advance widths don't vary, so we centre on
    // the outline itself).
    function glyphAt(ch, wdth) {
        const g = glyphs[ch];
        const t = (wdth - meta.wdthMin) / (meta.wdthMax - meta.wdthMin);
        const a = g.min.path, b = g.max.path;
        let xMin = Infinity, xMax = -Infinity;
        const path = new Array(a.length);
        for (let i = 0; i < a.length; i++) {
            const v = a[i];
            if (typeof v !== 'number') { path[i] = v; continue; }
            path[i] = v + (b[i] - v) * t;
        }
        for (let i = 0; i < path.length;) {
            const op = path[i++];
            const n = op === 'Q' ? 4 : op === 'Z' ? 0 : 2;
            for (let j = 0; j < n; j += 2) {
                xMin = Math.min(xMin, path[i + j]);
                xMax = Math.max(xMax, path[i + j]);
            }
            i += n;
        }
        return { xMin, xMax, path };
    }

    const SCALE = CAP_PX / meta.capHeight;

    // Very wide letters (W, M…) overflow the square at full width. Rather than
    // squashing the outline, reduce the width axis just enough to fit.
    function fittedWidth(ch, wdth) {
        const fits = (w) => { const g = glyphAt(ch, w); return (g.xMax - g.xMin) * SCALE <= MAX_LETTER_W; };
        if (fits(wdth)) return wdth;
        let lo = meta.wdthMin, hi = wdth;
        for (let k = 0; k < 20; k++) {
            const mid = (lo + hi) / 2;
            if (fits(mid)) lo = mid; else hi = mid;
        }
        return lo;
    }

    function drawLetter(ch, wdth, baseline) {
        if (!ch) return;
        const { xMin, xMax, path } = glyphAt(ch, fittedWidth(ch, wdth));
        const x0 = (SIZE - (xMax - xMin) * SCALE) / 2 - xMin * SCALE;
        const X = (x) => x0 + x * SCALE;
        const Y = (y) => baseline - y * SCALE;

        ctx.beginPath();
        for (let i = 0; i < path.length;) {
            switch (path[i++]) {
                case 'M': ctx.moveTo(X(path[i++]), Y(path[i++])); break;
                case 'L': ctx.lineTo(X(path[i++]), Y(path[i++])); break;
                case 'Q': ctx.quadraticCurveTo(X(path[i++]), Y(path[i++]), X(path[i++]), Y(path[i++])); break;
                case 'Z': ctx.closePath(); break;
            }
        }
        ctx.fillStyle = ORANGE;
        ctx.fill('nonzero');
    }

    function emailFor(first) {
        const local = stripAccents(first.trim().toLowerCase())
            .replace(/\s+/g, '.')
            .replace(/[^a-z0-9.'-]/g, '');
        return `${local || DEFAULT_FIRST.toLowerCase()}@beef.work`;
    }

    // Empty fields fall back to the default name.
    const DEFAULT_FIRST = 'Beefy';
    const DEFAULT_LAST = 'Boy';
    const names = () => ({
        first: el.first.value.trim() || DEFAULT_FIRST,
        last: el.last.value.trim() || DEFAULT_LAST,
    });

    function render() {
        const { first, last } = names();

        // Square, full-bleed brown — the circle is only a CSS mask on the preview.
        ctx.fillStyle = BROWN;
        ctx.fillRect(0, 0, SIZE, SIZE);
        drawLetter(initialOf(first, ''), +el.top.value, TOP_BASELINE);
        drawLetter(initialOf(last, ''), +el.bottom.value, BOTTOM_BASELINE);

        el.name.textContent = `${first} ${last}`;
        el.email.textContent = emailFor(first);

        for (const r of [el.top, el.bottom]) {
            const pct = ((r.value - r.min) / (r.max - r.min)) * 100;
            r.style.setProperty('--fill', `${pct}%`);
        }
    }

    function download() {
        render();
        const { first, last } = names();
        const initials = initialOf(first, '') + initialOf(last, '');
        el.canvas.toBlob((blob) => {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `BEEF_Avatar_${stripAccents(initials)}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }, 'image/png');
    }

    document.getElementById('controls').addEventListener('input', render);
    document.getElementById('controls').addEventListener('submit', (e) => e.preventDefault());
    el.download.addEventListener('click', download);

    // Double-click a slider to reset it to full width.
    for (const r of [el.top, el.bottom]) {
        r.addEventListener('dblclick', () => { r.value = r.max; render(); });
    }

    render();
})();

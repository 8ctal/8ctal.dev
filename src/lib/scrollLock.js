// Locks the page behind a modal. Same approach as CertificationGrid.tsx's
// useModal (see the comment there for why): html and body both set
// overflow-x, so `overflow: hidden` on body alone never stopped the page.
// - No classic scrollbar (phones, overlay scrollbars): overflow hidden on
//   html and body.
// - A classic scrollbar: removing it would shift the fixed navbar by its
//   width, so it stays, and wheel and scrolling keys are cancelled unless
//   something inside `roots` can scroll that way.

const SCROLL_KEYS = new Set([" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"]);
const TYPING = "input, textarea, select, [contenteditable]";

const canScroll = (el, dy) =>
    dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;

/** Nearest scroll container between `target` and `root` (inclusive) that can
 * still move in the direction `dy`. */
const scrollableBetween = (target, root, dy) => {
    for (let el = target instanceof Element ? target : null; el; el = el.parentElement) {
        const { overflowY } = getComputedStyle(el);
        if ((overflowY === "auto" || overflowY === "scroll") && canScroll(el, dy)) return el;
        if (el === root) break;
    }
    return null;
};

/** `roots`: the element, or elements, that may still scroll inside. Returns the
 * function that unlocks. */
export function lockPageScroll(roots) {
    const html = document.documentElement;
    const body = document.body;

    if (window.innerWidth - html.clientWidth <= 0) {
        const previous = { html: html.style.overflow, body: body.style.overflow };
        html.style.overflow = "hidden";
        body.style.overflow = "hidden";
        return () => {
            html.style.overflow = previous.html;
            body.style.overflow = previous.body;
        };
    }

    const rootOf = (target) =>
        target instanceof Node ? [roots].flat().find((root) => root?.contains(target)) : undefined;
    const onWheel = (e) => {
        const root = rootOf(e.target);
        if (!root || !scrollableBetween(e.target, root, e.deltaY)) e.preventDefault();
    };
    const onKey = (e) => {
        if (!SCROLL_KEYS.has(e.key) || e.defaultPrevented) return;
        const el = e.target instanceof Element ? e.target : null;
        // Typing a space, or pressing a button with it, is not a scroll.
        if (el?.closest(TYPING) || (e.key === " " && el?.closest("button, a"))) return;
        const dy = e.key === "ArrowUp" || e.key === "PageUp" || e.key === "Home" ? -1 : 1;
        const root = rootOf(el);
        if (!root || !scrollableBetween(el, root, dy)) e.preventDefault();
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
        window.removeEventListener("wheel", onWheel);
        window.removeEventListener("keydown", onKey);
    };
}

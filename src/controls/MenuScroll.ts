export function initMenuScroll(scrollArea: HTMLElement, menu: HTMLElement, rowSelector: string) {
    const button = scrollArea.querySelector<HTMLButtonElement>(".scroll-down")!;

    function update() {
        if (!scrollArea.clientHeight) {
            return;
        }
        const atBottom = scrollArea.scrollHeight - scrollArea.scrollTop - scrollArea.clientHeight <= 1;
        if (atBottom && document.activeElement === button) {
            menu.querySelector<HTMLElement>(rowSelector + ":last-child")?.focus({preventScroll: true});
        }
        button.hidden = atBottom;
    }

    button.addEventListener("click", () => {
        const top = scrollArea.getBoundingClientRect().top;
        const rows = Array.from(menu.querySelectorAll<HTMLElement>(rowSelector));
        const first = rows.findIndex((row) => row.getBoundingClientRect().bottom > top);
        const current = rows[first], next = rows[first + 4];
        const distance = current && next ? next.getBoundingClientRect().top - current.getBoundingClientRect().top : scrollArea.scrollHeight;
        scrollArea.scrollBy({top: distance, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
    });
    scrollArea.addEventListener("scroll", update);
    const observer = new ResizeObserver(update);
    observer.observe(scrollArea);
    observer.observe(menu);
    return update;
}

import {app} from "../app";
import {List} from "../controls/List";
import {initMenuScroll} from "../controls/MenuScroll";
import {engines, languageNames, type EngineId} from "../engines/catalog";
import icons from "../engines/languages.svg?url";
import {lang} from "../lang/language";
import {DOMUtils as $} from "../utils/DOMUtils";

export function initEnginePicker(button: HTMLButtonElement) {
    const panel = $.remove($.query("#tooltip-engines")), label = $.query(".engine-label", button);
    const list = new List<{id: EngineId}>($.query("#engine-options", panel), {
        template: ({id}) => {
            const [name, languages] = engines[id];
            const logos = languages.map((language) =>
                `<span><svg aria-hidden="true"><use href="${icons}#${language}"></use></svg>${languageNames[language]}</span>`).join("");
            const single = languages.length === 1 && languageNames[languages[0]] === name;
            return '<svg class="check icon" aria-hidden="true"><use href="#check"></use></svg>' +
                (single ? '<div class="engine-languages single">' + logos + "</div>" :
                    "<div>" + name + '<div class="engine-languages">' + logos + "</div></div>");
        }
    });
    list.scrollEl = $.query<HTMLElement>(".dropdown-scroll", panel);
    const updateScrollButton = initMenuScroll(list.scrollEl, list.el, "li");

    function update() {
        const id = app.flavor.value;
        label.textContent = engines[id][0];
        button.ariaLabel = lang.engine + " · " + engines[id][0];
        list.selected = id;
    }

    function toggle() {
        if (!list.data.length) {
            list.data = __AVAILABLE_ENGINES__.map((id) => ({id}));
            list.selected = app.flavor.value;
        }
        const bounds = button.getBoundingClientRect();
        panel.style.setProperty("--available-height", Math.max(innerHeight - bounds.bottom, bounds.top) + "px");
        app.tooltip.toggle.toggleOn("engines", panel, button, true, -2);
        if (button.ariaExpanded === "true") {
            list.selectedEl.focus({preventScroll: true});
            list.scrollTo();
            updateScrollButton();
        }
    }

    function close() {
        app.tooltip.toggle.hide("engines");
        button.focus();
    }

    function choose() {
        const engine = list.selectedItem.id;
        close();
        app.flavor.value = engine;
    }

    button.addEventListener("click", toggle);
    button.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            toggle();
        }
    });
    panel.addEventListener("keydown", (event) => {
        if (event.key === "Escape" || event.key === "Tab") {
            if (event.key === "Escape") {
                event.preventDefault();
            }
            close();
            return;
        }
        const row = event.target;
        if (!(row instanceof HTMLLIElement)) {
            return;
        }
        const next = {
            ArrowDown: row.nextElementSibling, ArrowUp: row.previousElementSibling,
            Home: list.el.firstElementChild, End: list.el.lastElementChild
        };
        if (Object.hasOwn(next, event.key)) {
            event.preventDefault();
            const option = next[event.key as keyof typeof next];
            if (option instanceof HTMLElement) {
                option.focus();
            }
        }
    });
    list.on("change", choose);
    list.on("selclick", choose);
    app.flavor.on("change", update);
    update();
}

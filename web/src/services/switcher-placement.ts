import type { ObjectDirective } from "vue";

/** A wrapped admin navigation or a mobile toolbar can leave more room above the trigger. */
export const vFitSwitcher: ObjectDirective<HTMLElement> = {
  mounted(menu) {
    const trigger = menu.parentElement;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const availableBelow = window.innerHeight - rect.bottom - 15;
    const availableAbove = rect.top - 15;
    const size = menu.getBoundingClientRect();
    const scale = size.width / menu.offsetWidth;
    if (!scale) return;
    if (size.height > availableBelow && availableAbove > availableBelow) {
      menu.style.top = "auto";
      menu.style.bottom = "calc(100% + 7px)";
    }
    menu.style.maxHeight = Math.max(0, availableAbove, availableBelow) / scale + "px";
    menu.style.overflowY = "auto";
    const dx = Math.max(8 - size.left, Math.min(0, window.innerWidth - 8 - size.right));
    if (dx) menu.style.translate = dx / scale + "px";
  },
};

import { flushSync } from "react-dom";

type ViewTransition = {
  ready: Promise<void>;
  finished: Promise<void>;
};

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function startViewTransition(update: () => void): ViewTransition | null {
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => ViewTransition;
  };
  if (!doc.startViewTransition || prefersReducedMotion()) return null;
  return doc.startViewTransition(update);
}

export function withViewTransition(update: () => void) {
  const transition = startViewTransition(() => {
    flushSync(update);
  });
  if (!transition) update();
}

export function applyPulseTheme(theme: "light" | "dark") {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  document
    .querySelector('meta[name="color-scheme"]')
    ?.setAttribute("content", theme);
  localStorage.setItem("pulse-theme", theme);
}

export function withThemeWipe(
  event: { clientX: number; clientY: number },
  theme: "light" | "dark",
  update: () => void,
) {
  const run = () => {
    applyPulseTheme(theme);
    update();
  };
  const x = event.clientX;
  const y = event.clientY;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  const root = document.documentElement;
  root.classList.add("theme-wipe");
  const transition = startViewTransition(() => {
    flushSync(run);
  });
  if (!transition) {
    root.classList.remove("theme-wipe");
    run();
    return;
  }
  void transition.ready
    .then(() => {
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 420,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => undefined);
  void transition.finished.finally(() => {
    root.classList.remove("theme-wipe");
  });
}

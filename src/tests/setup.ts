// Gemeinsames Setup aller Tests (setupFiles in vite.config.ts). Was DOM braucht, läuft nur in Tests mit
// `// @vitest-environment jsdom`.
import {afterEach, beforeEach, vi} from "vitest";
import {cleanup} from "@testing-library/react";

const hasDom = () => typeof document !== "undefined";

beforeEach(() => {
    if (!hasDom()) return;
    // jsdom kennt beides nicht, Radix und der Router rufen es auf
    vi.stubGlobal(
        "ResizeObserver",
        class {
            observe() {}

            unobserve() {}

            disconnect() {}
        },
    );
    vi.stubGlobal("scrollTo", vi.fn());
    // Für das Select von Radix, jsdom kennt beides nicht
    Element.prototype.scrollIntoView = vi.fn();
    Element.prototype.hasPointerCapture = vi.fn(() => false);
});

afterEach(() => {
    if (hasDom()) {
        cleanup();
        localStorage.clear(); // der Cache von tanstack-query wird dort gespeichert
    }
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

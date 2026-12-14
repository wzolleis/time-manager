import {afterEach, describe, expect, it, vi} from "vitest";
import {request} from "@/api/http";

afterEach(() => vi.unstubAllGlobals());

describe("request", () => {
    it("meldet eine Antwort ohne JSON verständlich statt mit dem Syntaxfehler von res.json()", async () => {
        // So antwortet Vite ohne netlify dev: mit der Seite der App
        vi.stubGlobal(
            "fetch",
            vi.fn(async () => new Response("<!doctype html>", {headers: {"Content-Type": "text/html"}})),
        );

        await expect(request("/api/auth/me")).rejects.toThrow(
            "Unerwartete Antwort vom Server für /api/auth/me: kein JSON",
        );
    });
});

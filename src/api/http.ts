export class ApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

type ErrorBody = {
    error?: string;
    errors?: {path: (string | number)[]; message: string}[];
};

export async function request<T>(url: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        ...init,
        headers: {"Content-Type": "application/json", ...init?.headers},
    });

    if (!res.ok) {
        let message = `Fehler (HTTP ${res.status})`;
        try {
            const body = (await res.json()) as ErrorBody;
            if (body.error) message = body.error;
            else if (body.errors) {
                message = body.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ");
            }
        } catch {
            // Antwort war kein JSON, es bleibt bei der Standardmeldung
        }
        throw new ApiError(res.status, message);
    }

    if (res.status === 204) return undefined as T;
    // Ohne Backend liefert der Server für /api/… die Seite der App (HTML). res.json() meldet dann nur einen
    // Syntaxfehler, in Safari „The string did not match the expected pattern.“
    if (!res.headers.get("Content-Type")?.includes("application/json")) {
        throw new ApiError(res.status, notJsonMessage(url));
    }
    return res.json();
}

function notJsonMessage(url: string): string {
    const message = `Unerwartete Antwort vom Server für ${url}: kein JSON`;
    // Lokal: Vite allein (z. B. Port 3000) kennt die Functions nicht, nur netlify dev auf Port 8888
    return import.meta.env.DEV ? `${message}. Läuft die App über netlify dev (Port 8888)?` : message;
}

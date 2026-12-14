import {type ReactNode, useId} from "react";
import {Muted} from "@/components/text/muted";

type SettingsSectionProps = {title: string; description?: string[]; children: ReactNode};

/** Abschnitt der Seite: Überschrift, optional Absätze mit Beschreibung, darunter eine Tabelle */
export function SettingsSection({title, description = [], children}: SettingsSectionProps) {
    const headingId = useId(); // benennt den Abschnitt nach der Überschrift, für Screenreader und Tests
    return (
        <section className="space-y-2" aria-labelledby={headingId}>
            <div>
                <h2 id={headingId} className="text-lg font-semibold">
                    {title}
                </h2>
                {description.map((text) => (
                    <Muted key={text}>{text}</Muted>
                ))}
            </div>
            {children}
        </section>
    );
}

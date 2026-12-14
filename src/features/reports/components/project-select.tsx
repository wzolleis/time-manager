import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select";
import type {Project} from "@shared/project";

const NO_PROJECT = "none"; // Radix Select erlaubt keinen leeren String als Wert

/** Wahl des Projekts beim Kommen. value ist die Id des Projekts, null: kein Projekt. */
export function ProjectSelect({
    value,
    onChange,
    projects,
}: {
    value: string | null;
    onChange: (projectId: string | null) => void;
    projects: Project[] | undefined;
}) {
    return (
        <Select value={value ?? NO_PROJECT} onValueChange={(v) => onChange(v === NO_PROJECT ? null : v)}>
            <SelectTrigger aria-label="Projekt wählen">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={NO_PROJECT}>Kein Projekt</SelectItem>
                {projects?.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                        {p.name}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

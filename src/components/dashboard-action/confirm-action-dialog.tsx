import type {ReactNode} from "react";
import type {ConfirmAction} from "@/components/dashboard-action/types";
import {buttonVariants} from "@/components/ui/button";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type ConfirmActionDialogProps = {
    action: Pick<ConfirmAction, "id" | "confirmTitle" | "confirmText" | "confirmLabel">;
    onConfirm: (id: string) => void;
    // Der Button, der den Dialog öffnet. Fehlt er, öffnet ihn der Aufrufer über open (z. B. ein Menüeintrag).
    trigger?: ReactNode;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    // destructive: die Aktion beendet etwas (Abmelden, Gehen)
    variant?: "default" | "destructive";
    children?: ReactNode; // weitere Eingaben unter dem Text, z. B. die Wahl des Projekts
};

/** Fragt vor einer Aktion nach */
export function ConfirmActionDialog({
    action,
    onConfirm,
    trigger,
    open,
    onOpenChange,
    variant = "destructive",
    children,
}: ConfirmActionDialogProps) {
    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{action.confirmTitle}</AlertDialogTitle>
                    <AlertDialogDescription>{action.confirmText}</AlertDialogDescription>
                </AlertDialogHeader>
                {children}
                <AlertDialogFooter>
                    <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                    <AlertDialogAction className={buttonVariants({variant})} onClick={() => onConfirm(action.id)}>
                        {action.confirmLabel}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

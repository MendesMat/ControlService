import { ConfirmDialog } from "./ConfirmDialog";

type ConflictDialogProps = {
  /** The message of the API, which says who changed the record. */
  message: string;
  onContinue: () => void;
  onReload: () => void;
};

/** CNV-14: the record changed since it was read, and nothing was written. */
export function ConflictDialog({
  message,
  onContinue,
  onReload,
}: ConflictDialogProps) {
  return (
    <ConfirmDialog
      title="Outra pessoa alterou este cadastro"
      keepLabel="Continuar aqui"
      discardLabel="Recarregar"
      onKeep={onContinue}
      onDiscard={onReload}
    >
      {message}
    </ConfirmDialog>
  );
}

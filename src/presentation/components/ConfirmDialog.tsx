import styles from './Panel.module.css';

type Props = { title: string; message: string; confirmLabel: string; cancelLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void };

export function ConfirmDialog({ title, message, confirmLabel, cancelLabel = 'やめる', danger, onConfirm, onCancel }: Props) {
  return (
    <div className={styles.backdrop} onClick={onCancel}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg" className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        <h2 id="confirm-title" className={styles.sheetTitle}>{title}</h2>
        <p id="confirm-msg">{message}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={danger ? styles.danger : styles.primary} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

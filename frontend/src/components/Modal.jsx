/*
 * Modal — generic dialog overlay used for create/edit forms and confirmations.
 *
 * Click the backdrop or the × button to close.
 * Escape-key-to-close is intentionally omitted to keep the component simple.
 */

import './Modal.css';

export default function Modal({ isOpen, title, onClose, children }) {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      {/* Stop click from bubbling to the backdrop, which would close the modal. */}
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

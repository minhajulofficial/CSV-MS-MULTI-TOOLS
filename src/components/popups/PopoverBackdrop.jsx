import React from 'react';
import { createPortal } from 'react-dom';
import useEscapeKey from '../../hooks/useEscapeKey';

/**
 * Full-viewport invisible backdrop that closes a popover on outside click
 * or Escape press. Rendered via a portal to document.body so it escapes
 * any parent stacking context (e.g. a `backdrop-blur` topbar that would
 * otherwise contain a `fixed inset-0` element).
 */
export default function PopoverBackdrop({ onClose }) {
  useEscapeKey(onClose);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-40"
      onClick={onClose}
      aria-hidden="true"
    />,
    document.body,
  );
}

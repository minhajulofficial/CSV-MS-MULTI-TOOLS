import React from 'react';
import { createPortal } from 'react-dom';
import useEscapeKey from '../../hooks/useEscapeKey';

/**
 * Full-viewport invisible backdrop that closes a popover on outside click
 * or Escape press. Rendered via a portal to document.body so it escapes
 * any parent stacking context (e.g. a `backdrop-blur` topbar that would
 * otherwise contain a `fixed inset-0` element).
 *
 * Z-index note: the topbar (which hosts the popover triggers) sits at z-30
 * and creates its own stacking context via `backdrop-blur`. The dropdown
 * menus inside it use `z-50` *within* that context, so from the body's
 * perspective the entire topbar-and-its-children stack at z-30. We must
 * keep this backdrop *below* z-30 so clicks on menu items still reach the
 * menu. The rest of the page has no positioned ancestor that beats z-20,
 * so the backdrop still catches outside clicks.
 */
export default function PopoverBackdrop({ onClose }) {
  useEscapeKey(onClose);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-20"
      onClick={onClose}
      aria-hidden="true"
    />,
    document.body,
  );
}

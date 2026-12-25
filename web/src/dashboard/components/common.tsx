import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import type { Language } from '../config';

export function NavItem({ icon, label, active, onClick }: { icon: ReactNode; label: string; active: boolean; onClick: () => void ;}) { return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}><span aria-hidden="true">{icon}</span><span className="nav-label">{label}</span></button> ;}

export function OverviewSectionTabs({ items, active, onChange, label }: { items: { id: string; label: string; icon: ReactNode }[]; active: string; onChange: (id: string) => void; label: string }) {
  const listRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    const list = listRef.current;
    const selected = list?.querySelector<HTMLElement>('button.active');
    if (!list || !selected) return;
    setIndicator({ left: selected.offsetLeft, width: selected.offsetWidth });
  }, [active, items]);
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!items.length) return;
    const currentIndex = Math.max(0, items.findIndex((item) => item.id === active));
    const rtl = listRef.current ? getComputedStyle(listRef.current).direction === 'rtl' : false;
    const prevKey = rtl ? 'ArrowRight' : 'ArrowLeft';
    const nextKey = rtl ? 'ArrowLeft' : 'ArrowRight';
    let nextIndex = -1;
    if (event.key === nextKey) nextIndex = (currentIndex + 1) % items.length;
    else if (event.key === prevKey) nextIndex = (currentIndex - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const nextItem = items[nextIndex];
    onChange(nextItem.id);
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    const target = buttons?.[nextIndex];
    target?.focus();
    target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <nav ref={listRef} className="overview-section-tabs" role="tablist" aria-label={label} onKeyDown={handleKeyDown}>
      <i
        className="tab-indicator"
        aria-hidden="true"
        style={{
          width: indicator.width,
          transform: `translateX(${indicator.left}px)`,
        }}
      />
      {items.map((item) => {
        const selected = active === item.id;
        return (
          <button
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={selected ? 'active' : ''}
            key={item.id}
            onClick={(event) => {
              onChange(item.id);
              event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }}
          >
            <span aria-hidden="true">{item.icon}</span>
            <b>{item.label}</b>
          </button>
        );
      })}
    </nav>
  );
}

/**
 * Native modal dialog wrapper using Top Layer `.showModal()`, `closedby="any"`
 * light-dismiss with a Safari pointerdown/pointerup fallback, and `onClose` sync.
 */
export function ModalDialog({
  open,
  onClose,
  labelledBy,
  label,
  className = '',
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  label?: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const handleCancel = (event: Event) => {
      event.preventDefault();
      onClose();
    };
    dialog.addEventListener('cancel', handleCancel);
    return () => dialog.removeEventListener('cancel', handleCancel);
  }, [onClose]);

  const isOutside = (clientX: number, clientY: number) => {
    const dialog = ref.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
  };

  return (
    <dialog
      ref={ref}
      className={`pulse-dialog ${className}`.trim()}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      {...({ closedby: 'any' } as Record<string, string>)}
      onPointerDown={(event) => {
        if ('closedBy' in HTMLDialogElement.prototype) return;
        pressedOutside.current = isOutside(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => {
        if ('closedBy' in HTMLDialogElement.prototype) return;
        if (pressedOutside.current && isOutside(event.clientX, event.clientY)) {
          onClose();
        }
        pressedOutside.current = false;
      }}
      onClick={(event) => {
        if (event.target === ref.current && 'closedBy' in HTMLDialogElement.prototype) {
          onClose();
        }
      }}
    >
      {children}
    </dialog>
  );
}

export function SettingRow({ title, description, action }: { title: string; description: string; action: ReactNode ;}) { return <div className="setting-row"><div><b>{title}</b><p>{description}</p></div>{action}</div> ;}

export function InfoDialog({ title, body, onClose, closeLabel }: { title: string; body: string; onClose: () => void; closeLabel: string ;}) {
  return (
    <ModalDialog open onClose={onClose} labelledBy="info-title" className="info-dialog">
      <button type="button" className="detail-close" onClick={onClose} aria-label={closeLabel}>×</button>
      <h1 id="info-title">{title}</h1>
      <p>{body}</p>
      <button type="button" className="primary-button" onClick={onClose} autoFocus>{closeLabel}</button>
    </ModalDialog>
  );
}

export function NoAccess({ lang }: { lang: Language ;}) { return <section className="table-panel access-empty"><span>⌁</span><h2>{lang === 'ar' ? 'المساحة دي مش ضمن صلاحيات حسابك' : 'This area is not included in your access'}</h2><p>{lang === 'ar' ? 'اطلب من المنتور المسؤول تعديل صلاحيات حسابك.' : 'Ask your mentor to update your account permissions.'}</p></section> ;}

export function PulseSkeleton({
  label,
  variant = 'page',
}: {
  label: string;
  variant?: 'page' | 'table' | 'auth';
}) {
  const rows = variant === 'auth' ? 3 : variant === 'table' ? 7 : 6;
  return (
    <div className={`pulse-skeleton pulse-skeleton-${variant}`} role="status" aria-busy="true" aria-label={label}>
      <span className="visually-hidden">{label}</span>
      {variant !== 'table' && (
        <>
          <i className="pulse-skeleton-line wide" aria-hidden="true" />
          <i className="pulse-skeleton-line" aria-hidden="true" />
        </>
      )}
      {variant === 'page' && (
        <div className="pulse-skeleton-metrics" aria-hidden="true">
          <i /><i /><i /><i />
        </div>
      )}
      <div className="pulse-skeleton-table" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <i key={index} />
        ))}
      </div>
    </div>
  );
}

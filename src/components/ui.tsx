import {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {Link, useLocation, useNavigate} from 'react-router';
import {ArrowLeft, Minus, Plus, X} from 'lucide-react';
import type {Heli, Spot} from '../types';
import {useSeriesColor} from './colors';
import {useDrawer} from './useDrawer';

/** A sheet over the page, and a toast: one of each at a time. */
interface Overlay {
  open: (content: ReactNode) => void;
  close: () => void;
  toast: (message: string) => void;
}

const OverlayContext = createContext<Overlay | null>(null);

export function useOverlay() {
  const overlay = useContext(OverlayContext);
  if (!overlay) throw new Error('useOverlay outside OverlayProvider');
  return overlay;
}

export function OverlayProvider({children}: {children: ReactNode}) {
  const [content, setContent] = useState<ReactNode>(null);
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<number>(0);
  const close = useCallback(() => setContent(null), []);
  const toast = useCallback((text: string) => {
    window.clearTimeout(timer.current);
    setMessage(text);
    timer.current = window.setTimeout(() => setMessage(null), 2600);
  }, []);

  // Another page (a back swipe, a link): the sheet was for the page it opened on.
  const {pathname} = useLocation();
  const openedOn = useRef(pathname);
  useEffect(() => {
    if (pathname !== openedOn.current) close();
    openedOn.current = pathname;
  }, [pathname, close]);

  useEffect(() => {
    if (!content) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [content, close]);

  const overlay = useMemo(() => ({open: setContent, close, toast}), [close, toast]);

  return (
    <OverlayContext.Provider value={overlay}>
      {children}
      {content && <Sheet onClose={close}>{content}</Sheet>}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </OverlayContext.Provider>
  );
}

/** In the middle of a wide screen; on a phone a drawer from the bottom, closed by a swipe down. */
function Sheet({onClose, children}: {onClose: () => void; children: ReactNode}) {
  const {drawerRef, close} = useDrawer<HTMLDivElement>(onClose);
  return (
    <>
      <div className="sheet-backdrop drawer-backdrop" onClick={close} />
      <div ref={drawerRef} className="sheet" role="dialog" aria-modal="true">
        <div className="drawer-bar">
          <button className="sheet-close" aria-label="Close" onClick={close}>
            <X size={17} strokeWidth={2.2} />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

export function SheetHead({title, children}: {title: ReactNode; children?: ReactNode}) {
  return (
    <div className="sheet-head">
      <h2 className="sheet-title">{title}</h2>
      {children}
    </div>
  );
}

/** A view's title: thin and large on wide screens, in the top bar on phones, with a way back on inner pages. */
export function PageHeader({
  title,
  sub,
  icon,
  phone,
  back,
  actions,
  menuNamed = false,
}: {
  title: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  /**
   * The desktop's top menu already names the page (the Cockpit, Sorties...): its head shows only its actions there, the
   * title left to screen readers, the subtitle left out.
   */
  menuNamed?: boolean;
  /** A phone has no top bar with the app's name: a page can say something else there (the Cockpit says Flightdown). */
  phone?: {title: ReactNode; icon?: ReactNode};
  back?: string;
  actions?: ReactNode;
}) {
  const navigate = useNavigate();
  // Back within the app only: opened from a link, the history before it belongs to another site.
  const {key} = useLocation();
  const goBack = () => (key !== 'default' ? navigate(-1) : navigate(back ?? '/'));
  return (
    <>
      <header className="topbar phone-only">
        <div className="topbar-title">
          {back && (
            <button className="icon-button" aria-label="Back" onClick={goBack}>
              <ArrowLeft size={18} />
            </button>
          )}
          {phone ? phone.icon : icon}
          <span>{phone ? phone.title : title}</span>
        </div>
        <div className="toolbar">{actions}</div>
      </header>
      {menuNamed ? (
        // With no actions, only the title for screen readers: taken out of the flow, so it adds no gap above the page.
        actions ? (
          <div className="page-head desktop-only">
            <h1 className="page-title read-only">{title}</h1>
            <div className="toolbar">{actions}</div>
          </div>
        ) : (
          <h1 className="page-title read-only">{title}</h1>
        )
      ) : (
        <div className="page-head desktop-only">
          <div>
            {back && (
              <Link to={back} onClick={event => (event.preventDefault(), goBack())} className="back-link">
                <ArrowLeft size={14} /> Back
              </Link>
            )}
            <h1 className="page-title">
              {icon}
              {title}
            </h1>
            {sub && <div className="page-sub">{sub}</div>}
          </div>
          <div className="toolbar">{actions}</div>
        </div>
      )}
    </>
  );
}

export function Card({
  title,
  sub,
  action,
  children,
  className = '',
}: {
  title?: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {sub && <div className="card-sub">{sub}</div>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function HeliDot({heli}: {heli: Heli | undefined}) {
  const color = useSeriesColor();
  return <i className="dot" style={{background: heli ? color(heli.color) : 'var(--muted)'}} aria-hidden />;
}

export function HeliName({heli}: {heli: Heli | undefined}) {
  return (
    <span style={{display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0}}>
      <HeliDot heli={heli} />
      <span className="name">{heli?.name ?? 'Unknown heli'}</span>
    </span>
  );
}

export const spotLabel = (spot: Spot | undefined) => (spot ? `${spot.emoji ? `${spot.emoji} ` : ''}${spot.name}` : '');

export function Stepper({
  value,
  onChange,
  min = 0,
  max = 99,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
}) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`One less ${label}`} onClick={() => onChange(Math.max(min, value - 1))}>
        <Minus size={16} />
      </button>
      <output aria-label={label} className="tabular">
        {value}
      </output>
      <button type="button" aria-label={`One more ${label}`} onClick={() => onChange(Math.min(max, value + 1))}>
        <Plus size={16} />
      </button>
    </div>
  );
}

export function Empty({emoji = '🚁', children}: {emoji?: string; children: ReactNode}) {
  return (
    <div className="empty">
      <div className="empty-emoji">{emoji}</div>
      {children}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  keepCase = false,
}: {
  options: {value: T; label: string}[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** The options are names, so they keep their capitals (TX16S). */
  keepCase?: boolean;
}) {
  return (
    <div className={keepCase ? 'segmented keep-case' : 'segmented'} role="group" aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

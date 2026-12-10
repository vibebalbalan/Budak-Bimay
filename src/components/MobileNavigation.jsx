import { useRef } from 'react';
import { Menu } from 'lucide-react';
import { Link, useRouter } from '../lib/router';

const primaryCount = 3;
const dragThreshold = 7;
const more = { icon: Menu, label: 'Lainnya' };
const limitTab = (position) => Math.max(0, Math.min(primaryCount, position));

function TabContent({ icon: Icon, label }) {
  return (
    <>
      <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
      <span>{label}</span>
    </>
  );
}

export default function MobileNavigation({ navigation, menuOpen, onOpenMenu }) {
  const { path, navigate } = useRouter();
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const moreButton = useRef(null);
  const primary = navigation.slice(0, primaryCount).map((tab, index) => ({
    ...tab,
    label: index === 0 ? 'Beranda' : tab.label,
  }));
  const moreActive = navigation.slice(primaryCount).some(({ to }) => to === path);
  const activeTab =
    menuOpen || moreActive ? primaryCount : primary.findIndex(({ to }) => to === path);

  function beginDrag(event) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    const [first, second] = event.currentTarget.children;
    const firstRect = first.getBoundingClientRect();
    const step = second.getBoundingClientRect().left - firstRect.left;
    if (step <= 0) return;
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      firstCenter: firstRect.left + firstRect.width / 2,
      step,
      dragging: false,
    };
  }

  function moveDrag(event) {
    const drag = gesture.current;
    if (drag?.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const nav = event.currentTarget;
    if (!drag.dragging) {
      if (Math.abs(deltaX) < dragThreshold) {
        if (Math.abs(event.clientY - drag.startY) >= dragThreshold) suppressClick.current = true;
        return;
      }
      suppressClick.current = true;
      drag.dragging = true;
      nav.setPointerCapture(event.pointerId);
      nav.dataset.dragging = '';
    }
    drag.lastX = event.clientX;
    nav.style.setProperty('--drag-tab', limitTab((drag.lastX - drag.firstCenter) / drag.step));
  }

  function resetDrag(event) {
    const drag = gesture.current;
    if (drag?.pointerId !== event.pointerId) return;
    gesture.current = null;
    delete event.currentTarget.dataset.dragging;
    event.currentTarget.style.removeProperty('--drag-tab');
    return drag;
  }

  function endDrag(event) {
    const drag = resetDrag(event);
    if (!drag?.dragging) return;
    const startTab = Math.round(limitTab((drag.startX - drag.firstCenter) / drag.step));
    let destination = Math.round(limitTab((drag.lastX - drag.firstCenter) / drag.step));
    const distance = drag.lastX - drag.startX;
    if (destination === startTab && Math.abs(distance) >= Math.max(16, drag.step / 4)) {
      destination = limitTab(startTab + Math.sign(distance));
    }
    if (destination === primaryCount) {
      moreButton.current.focus({ preventScroll: true });
      onOpenMenu();
    } else {
      navigate(primary[destination].to);
    }
  }

  return (
    <nav
      className="mobile-navigation"
      aria-label="Navigasi ponsel"
      data-active={activeTab >= 0 ? '' : undefined}
      style={activeTab >= 0 ? { '--active-tab': activeTab } : undefined}
      onPointerDown={beginDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={resetDrag}
      onPointerLeave={(event) => {
        if (!gesture.current?.dragging) resetDrag(event);
      }}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) endDrag(event);
      }}
      onClickCapture={(event) => {
        if (!suppressClick.current || event.detail === 0) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {primary.map(({ to, label, icon }, i) => (
        <Link
          key={to}
          to={to}
          draggable={false}
          aria-current={path === to ? 'page' : undefined}
          className={activeTab === i ? 'active' : ''}
        >
          <TabContent icon={icon} label={label} />
        </Link>
      ))}
      <button
        ref={moreButton}
        type="button"
        className={activeTab === primaryCount ? 'active' : ''}
        onClick={onOpenMenu}
        aria-current={moreActive ? true : undefined}
        aria-expanded={menuOpen}
        aria-haspopup="dialog"
        aria-label="Buka menu lainnya"
      >
        <TabContent {...more} />
      </button>
      <span className="mobile-nav-lens" aria-hidden="true">
        <span className="mobile-nav-lens-ink">
          <span className="mobile-nav-lens-tabs">
            {[...primary, more].map((tab) => (
              <span key={tab.label} className="mobile-nav-lens-tab">
                <TabContent {...tab} />
              </span>
            ))}
          </span>
        </span>
      </span>
    </nav>
  );
}

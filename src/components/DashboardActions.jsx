import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  MessagesSquare,
  ShoppingBag,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { Link } from '../lib/router';
import '../styles/dashboard-actions.css';

export default function DashboardActions({ parent, goalName, pendingPlans }) {
  const cards = [
    parent
      ? {
          label: 'Anggaran',
          title: 'Atur batas belanja',
          detail: 'Tentukan jatah mingguan anak untuk tiap kebutuhan.',
          to: '/anggaran',
          action: 'Atur anggaran',
          Icon: SlidersHorizontal,
        }
      : {
          label: 'Belanja',
          title: 'Cukup untuk beli ini?',
          detail: 'Masukkan harga barang untuk melihat sisa uangmu jika jadi membeli.',
          to: '/rencana',
          action: 'Coba harga barang',
          Icon: ShoppingBag,
        },
    parent
      ? {
          label: 'Diskusi',
          title: 'Bahas rencana anak',
          detail: pendingPlans
            ? pendingPlans + ' usulan pembelian menunggu tanggapan.'
            : 'Belum ada usulan baru. Lihat percakapan sebelumnya di sini.',
          to: '/diskusi',
          action: 'Lihat usulan',
          Icon: MessagesSquare,
        }
      : {
          label: 'Kebiasaan',
          title: 'Cek kebiasaan hari ini',
          detail: 'Periksa catatan uangmu, lalu tandai bahwa kamu sudah mengeceknya.',
          to: '/kebiasaan',
          action: 'Cek kebiasaan',
          Icon: ClipboardList,
        },
    {
      label: 'Tabungan',
      title: 'Lihat target tabungan',
      detail: goalName,
      to: '/target',
      action: 'Lihat tabungan',
      Icon: Target,
    },
  ];
  const track = useRef(null);
  const [active, setActive] = useState(0);

  function choose(index) {
    const row = track.current;
    const card = row.children[index];
    row.scrollTo({ left: card.offsetLeft, behavior: 'instant' });
    setActive(index);
  }

  useEffect(() => {
    const row = track.current;
    function syncSelection() {
      const range = row.scrollWidth - row.clientWidth;
      const fraction = range ? Math.max(0, Math.min(1, row.scrollLeft / range)) : 0;
      setActive(Math.round(fraction * (row.children.length - 1)));
    }
    if (!window.IntersectionObserver) {
      row.addEventListener('scroll', syncSelection, { passive: true });
      return () => row.removeEventListener('scroll', syncSelection);
    }
    const observer = new IntersectionObserver(syncSelection, { root: row, threshold: 0.5 });
    for (const card of row.children) observer.observe(card);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="activity-deck" aria-labelledby="activity-heading">
      <div className="activity-heading">
        <h2 id="activity-heading">Mau lakukan apa?</h2>
        <a className="text-link" href="#ringkasan-uang">
          Ke ringkasan
        </a>
      </div>
      <div className="activity-choices" role="group" aria-label="Pilih kegiatan">
        {cards.map(({ label }, index) => (
          <button
            type="button"
            key={label}
            aria-pressed={index === active}
            aria-controls="activity-cards"
            onClick={() => choose(index)}
          >
            {label}
          </button>
        ))}
      </div>
      <div ref={track} id="activity-cards" className="activity-track">
        {cards.map(({ label, title, detail, action, to, Icon }, index) => (
          <Link key={label} to={to} className={'activity-card activity-tone-' + index}>
            <span className="activity-stamp" aria-hidden="true">
              <Icon size={22} />
            </span>
            <h3>{title}</h3>
            <p>{detail}</p>
            <span className="activity-link">
              {action}
              <ArrowRight size={16} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

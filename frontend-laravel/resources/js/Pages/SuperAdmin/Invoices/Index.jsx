import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import { Head, Link } from '@inertiajs/react';
import {
  RefreshCw, Search, FileText, CheckCircle2,
  AlertCircle, X, Calendar
} from 'lucide-react';

const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');
const formatDateOnly = (d) =>
  d
    ? new Date(d).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

function getBasePath() {
  return window.location.pathname.replace(/\/invoices.*$/, '');
}

const STATUS_OPTIONS = [
  { value: 'unpaid',    label: 'Unpaid' },
  { value: 'partial',   label: 'Partial' },
  { value: 'paid',      label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
];

function PaymentStatusBadge({ status, isOverdue }) {
  const labels = {
    unpaid: 'Unpaid',
    partial: 'Partial',
    paid: 'Paid',
    cancelled: 'Cancelled',
  };
  const colors = {
    unpaid: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40',
    partial: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40',
    paid: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40',
    cancelled: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/40',
  };
  return (
    <div className="inline-flex flex-col items-start gap-1">
      <span className={`inline-block text-[11px] sm:text-xs px-2.5 py-0.5 sm:py-1 rounded-full font-medium border shrink-0 ${colors[status] || colors.unpaid}`}>
        {labels[status] || status}
      </span>
      {isOverdue && status !== 'paid' && status !== 'cancelled' && (
        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-red-600/15 text-red-600 dark:text-red-400 border border-red-500/40">
          Overdue
        </span>
      )}
    </div>
  );
}

export default function InvoicesIndex() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [toast, setToast] = useState(null);

  const basePath = getBasePath();

  const load = () => {
    setLoading(true);
    setError('');
    fetch('/api/v1/invoices')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setInvoices(d.data || []);
        else setError(d.message || 'Gagal ambil data');
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  };

  useEffect(() => { load(); }, []);

  const filtered = invoices.filter((inv) => {
    const q = search.toLowerCase();
    const matchSearch = !q
      || inv.invoice_number?.toLowerCase().includes(q)
      || inv.project_name?.toLowerCase().includes(q)
      || inv.customer_name?.toLowerCase().includes(q);
    const matchStatus = !statusFilter
      || (statusFilter === 'overdue' ? inv.is_overdue : inv.status === statusFilter);
    return matchSearch && matchStatus;
  });

  return (
    <RoleLayout>
      <Head title="Invoices" />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[100] max-w-sm flex items-center gap-3 px-4 py-3 rounded-xl shadow-2xl border backdrop-blur-md transition-all duration-300 ${
            toast.type === 'success'
              ? 'bg-emerald-500/15 dark:bg-emerald-950/90 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
              : 'bg-red-500/15 dark:bg-red-950/90 border-red-500/40 text-red-600 dark:text-red-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={18} className="shrink-0 text-emerald-500 dark:text-emerald-400" />
          ) : (
            <AlertCircle size={18} className="shrink-0 text-red-500 dark:text-red-400" />
          )}
          <span className="text-xs sm:text-sm font-semibold tracking-wide leading-snug break-words">
            {toast.message}
          </span>
        </div>
      )}

      {/* Header */}
      <div className="mb-4 sm:mb-6">
        <h1 className="text-xl sm:text-2xl font-bold text-brand-text">Invoices</h1>
        <p className="text-xs sm:text-sm text-brand-text-muted mt-0.5">Total {invoices.length} tagihan</p>
      </div>

      {/* Toolbar Pencarian & Filter */}
      <div className="mb-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-text-muted" />
              <input
                type="text"
                placeholder="Cari no invoice, proyek, atau customer..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-9 py-2.5 sm:py-3 bg-brand-primary border border-brand-border rounded-xl text-base sm:text-sm text-brand-text placeholder:text-brand-text-muted/60 focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all shadow-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-text-muted hover:text-brand-text transition p-1"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="sm:w-44 shrink-0 bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all shadow-sm"
            >
              <option value="">Semua Status</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
              <option value="overdue">Overdue (Terlewat)</option>
            </select>
          </div>

          <div className="flex items-center gap-2 lg:shrink-0 lg:ml-auto">
            <button
              onClick={load}
              disabled={loading}
              className="flex-1 sm:flex-initial justify-center bg-brand-primary border border-brand-border text-brand-text px-3.5 py-2.5 sm:py-3 rounded-xl hover:bg-brand-muted flex items-center gap-2 text-xs sm:text-sm font-medium transition shadow-sm disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {(search || statusFilter) && (
          <div className="flex items-center justify-between text-xs text-brand-text-muted bg-brand-primary/60 border border-brand-border/60 px-3.5 py-2.5 rounded-xl backdrop-blur-sm">
            <span>
              Menampilkan <strong className="text-brand-text font-semibold">{filtered.length}</strong> dari{' '}
              {invoices.length} invoice
            </span>
            <button
              onClick={() => { setSearch(''); setStatusFilter(''); }}
              className="text-brand-accent hover:text-brand-accent2 flex items-center gap-1.5 font-medium transition"
            >
              <X size={13} /> Reset filter
            </button>
          </div>
        )}
      </div>

      {/* Data View Container */}
      <div className="bg-brand-secondary rounded-xl border border-brand-border overflow-hidden shadow-sm">
        {loading && (
          <div className="p-8 sm:p-12 text-center text-brand-text-muted">
            <RefreshCw size={24} className="animate-spin mx-auto mb-3 text-brand-accent" />
            <p className="text-xs sm:text-sm">Loading invoices...</p>
          </div>
        )}

        {error && (
          <div className="p-6 sm:p-8 text-center">
            <p className="text-red-600 dark:text-red-400 mb-3 text-xs sm:text-sm">{error}</p>
            <button onClick={load} className="text-brand-accent underline hover:no-underline text-xs sm:text-sm font-medium">
              Coba lagi
            </button>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="p-8 sm:p-12 text-center">
            <FileText size={48} className="mx-auto mb-3 text-brand-text-muted/40" />
            <p className="text-brand-text-muted text-xs sm:text-sm">
              {invoices.length === 0 ? 'Belum ada invoice' : 'Tidak ada invoice yang cocok'}
            </p>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <>
            {/* Mobile Card View */}
            <div className="block md:hidden divide-y divide-brand-border/50">
              {filtered.map((inv) => (
                <div key={inv.id} className="p-4 space-y-3 hover:bg-brand-muted/30 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-xs sm:text-sm text-brand-text block truncate">
                        {inv.invoice_number}
                      </span>
                      <span className="text-xs text-brand-text-muted block mt-0.5 truncate">
                        {inv.project_name || '—'}
                      </span>
                    </div>
                    <PaymentStatusBadge status={inv.status} isOverdue={inv.is_overdue} />
                  </div>

                  <div className="bg-brand-primary/40 rounded-xl p-3 border border-brand-border/40 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">Customer</span>
                        <span className="text-xs text-brand-text font-medium truncate block">{inv.customer_name || '—'}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">
                          {inv.terms_count > 0 ? `Termin (${inv.paid_terms_count}/${inv.terms_count} Lunas)` : 'Jatuh Tempo'}
                        </span>
                        {inv.next_term_name ? (
                          <div className="text-[11px]">
                            <span className="font-semibold text-brand-text block">{inv.next_term_name}</span>
                            <span className={inv.is_overdue ? 'text-red-500 font-bold' : 'text-brand-text-muted'}>
                              {inv.next_term_start_date ? `${formatDateOnly(inv.next_term_start_date)} - ` : ''}
                              {formatDateOnly(inv.next_term_due_date || inv.due_date)}
                            </span>
                          </div>
                        ) : (
                          <span className={`text-xs font-medium ${inv.is_overdue ? 'text-red-500 font-bold' : 'text-brand-text'}`}>
                            {formatDateOnly(inv.due_date)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs pt-2 border-t border-brand-border/30">
                      <div>
                        <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">Total</span>
                        <span className="text-brand-text font-medium truncate block">{formatRupiah(inv.grand_total)}</span>
                      </div>
                      <div>
                        <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">Dibayar</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold truncate block">{formatRupiah(inv.total_paid)}</span>
                      </div>
                      <div>
                        <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">Sisa</span>
                        <span className="text-red-600 dark:text-red-400 font-medium truncate block">{formatRupiah(inv.remaining)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <Link
                      href={`${basePath}/invoices/${inv.id}`}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-brand-accent border border-brand-accent/40 hover:bg-brand-accent/10 transition"
                    >
                      Detail Invoice
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-brand-muted/40 border-b border-brand-border text-brand-text-muted">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Invoice</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Customer</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Termin & Jatuh Tempo</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Total Tagihan</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Dibayar</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Sisa</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Status</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border/50">
                  {filtered.map((inv) => (
                    <tr key={inv.id} className="hover:bg-brand-muted/40 transition">
                      <td className="px-4 py-3">
                        <div className="font-mono text-sm text-brand-text font-semibold">{inv.project_name || '—'}</div>
                        <div className="text-xs text-brand-text-muted">{inv.invoice_number}</div>
                      </td>
                      <td className="px-4 py-3 text-sm text-brand-text">{inv.customer_name}</td>
                      <td className="px-4 py-3 text-xs">
                        {inv.terms_count > 0 ? (
                          <div className="space-y-0.5">
                            <div className="font-semibold text-brand-text flex items-center gap-1.5">
                              <span>{inv.next_term_name || `${inv.terms_count} Termin`}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-muted text-brand-text-muted">
                                {inv.paid_terms_count}/{inv.terms_count}
                              </span>
                            </div>
                            <span className={`inline-flex items-center gap-1 ${inv.is_overdue ? 'text-red-500 font-semibold' : 'text-brand-text-muted'}`}>
                              <Calendar size={12} />
                              {inv.next_term_start_date ? `${formatDateOnly(inv.next_term_start_date)} s/d ` : ''}
                              {formatDateOnly(inv.next_term_due_date || inv.due_date)}
                            </span>
                          </div>
                        ) : (
                          <span className={`inline-flex items-center gap-1.5 ${inv.is_overdue ? 'text-red-500 font-semibold' : 'text-brand-text-muted'}`}>
                            <Calendar size={13} />
                            {formatDateOnly(inv.due_date)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-brand-text">{formatRupiah(inv.grand_total)}</td>
                      <td className="px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400 font-semibold">{formatRupiah(inv.total_paid)}</td>
                      <td className="px-4 py-3 text-sm text-red-600 dark:text-red-400 font-medium">{formatRupiah(inv.remaining)}</td>
                      <td className="px-4 py-3">
                        <PaymentStatusBadge status={inv.status} isOverdue={inv.is_overdue} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`${basePath}/invoices/${inv.id}`}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-brand-accent border border-brand-accent/40 hover:bg-brand-accent/10 transition inline-block"
                        >
                          Detail
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </RoleLayout>
  );
}
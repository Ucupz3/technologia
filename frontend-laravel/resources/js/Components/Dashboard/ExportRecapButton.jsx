import { useState } from 'react';
import { Download, X, FileSpreadsheet, Calendar, RefreshCw, AlertCircle } from 'lucide-react';

const MONTHS = [
  { value: 1,  label: 'Januari' },
  { value: 2,  label: 'Februari' },
  { value: 3,  label: 'Maret' },
  { value: 4,  label: 'April' },
  { value: 5,  label: 'Mei' },
  { value: 6,  label: 'Juni' },
  { value: 7,  label: 'Juli' },
  { value: 8,  label: 'Agustus' },
  { value: 9,  label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

const STATUS_OPTIONS = [
  { value: 'all',         label: 'Semua Status' },
  { value: 'pending',     label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed',   label: 'Selesai (Completed)' },
  { value: 'draft',       label: 'Draft' },
  { value: 'cancelled',   label: 'Dibatalkan (Cancelled)' },
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

export default function ExportRecapButton() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const todayStr = `${currentYear}-${pad2(currentMonth)}-${pad2(now.getDate())}`;
  const firstDayMonthStr = `${currentYear}-${pad2(currentMonth)}-01`;

  const yearOptions = Array.from({ length: 6 }, (_, i) => currentYear + 1 - i);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('month'); // 'month' | 'date'
  const [year, setYear] = useState(currentYear);
  const [startMonth, setStartMonth] = useState(1);
  const [endMonth, setEndMonth] = useState(currentMonth);
  const [startDate, setStartDate] = useState(firstDayMonthStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [status, setStatus] = useState('all');

  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  const handleDownload = async (e) => {
    e.preventDefault();
    setError('');

    const params = new URLSearchParams({ mode, status });

    if (mode === 'month') {
      if (Number(endMonth) < Number(startMonth)) {
        setError('Bulan akhir tidak boleh lebih awal dari bulan mulai.');
        return;
      }
      params.set('year', String(year));
      params.set('start_month', String(startMonth));
      params.set('end_month', String(endMonth));
    } else {
      if (!startDate || !endDate) {
        setError('Tanggal mulai dan tanggal akhir wajib diisi.');
        return;
      }
      if (endDate < startDate) {
        setError('Tanggal akhir tidak boleh lebih kecil dari tanggal mulai.');
        return;
      }
      params.set('start_date', startDate);
      params.set('end_date', endDate);
    }

    setDownloading(true);
    try {
      const response = await fetch(`/api/v1/dashboard/export-recap?${params.toString()}`);

      if (!response.ok) {
        let msg = 'Gagal mengunduh file Excel.';
        try {
          const errJson = await response.json();
          if (errJson?.message) msg = errJson.message;
        } catch {
          // ignore non-json error
        }
        setError(msg);
        setDownloading(false);
        return;
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const fallbackName =
        mode === 'month'
          ? `Rekapan-Projek-${year}-B${pad2(startMonth)}-B${pad2(endMonth)}.xlsx`
          : `Rekapan-Projek-${startDate}_sd_${endDate}.xlsx`;
      const fileName = match?.[1] || fallbackName;

      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      setDownloading(false);
      setOpen(false);
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat mengunduh laporan.');
      setDownloading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError('');
          setOpen(true);
        }}
        className="bg-brand-accent text-brand-primary font-semibold px-3.5 py-2 rounded-lg hover:bg-brand-accent2 flex items-center gap-2 text-sm transition shadow-sm"
      >
        <Download size={16} />
        <span>Download Rekapan</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => !downloading && setOpen(false)}
          />

          <div className="relative z-10 w-full max-w-md bg-brand-secondary border border-brand-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-brand-border">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center">
                  <FileSpreadsheet size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-brand-text">Download Rekapan Excel</h3>
                  <p className="text-xs text-brand-text-muted">
                    Rekap projek selesai, in progress & pending (.xlsx)
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={downloading}
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-brand-text-muted hover:text-brand-text hover:bg-brand-muted transition"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleDownload} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                  Pilih Filter Periode
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-brand-primary border border-brand-border rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('month');
                      setError('');
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                      mode === 'month'
                        ? 'bg-brand-accent text-brand-primary shadow-sm'
                        : 'text-brand-text-muted hover:text-brand-text'
                    }`}
                  >
                    <Calendar size={14} /> Per Bulan & Tahun
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('date');
                      setError('');
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                      mode === 'date'
                        ? 'bg-brand-accent text-brand-primary shadow-sm'
                        : 'text-brand-text-muted hover:text-brand-text'
                    }`}
                  >
                    <Calendar size={14} /> Rentang Tanggal
                  </button>
                </div>
              </div>

              {mode === 'month' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                      Tahun
                    </label>
                    <select
                      value={year}
                      onChange={(e) => setYear(Number(e.target.value))}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                        Dari Bulan
                      </label>
                      <select
                        value={startMonth}
                        onChange={(e) => setStartMonth(Number(e.target.value))}
                        className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                      >
                        {MONTHS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                        Sampai Bulan
                      </label>
                      <select
                        value={endMonth}
                        onChange={(e) => setEndMonth(Number(e.target.value))}
                        className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                      >
                        {MONTHS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                      Dari Tanggal
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                      Sampai Tanggal
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                  Filter Status Projek
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              {error && (
                <div className="flex items-start gap-2 text-xs text-red-500 bg-red-500/10 border border-red-500/30 rounded-xl px-3.5 py-2.5">
                  <AlertCircle size={15} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-brand-border">
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-brand-text-muted hover:text-brand-text hover:bg-brand-muted transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={downloading}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-2 transition disabled:opacity-60"
                >
                  {downloading ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" /> Mengunduh...
                    </>
                  ) : (
                    <>
                      <Download size={15} /> Download Excel
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
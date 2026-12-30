import { Plus, Trash2, Calendar, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';

const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');

export function toDateInput(d) {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysToDateStr(dateStr, days) {
  const base = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return toDateInput(new Date());
  base.setDate(base.getDate() + days);
  return toDateInput(base);
}

export function buildPresetTerms(presetType, grandTotal = 0, baseStartDate = '') {
  const total = Math.max(Number(grandTotal || 0), 0);
  const start1 = baseStartDate || toDateInput(new Date());

  const specs =
    presetType === '2'
      ? [
          { name: 'Termin 1 (DP 50%)', percentage: 50, duration: 14 },
          { name: 'Termin 2 (Pelunasan 50%)', percentage: 50, duration: 14 },
        ]
      : presetType === '3'
      ? [
          { name: 'Termin 1 (DP 30%)', percentage: 30, duration: 14 },
          { name: 'Termin 2 (Progress 40%)', percentage: 40, duration: 14 },
          { name: 'Termin 3 (Pelunasan 30%)', percentage: 30, duration: 14 },
        ]
      : [{ name: 'Termin 1 (Lunas 100%)', percentage: 100, duration: 14 }];

  let allocated = 0;
  let currentStart = start1;

  return specs.map((sp, idx) => {
    const isLast = idx === specs.length - 1;
    const amount = isLast
      ? Math.max(Math.round((total - allocated) * 100) / 100, 0)
      : Math.round(((total * sp.percentage) / 100) * 100) / 100;
    allocated += amount;

    const dueDate = addDaysToDateStr(currentStart, sp.duration);
    const row = {
      term_number: idx + 1,
      name: sp.name,
      percentage: sp.percentage,
      amount,
      paid_amount: 0,
      status: 'unpaid',
      start_date: currentStart,
      due_date: dueDate,
      notes: '',
    };
    currentStart = addDaysToDateStr(dueDate, 1);
    return row;
  });
}

export function recalcTermsForGrandTotal(terms, grandTotal) {
  if (!Array.isArray(terms) || terms.length === 0) return terms;
  const total = Math.max(Number(grandTotal || 0), 0);
  const sumPct = terms.reduce((acc, t) => acc + (Number(t.percentage) || 0), 0);
  const usePct = sumPct > 0;

  let allocated = 0;
  return terms.map((t, idx) => {
    const isLast = idx === terms.length - 1;
    const pct = usePct
      ? Number(t.percentage || 0)
      : Math.round((100 / terms.length) * 100) / 100;
    const amount = isLast
      ? Math.max(Math.round((total - allocated) * 100) / 100, 0)
      : Math.round(((total * pct) / 100) * 100) / 100;
    allocated += amount;

    return {
      ...t,
      term_number: idx + 1,
      percentage: total > 0 ? Math.round((amount / total) * 10000) / 100 : pct,
      amount,
    };
  });
}

export default function PaymentTermsEditor({
  terms = [],
  onChange,
  grandTotal = 0,
  defaultStartDate = '',
  disabled = false,
}) {
  const total = Math.max(Number(grandTotal || 0), 0);
  const sumTerms = terms.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
  const diff = Math.round((total - sumTerms) * 100) / 100;
  const isMatched = Math.abs(diff) <= 1;
  const hasAnyPaid = terms.some((t) => Number(t.paid_amount || 0) > 0);

  const applyPreset = (presetType) => {
    if (disabled) return;
    if (hasAnyPaid) {
      alert('Preset tidak dapat dipakai karena sudah ada termin yang dibayar. Silakan ubah baris termin secara manual.');
      return;
    }
    const baseStart = terms[0]?.start_date || defaultStartDate || toDateInput(new Date());
    onChange(buildPresetTerms(presetType, total, baseStart));
  };

  const handleFieldChange = (index, field, value) => {
    const next = terms.map((t, i) => {
      if (i !== index) return t;
      const updated = { ...t, [field]: value };

      if (field === 'percentage') {
        const pct = Number(value || 0);
        updated.amount = total > 0 ? Math.round(((total * pct) / 100) * 100) / 100 : 0;
      } else if (field === 'amount') {
        const amt = Number(value || 0);
        updated.percentage = total > 0 ? Math.round((amt / total) * 10000) / 100 : 0;
      } else if (field === 'start_date' && updated.due_date && value && updated.due_date < value) {
        updated.due_date = addDaysToDateStr(value, 14);
      }
      return updated;
    });

    onChange(next);
  };

  const handleAddTerm = () => {
    if (disabled) return;
    const prevTerm = terms[terms.length - 1];
    const nextNum = terms.length + 1;
    const nextStart = prevTerm?.due_date
      ? addDaysToDateStr(prevTerm.due_date, 1)
      : defaultStartDate || toDateInput(new Date());
    const nextDue = addDaysToDateStr(nextStart, 14);
    const remainingToAssign = Math.max(diff, 0);

    onChange([
      ...terms,
      {
        term_number: nextNum,
        name: `Termin ${nextNum}`,
        percentage: total > 0 ? Math.round((remainingToAssign / total) * 10000) / 100 : 0,
        amount: remainingToAssign,
        paid_amount: 0,
        status: 'unpaid',
        start_date: nextStart,
        due_date: nextDue,
        notes: '',
      },
    ]);
  };

  const handleRemoveTerm = (index) => {
    if (disabled || terms.length <= 1) return;
    if (Number(terms[index]?.paid_amount || 0) > 0) return;

    const next = terms
      .filter((_, i) => i !== index)
      .map((t, idx) => ({ ...t, term_number: idx + 1 }));
    onChange(next);
  };

  const handleAutoBalance = () => {
    if (disabled || terms.length === 0) return;

    if (!hasAnyPaid) {
      onChange(recalcTermsForGrandTotal(terms, total));
      return;
    }

    // Sesuaikan selisih ke termin terakhir yang belum lunas penuh
    const next = [...terms];
    let targetIdx = next.length - 1;
    for (let i = next.length - 1; i >= 0; i--) {
      const candidateAmount = Number(next[i].amount || 0) + diff;
      if (candidateAmount >= Number(next[i].paid_amount || 0)) {
        targetIdx = i;
        break;
      }
    }

    const newAmount = Math.max(
      Math.round((Number(next[targetIdx].amount || 0) + diff) * 100) / 100,
      Number(next[targetIdx].paid_amount || 0)
    );
    next[targetIdx] = {
      ...next[targetIdx],
      amount: newAmount,
      percentage: total > 0 ? Math.round((newAmount / total) * 10000) / 100 : 0,
    };
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {/* Header & Quick Presets */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <label className="block text-xs sm:text-sm font-bold text-brand-text uppercase tracking-wider flex items-center gap-1.5">
            <Calendar size={15} className="text-brand-accent shrink-0" />
            <span>Pembagian Termin & Jatuh Tempo Pembayaran</span>
          </label>
          <p className="text-xs text-brand-text-muted mt-0.5">
            Atur pembagian pembayaran (Termin 1, Termin 2, dst.) beserta tanggal mulai dan tanggal jatuh temponya.
          </p>
        </div>

        {!disabled && (
          <div className="flex flex-wrap items-center gap-1.5">
            {!hasAnyPaid && (
              <>
                <button
                  type="button"
                  onClick={() => applyPreset('1')}
                  className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-brand-primary border border-brand-border text-brand-text-muted hover:text-brand-accent hover:border-brand-accent transition"
                >
                  1x Lunas
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('2')}
                  className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-brand-primary border border-brand-border text-brand-text-muted hover:text-brand-accent hover:border-brand-accent transition"
                >
                  2 Termin (50/50)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('3')}
                  className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-brand-primary border border-brand-border text-brand-text-muted hover:text-brand-accent hover:border-brand-accent transition"
                >
                  3 Termin (30/40/30)
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleAddTerm}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand-accent/15 border border-brand-accent/40 text-brand-accent hover:bg-brand-accent/25 flex items-center gap-1 transition"
            >
              <Plus size={13} /> Tambah Termin
            </button>
          </div>
        )}
      </div>

      {/* Daftar Baris Termin */}
      <div className="space-y-3">
        {terms.map((term, idx) => {
          const paidAmt = Number(term.paid_amount || 0);
          const isLocked = paidAmt > 0;
          const dateInvalid = term.start_date && term.due_date && term.due_date < term.start_date;

          return (
            <div
              key={term.id || idx}
              className="bg-brand-primary/35 border border-brand-border/70 rounded-xl p-3.5 sm:p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-brand-border/40">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-brand-accent/15 text-brand-accent text-xs font-bold border border-brand-accent/30">
                    {idx + 1}
                  </span>
                  <span className="text-xs font-bold text-brand-text">
                    Termin {idx + 1}
                  </span>
                  {isLocked && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                      Sudah Dibayar: {formatRupiah(paidAmt)}
                    </span>
                  )}
                </div>

                {!disabled && (
                  <button
                    type="button"
                    disabled={terms.length <= 1 || isLocked}
                    onClick={() => handleRemoveTerm(idx)}
                    title={isLocked ? 'Termin yang sudah dibayar tidak bisa dihapus' : 'Hapus Termin'}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                {/* Nama Termin */}
                <div className="lg:col-span-3">
                  <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1">
                    Nama Termin <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    disabled={disabled}
                    value={term.name || ''}
                    onChange={(e) => handleFieldChange(idx, 'name', e.target.value)}
                    placeholder={`Termin ${idx + 1}`}
                    className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2 text-xs sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                    required
                  />
                </div>

                {/* Persentase */}
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1">
                    Persen (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    disabled={disabled}
                    value={term.percentage ?? ''}
                    onChange={(e) => handleFieldChange(idx, 'percentage', e.target.value)}
                    className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2 text-xs sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                  />
                </div>

                {/* Nominal */}
                <div className="lg:col-span-3">
                  <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1">
                    Nominal (Rp) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={paidAmt}
                    step="any"
                    disabled={disabled}
                    value={term.amount ?? ''}
                    onChange={(e) => handleFieldChange(idx, 'amount', e.target.value)}
                    className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                    required
                  />
                </div>

                {/* Dari Tanggal */}
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1">
                    Dari Tanggal <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    disabled={disabled}
                    value={term.start_date || ''}
                    onChange={(e) => handleFieldChange(idx, 'start_date', e.target.value)}
                    className="w-full bg-brand-primary border border-brand-border rounded-xl px-2.5 py-2 text-xs text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
                    required
                  />
                </div>

                {/* Jatuh Tempo */}
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1">
                    Jatuh Tempo <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    disabled={disabled}
                    value={term.due_date || ''}
                    min={term.start_date || undefined}
                    onChange={(e) => handleFieldChange(idx, 'due_date', e.target.value)}
                    className={`w-full bg-brand-primary border rounded-xl px-2.5 py-2 text-xs text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 ${
                      dateInvalid ? 'border-red-500' : 'border-brand-border focus:border-brand-accent'
                    }`}
                    required
                  />
                </div>
              </div>

              {dateInvalid && (
                <p className="text-[11px] text-red-500 flex items-center gap-1">
                  <AlertCircle size={12} /> Tanggal jatuh tempo tidak boleh lebih awal dari tanggal mulai.
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Ringkasan Kesesuaian Total Termin vs Grand Total */}
      <div
        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3 rounded-xl border text-xs ${
          isMatched
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-300'
        }`}
      >
        <div className="flex items-center gap-2 flex-wrap">
          {isMatched ? (
            <CheckCircle2 size={15} className="shrink-0 text-emerald-500" />
          ) : (
            <AlertCircle size={15} className="shrink-0 text-amber-500" />
          )}
          <span>
            Total Termin: <strong>{formatRupiah(sumTerms)}</strong> dari Grand Total{' '}
            <strong>{formatRupiah(total)}</strong>
            {!isMatched && (
              <span className="ml-1 font-bold">
                ({diff > 0 ? `Kurang ${formatRupiah(diff)}` : `Lebih ${formatRupiah(Math.abs(diff))}`})
              </span>
            )}
          </span>
        </div>

        {!isMatched && !disabled && (
          <button
            type="button"
            onClick={handleAutoBalance}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-white font-semibold hover:bg-amber-600 transition"
          >
            <Sparkles size={13} /> Sesuaikan Otomatis
          </button>
        )}
      </div>
    </div>
  );
}
import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import PaymentTermsEditor, {
  addDaysToDateStr,
  toDateInput,
} from '@/Components/Orders/PaymentTermsEditor';
import { Head, Link } from '@inertiajs/react';
import {
  ArrowLeft, RefreshCw, CheckCircle2, AlertCircle,
  UploadCloud, Save, Mail, Receipt, CreditCard, QrCode, Landmark,
  Printer, Calendar, Clock, Eye, Download, FileText, History, X, Paperclip, Pencil
} from 'lucide-react';

// ============ HELPERS ============
const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');

const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

const formatDateOnly = (d) =>
  d
    ? new Date(d).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const toDateTimeLocalValue = (d = new Date()) => {
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
};

const isPdfFile = (fileType = '', fileName = '') => {
  return (
    String(fileType).toLowerCase().includes('pdf') ||
    String(fileName).toLowerCase().endsWith('.pdf')
  );
};

function getBasePath() {
  return window.location.pathname.replace(/\/invoices.*$/, '');
}

function PaymentStatusBadge({ status, isOverdue }) {
  const labels = {
    unpaid: 'Unpaid',
    partial: 'Partial',
    paid: 'Paid',
    overdue: 'Overdue',
    cancelled: 'Cancelled',
  };
  const colors = {
    unpaid: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40',
    partial: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40',
    paid: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40',
    overdue: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/40',
    cancelled: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/40',
  };
  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      <span
        className={`inline-block text-[11px] sm:text-xs px-2.5 py-0.5 sm:py-1 rounded-full font-medium border shrink-0 ${
          colors[status] || colors.unpaid
        }`}
      >
        {labels[status] || status}
      </span>
      {isOverdue && status !== 'paid' && status !== 'cancelled' && (
        <span className="inline-block text-[11px] sm:text-xs px-2.5 py-0.5 sm:py-1 rounded-full font-semibold border bg-red-600/15 text-red-600 dark:text-red-400 border-red-500/40 shrink-0">
          Jatuh Tempo Terlewat
        </span>
      )}
    </div>
  );
}

function TermStatusBadge({ status, isOverdue }) {
  const labels = {
    paid: 'Lunas',
    partial: 'Sebagian',
    unpaid: 'Belum Bayar',
  };
  const colors = {
    paid: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40',
    partial: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40',
    unpaid: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40',
  };
  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      <span className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-semibold border ${colors[status] || colors.unpaid}`}>
        {labels[status] || status}
      </span>
      {isOverdue && status !== 'paid' && (
        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-red-600/15 text-red-500 border border-red-500/40">
          Terlewat
        </span>
      )}
    </div>
  );
}

// ============ MAIN COMPONENT ============
export default function InvoiceShow({ invoiceId }) {
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // Jadwal Termin Editor
  const [editingTerms, setEditingTerms] = useState(false);
  const [termsDraft, setTermsDraft] = useState([]);
  const [savingTerms, setSavingTerms] = useState(false);

  // Form Pembayaran
  const [selectedTermId, setSelectedTermId] = useState('');
  const [paymentType, setPaymentType] = useState('full');
  const [payMethod, setPayMethod] = useState('manual');
  const [payAmount, setPayAmount] = useState('');
  const [paidAt, setPaidAt] = useState(toDateTimeLocalValue());
  const [payNotes, setPayNotes] = useState('');
  const [payFile, setPayFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Modal Preview Bukti Pembayaran
  const [previewFile, setPreviewFile] = useState(null);

  // Modal Email
  const [emailOpen, setEmailOpen] = useState(false);
  const [sendToCustomer, setSendToCustomer] = useState(true);
  const [sendToPic, setSendToPic] = useState(true);
  const [sendingEmail, setSendingEmail] = useState(false);

  const basePath = getBasePath();

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3500);
  };

  // ============ LOAD DATA ============
  const load = () => {
    setLoading(true);
    setError('');
    fetch(`/api/v1/invoices/${invoiceId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          const inv = d.data;
          setInvoice(inv);

          const grandTotal = Number(inv.orders?.grand_total || 0);
          const totalPaid = Number(inv.total_paid || 0);
          const rem = Math.max(grandTotal - totalPaid, 0);
          const terms = inv.invoice_terms || [];

          const fallbackStart =
            toDateInput(inv.issued_at || inv.created_at) || toDateInput(new Date());
          const fallbackDue =
            toDateInput(inv.due_date) || addDaysToDateStr(fallbackStart, 14);

          const mappedDraft =
            terms.length > 0
              ? terms.map((t, idx) => ({
                  id: t.id,
                  term_number: Number(t.term_number || idx + 1),
                  name: t.name || `Termin ${idx + 1}`,
                  percentage:
                    t.percentage !== null && t.percentage !== undefined
                      ? Number(t.percentage)
                      : grandTotal > 0
                      ? Math.round((Number(t.amount || 0) / grandTotal) * 10000) / 100
                      : 0,
                  amount: Number(t.amount || 0),
                  paid_amount: Number(t.paid_amount || 0),
                  status: t.status || 'unpaid',
                  start_date: toDateInput(t.start_date) || fallbackStart,
                  due_date: toDateInput(t.due_date) || fallbackDue,
                  notes: t.notes || '',
                }))
              : [
                  {
                    term_number: 1,
                    name: 'Termin 1 (Lunas 100%)',
                    percentage: 100,
                    amount: grandTotal,
                    paid_amount: totalPaid,
                    status: inv.status === 'paid' ? 'paid' : totalPaid > 0 ? 'partial' : 'unpaid',
                    start_date: fallbackStart,
                    due_date: fallbackDue,
                    notes: '',
                  },
                ];

          setTermsDraft(mappedDraft);

          const firstOpenTerm = terms.find((t) => t.status !== 'paid');
          if (firstOpenTerm) {
            setSelectedTermId(String(firstOpenTerm.id));
            setPaymentType('full');
            setPayAmount(Number(firstOpenTerm.remaining || 0));
          } else {
            setSelectedTermId('');
            setPaymentType('full');
            setPayAmount(rem > 0 ? rem : '');
          }

          setPaidAt(toDateTimeLocalValue());
        } else {
          setError(d.message || 'Gagal ambil data');
        }
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId]);

  // ============ SIMPAN JADWAL TERMIN ============
  const handleSaveTerms = async () => {
    if (!invoice) return;
    const grandTotal = Number(invoice.orders?.grand_total || 0);

    if (!termsDraft || termsDraft.length === 0) {
      return showToast('error', 'Minimal harus ada 1 termin pembayaran.');
    }

    let sumAmt = 0;
    for (let i = 0; i < termsDraft.length; i++) {
      const t = termsDraft[i];
      if (!t.name?.trim()) return showToast('error', `Nama Termin ${i + 1} wajib diisi.`);
      if (!t.start_date || !t.due_date) {
        return showToast('error', `Tanggal mulai & jatuh tempo wajib diisi pada ${t.name}.`);
      }
      if (t.due_date < t.start_date) {
        return showToast('error', `Jatuh tempo pada ${t.name} tidak boleh lebih awal dari tanggal mulai.`);
      }
      sumAmt += Number(t.amount || 0);
    }

    if (Math.abs(sumAmt - grandTotal) > 1) {
      return showToast(
        'error',
        `Total termin (${formatRupiah(sumAmt)}) harus sama dengan Total Tagihan (${formatRupiah(grandTotal)}).`
      );
    }

    setSavingTerms(true);
    try {
      const res = await fetch(`/api/v1/invoices/${invoiceId}/terms`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          terms: termsDraft.map((t, idx) => ({
            term_number: idx + 1,
            name: t.name.trim(),
            percentage: t.percentage !== '' && t.percentage !== null ? Number(t.percentage) : null,
            amount: Number(t.amount || 0),
            start_date: t.start_date,
            due_date: t.due_date,
            notes: t.notes || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast('error', data.message || 'Gagal menyimpan jadwal termin');
      } else {
        setEditingTerms(false);
        load();
        showToast('success', data.message || 'Jadwal termin berhasil diperbarui');
      }
    } catch {
      showToast('error', 'Gagal menghubungi server');
    } finally {
      setSavingTerms(false);
    }
  };

  // ============ PRINT / SAVE PDF ============
  const handlePrintPdf = () => {
    if (!invoice) return;

    const grandTotal = Number(invoice.orders?.grand_total || 0);
    const totalPaid = Number(invoice.total_paid || 0);
    const remaining = grandTotal - totalPaid;
    const services = invoice.orders?.order_services || [];
    const terms = invoice.invoice_terms || [];
    const payments = invoice.invoice_payments || [];
    const customerName = invoice.orders?.customer_name_snapshot || invoice.customers?.name || '—';
    const customerAddress = invoice.orders?.customer_address_snapshot || invoice.customers?.address || '—';
    const customerEmail = invoice.customers?.email || '—';
    const customerPhone = invoice.customers?.phone || '—';
    const picName = invoice.orders?.pic_name_snapshot || '—';
    const picEmail = invoice.orders?.pic_email_snapshot || '';

    const statusLabelMap = {
      paid: 'LUNAS (PAID)',
      partial: 'DIBAYAR SEBAGIAN (PARTIAL)',
      unpaid: 'BELUM DIBAYAR (UNPAID)',
      overdue: 'JATUH TEMPO (OVERDUE)',
      cancelled: 'DIBATALKAN (CANCELLED)',
    };
    const statusColorMap = {
      paid: '#059669',
      partial: '#d97706',
      unpaid: '#dc2626',
      overdue: '#ea580c',
      cancelled: '#6b7280',
    };
    const effectiveStatus =
      invoice.is_overdue && invoice.status !== 'paid' && invoice.status !== 'cancelled'
        ? 'overdue'
        : invoice.status;

    const servicesRowsHtml = services
      .map(
        (svc, idx) => `
        <tr>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${idx + 1}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb;">
            <div style="font-weight: 600; color: #111827;">${svc.service_name_snapshot || '-'}</div>
            ${svc.category_name_snapshot ? `<div style="font-size: 11px; color: #6b7280; margin-top: 2px;">${svc.category_name_snapshot}</div>` : ''}
          </td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${svc.quantity}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; text-align: right;">${formatRupiah(svc.price_deal)}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: 600;">${formatRupiah(svc.subtotal)}</td>
        </tr>`
      )
      .join('');

    const termsRowsHtml =
      terms.length > 0
        ? `
        <div style="margin-top: 22px;">
          <h3 style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #374151; margin: 0 0 8px 0;">Jadwal Termin Pembayaran</h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
            <thead>
              <tr style="background: #f3f4f6;">
                <th style="padding: 8px 10px; text-align: left; border-bottom: 1px solid #d1d5db;">Termin</th>
                <th style="padding: 8px 10px; text-align: left; border-bottom: 1px solid #d1d5db;">Periode & Jatuh Tempo</th>
                <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #d1d5db;">Nominal</th>
                <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #d1d5db;">Dibayar</th>
                <th style="padding: 8px 10px; text-align: center; border-bottom: 1px solid #d1d5db;">Status</th>
              </tr>
            </thead>
            <tbody>
              ${terms
                .map(
                  (t) => `
                <tr>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; font-weight: 600;">${t.name}</td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb;">${formatDateOnly(t.start_date)} s/d <strong>${formatDateOnly(t.due_date)}</strong></td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: 600;">${formatRupiah(t.amount)}</td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right; color: #059669;">${formatRupiah(t.paid_amount)}</td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: center; font-weight: 700; color: ${
                    t.status === 'paid' ? '#059669' : t.status === 'partial' ? '#d97706' : '#dc2626'
                  };">${t.status === 'paid' ? 'LUNAS' : t.status === 'partial' ? 'SEBAGIAN' : 'BELUM BAYAR'}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`
        : '';

    const paymentsRowsHtml =
      payments.length > 0
        ? `
        <div style="margin-top: 22px;">
          <h3 style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #374151; margin: 0 0 8px 0;">Riwayat Pembayaran</h3>
          <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
            <thead>
              <tr style="background: #f3f4f6;">
                <th style="padding: 8px 10px; text-align: left; border-bottom: 1px solid #d1d5db;">Tanggal Bayar</th>
                <th style="padding: 8px 10px; text-align: left; border-bottom: 1px solid #d1d5db;">Termin / Metode</th>
                <th style="padding: 8px 10px; text-align: left; border-bottom: 1px solid #d1d5db;">Catatan</th>
                <th style="padding: 8px 10px; text-align: right; border-bottom: 1px solid #d1d5db;">Nominal</th>
              </tr>
            </thead>
            <tbody>
              ${payments
                .map(
                  (p) => `
                <tr>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb;">${formatDateTime(p.paid_at)}</td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb;">${p.invoice_terms?.name ? `<strong>${p.invoice_terms.name}</strong> • ` : ''}${String(p.payment_method || 'manual').toUpperCase()}</td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb;">${p.notes || '—'}</td>
                  <td style="padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: 600; color: #059669;">${formatRupiah(p.amount)}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`
        : '';

    const printHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${invoice.invoice_number}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      color: #111827;
      margin: 0;
      padding: 0;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .container { max-width: 780px; margin: 0 auto; padding: 8px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #082f49; padding-bottom: 18px; margin-bottom: 22px; }
    .brand h1 { margin: 0; font-size: 24px; letter-spacing: 0.12em; color: #082f49; }
    .brand p { margin: 3px 0 0; font-size: 12px; color: #4b5563; }
    .inv-meta { text-align: right; }
    .inv-title { font-size: 22px; font-weight: 800; color: #082f49; margin: 0; }
    .inv-num { font-family: monospace; font-size: 14px; font-weight: 700; margin-top: 4px; }
    .status-pill {
      display: inline-block;
      margin-top: 8px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      color: #ffffff;
      background: ${statusColorMap[effectiveStatus] || '#dc2626'};
    }
    .grid { display: flex; justify-content: space-between; gap: 24px; margin-bottom: 24px; font-size: 12px; }
    .box { flex: 1; background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 14px; }
    .box h4 { margin: 0 0 8px 0; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; }
    .box p { margin: 3px 0; line-height: 1.5; }
    table.items { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    table.items thead th { background: #082f49; color: #ffffff; padding: 10px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
    .totals-wrap { display: flex; justify-content: flex-end; margin-top: 18px; }
    .totals { width: 300px; font-size: 13px; }
    .totals .row { display: flex; justify-content: space-between; padding: 5px 0; }
    .totals .grand { border-top: 2px solid #082f49; margin-top: 6px; padding-top: 8px; font-size: 15px; font-weight: 800; color: #082f49; }
    .footer { margin-top: 36px; border-top: 1px dashed #d1d5db; padding-top: 14px; font-size: 11px; color: #6b7280; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="brand">
        <h1>TEKNA.ID</h1>
        <p>Solusi Digital Terbaik</p>
        <p>Jl. Teknologi No. 123, Jakarta</p>
      </div>
      <div class="inv-meta">
        <div class="inv-title">INVOICE</div>
        <div class="inv-num">${invoice.invoice_number}</div>
        <div class="status-pill">${statusLabelMap[effectiveStatus] || invoice.status}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <h4>Ditagihkan Kepada</h4>
        <p style="font-weight: 700; font-size: 14px; color: #111827;">${customerName}</p>
        <p>${customerAddress}</p>
        <p>Email: ${customerEmail}</p>
        ${customerPhone !== '—' ? `<p>Telp: ${customerPhone}</p>` : ''}
        <p style="margin-top: 6px;"><strong>PIC:</strong> ${picName}${picEmail ? ` (${picEmail})` : ''}</p>
      </div>
      <div class="box">
        <h4>Informasi Tagihan</h4>
        <p><strong>No. Order:</strong> ${invoice.orders?.order_number || '—'}</p>
        <p><strong>Nama Proyek:</strong> ${invoice.orders?.name || '—'}</p>
        <p><strong>Tanggal Terbit:</strong> ${formatDateOnly(invoice.issued_at || invoice.created_at)}</p>
        <p style="color: ${invoice.due_date ? '#dc2626' : '#111827'};"><strong>Jatuh Tempo Akhir:</strong> ${formatDateOnly(invoice.due_date)}</p>
        ${invoice.paid_at ? `<p style="color: #059669;"><strong>Lunas Pada:</strong> ${formatDateTime(invoice.paid_at)}</p>` : ''}
      </div>
    </div>

    <table class="items">
      <thead>
        <tr>
          <th style="width: 44px; text-align: center;">No</th>
          <th style="text-align: left;">Deskripsi Layanan</th>
          <th style="width: 60px; text-align: center;">Qty</th>
          <th style="width: 140px; text-align: right;">Harga</th>
          <th style="width: 150px; text-align: right;">Subtotal</th>
        </tr>
      </thead>
      <tbody>
        ${servicesRowsHtml}
      </tbody>
    </table>

    <div class="totals-wrap">
      <div class="totals">
        <div class="row"><span>Subtotal</span><span>${formatRupiah(invoice.orders?.subtotal)}</span></div>
        ${Number(invoice.orders?.discount) > 0 ? `<div class="row" style="color: #dc2626;"><span>Diskon</span><span>-${formatRupiah(invoice.orders?.discount)}</span></div>` : ''}
        <div class="row"><span>Pajak (${Number(invoice.orders?.tax_rate || 0)}%)</span><span>${formatRupiah(invoice.orders?.tax)}</span></div>
        <div class="row grand"><span>Grand Total</span><span>${formatRupiah(grandTotal)}</span></div>
        <div class="row" style="color: #059669; font-weight: 700;"><span>Sudah Dibayar</span><span>${formatRupiah(totalPaid)}</span></div>
        <div class="row" style="color: #dc2626; font-weight: 700; font-size: 14px;"><span>Sisa Tagihan</span><span>${formatRupiah(remaining)}</span></div>
      </div>
    </div>

    ${termsRowsHtml}
    ${paymentsRowsHtml}

    <div class="footer">
      <p style="margin: 0;">Terima kasih atas kepercayaan Anda menggunakan layanan TEKNA.ID.</p>
      <p style="margin: 4px 0 0;">Dokumen ini diterbitkan secara elektronik dan sah tanpa tanda tangan basah.</p>
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`;

    const printWindow = window.open('', '_blank', 'width=900,height=750');
    if (!printWindow) {
      showToast('error', 'Popup diblokir browser. Izinkan popup untuk cetak PDF.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(printHtml);
    printWindow.document.close();
  };

  // ============ HANDLERS PEMBAYARAN ============
  const getPayableMax = (termId) => {
    if (!invoice) return 0;
    const totalRemaining = Math.max(
      Number(invoice.orders?.grand_total || 0) - Number(invoice.total_paid || 0),
      0
    );
    if (!termId) return totalRemaining;
    const found = (invoice.invoice_terms || []).find((t) => String(t.id) === String(termId));
    return found ? Math.max(Number(found.remaining || 0), 0) : totalRemaining;
  };

  const handleSelectedTermChange = (termId) => {
    setSelectedTermId(termId);
    const maxAmt = getPayableMax(termId);
    if (paymentType === 'full') {
      setPayAmount(maxAmt > 0 ? maxAmt : '');
    } else if (Number(payAmount) > maxAmt) {
      setPayAmount(maxAmt > 0 ? maxAmt : '');
    }
  };

  const handleQuickPayTerm = (term) => {
    setSelectedTermId(String(term.id));
    setPaymentType('full');
    setPayAmount(Number(term.remaining || 0));
    const el = document.getElementById('payment-form-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleTypeChange = (type) => {
    setPaymentType(type);
    if (type === 'full') {
      const maxAmt = getPayableMax(selectedTermId);
      setPayAmount(maxAmt > 0 ? maxAmt : '');
    } else {
      setPayAmount('');
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!payAmount || Number(payAmount) <= 0) {
      return showToast('error', 'Nominal tidak valid');
    }
    setSubmitting(true);

    const formData = new FormData();
    formData.append('amount', payAmount);
    formData.append('payment_method', 'manual');
    formData.append('payment_type', paymentType);
    if (selectedTermId) formData.append('invoice_term_id', selectedTermId);
    if (paidAt) formData.append('paid_at', new Date(paidAt).toISOString());
    if (payNotes.trim()) formData.append('notes', payNotes.trim());
    if (payFile) formData.append('proof_file', payFile);

    try {
      const res = await fetch(`/api/v1/invoices/${invoiceId}/pay`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showToast('error', data.message || 'Gagal update pembayaran');
      } else {
        setPayFile(null);
        setPayNotes('');
        load();
        showToast('success', 'Pembayaran manual berhasil dicatat');
      }
    } catch {
      showToast('error', 'Gagal menghubungi server');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQrisSubmit = async () => {
    if (!payAmount || Number(payAmount) <= 0) {
      return showToast('error', 'Nominal tidak valid');
    }
    setSubmitting(true);

    const formData = new FormData();
    formData.append('amount', payAmount);
    formData.append('payment_method', 'qris');
    formData.append('payment_type', paymentType);
    if (selectedTermId) formData.append('invoice_term_id', selectedTermId);
    if (paidAt) formData.append('paid_at', new Date(paidAt).toISOString());
    if (payNotes.trim()) formData.append('notes', payNotes.trim());

    try {
      const res = await fetch(`/api/v1/invoices/${invoiceId}/pay`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showToast('error', data.message || 'Gagal memproses QRIS');
      } else {
        setPayNotes('');
        load();
        showToast('success', 'Pembayaran QRIS berhasil diproses');
      }
    } catch {
      showToast('error', 'Gagal menghubungi server');
    } finally {
      setSubmitting(false);
    }
  };

  // Kirim Email
  const handleSendEmail = async () => {
    setSendingEmail(true);
    try {
      const res = await fetch(`/api/v1/invoices/${invoiceId}/send-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          send_to_customer: sendToCustomer,
          send_to_pic: sendToPic,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showToast('error', data.message || 'Gagal mengirim email');
      } else {
        setEmailOpen(false);
        showToast('success', data.message);
      }
    } catch {
      showToast('error', 'Gagal menghubungi server');
    } finally {
      setSendingEmail(false);
    }
  };

  // ============ LOADING STATE ============
  if (loading) {
    return (
      <RoleLayout>
        <Head title="Detail Invoice" />
        <div className="p-8 sm:p-12 text-center text-brand-text-muted">
          <RefreshCw size={24} className="animate-spin mx-auto mb-3 text-brand-accent" />
          <p className="text-xs sm:text-sm">Loading invoice...</p>
        </div>
      </RoleLayout>
    );
  }

  // ============ ERROR STATE ============
  if (error || !invoice) {
    return (
      <RoleLayout>
        <Head title="Detail Invoice" />
        <div className="p-6 sm:p-8 text-center">
          <p className="text-red-600 dark:text-red-400 mb-3 text-xs sm:text-sm">
            Error: {error || 'Data tidak ditemukan'}
          </p>
          <Link
            href={`${basePath}/invoices`}
            className="text-brand-accent underline hover:no-underline text-xs sm:text-sm font-medium"
          >
            ← Kembali ke daftar
          </Link>
        </div>
      </RoleLayout>
    );
  }

  // ============ DERIVED VALUES ============
  const grandTotal = Number(invoice.orders?.grand_total || 0);
  const totalPaid = Number(invoice.total_paid || 0);
  const remaining = Math.max(grandTotal - totalPaid, 0);
  const services = invoice.orders?.order_services || [];
  const invoiceTerms = invoice.invoice_terms || [];
  const unpaidTerms = invoiceTerms.filter((t) => t.status !== 'paid');
  const maxPayable = getPayableMax(selectedTermId);
  const selectedTermObj = invoiceTerms.find((t) => String(t.id) === String(selectedTermId)) || null;
  const paymentHistory = invoice.invoice_payments || [];
  const attachments = invoice.invoice_attachments || [];
  const customerName = invoice.orders?.customer_name_snapshot || invoice.customers?.name || '—';
  const picName = invoice.orders?.pic_name_snapshot || '—';

  return (
    <RoleLayout>
      <Head title={`Invoice — ${invoice.invoice_number}`} />

      {/* Toast Notification */}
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
        <Link
          href={`${basePath}/invoices`}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-brand-text-muted hover:text-brand-accent transition mb-6"
        >
          <ArrowLeft size={16} /> Kembali ke Invoices
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-brand-text flex items-center gap-2.5 flex-wrap">
              <span>Detail Tagihan</span>
              <PaymentStatusBadge status={invoice.status} isOverdue={invoice.is_overdue} />
            </h1>
            <p className="text-xs sm:text-sm text-brand-text-muted mt-1 font-mono">
              {invoice.invoice_number} &bull; {invoice.orders?.name || '—'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="justify-center bg-brand-primary border border-brand-border text-brand-text px-4 py-2.5 sm:py-2 rounded-xl hover:bg-brand-muted hover:border-brand-accent flex items-center gap-2 text-xs sm:text-sm font-semibold transition shadow-sm"
            >
              <Printer size={16} className="text-brand-accent" /> Print / PDF Invoice
            </button>
            <button
              type="button"
              onClick={() => setEmailOpen(true)}
              className="justify-center bg-brand-accent text-brand-primary px-4 py-2.5 sm:py-2 rounded-xl hover:bg-brand-accent2 flex items-center gap-2 text-xs sm:text-sm font-semibold transition shadow-sm"
            >
              <Mail size={16} /> Kirim ke Email
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan 3 Kolom */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-5 shadow-sm">
          <div className="text-[11px] sm:text-xs text-brand-text-muted uppercase tracking-widest font-semibold mb-1">
            Total Tagihan
          </div>
          <div className="text-xl sm:text-2xl font-bold text-brand-text">
            {formatRupiah(grandTotal)}
          </div>
        </div>
        <div className="bg-emerald-500/10 rounded-xl border border-emerald-500/30 p-4 sm:p-5 shadow-sm">
          <div className="text-[11px] sm:text-xs text-emerald-600 dark:text-emerald-400 uppercase tracking-widest font-semibold mb-1">
            Sudah Dibayar
          </div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatRupiah(totalPaid)}
          </div>
        </div>
        <div className="bg-red-500/10 rounded-xl border border-red-500/30 p-4 sm:p-5 shadow-sm">
          <div className="text-[11px] sm:text-xs text-red-600 dark:text-red-400 uppercase tracking-widest font-semibold mb-1">
            Sisa Tagihan
          </div>
          <div className="text-xl sm:text-2xl font-bold text-red-600 dark:text-red-400">
            {formatRupiah(remaining)}
          </div>
        </div>
      </div>

      {/* ============ JADWAL TERMIN PEMBAYARAN (TERMIN 1, TERMIN 2, DST.) ============ */}
      <div className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-6 mb-4 sm:mb-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-brand-border pb-3 mb-4">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-brand-text uppercase tracking-widest flex items-center gap-2">
              <Calendar size={16} className="text-brand-accent shrink-0" />
              <span>Jadwal Termin Pembayaran ({invoiceTerms.length})</span>
            </h3>
            <p className="text-xs text-brand-text-muted mt-0.5">
              Jatuh tempo akhir invoice:{' '}
              <strong className={invoice.is_overdue ? 'text-red-500' : 'text-brand-text'}>
                {formatDateOnly(invoice.due_date)}
              </strong>
            </p>
          </div>

          {invoice.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => setEditingTerms((prev) => !prev)}
              className="self-start sm:self-auto px-3.5 py-2 rounded-xl text-xs font-semibold bg-brand-primary border border-brand-border text-brand-text hover:border-brand-accent hover:text-brand-accent flex items-center gap-1.5 transition"
            >
              {editingTerms ? (
                <>
                  <X size={14} /> Batal Edit
                </>
              ) : (
                <>
                  <Pencil size={14} /> Atur / Edit Termin
                </>
              )}
            </button>
          )}
        </div>

        {editingTerms ? (
          <div className="space-y-4">
            <PaymentTermsEditor
              terms={termsDraft}
              onChange={setTermsDraft}
              grandTotal={grandTotal}
              defaultStartDate={toDateInput(invoice.issued_at || invoice.created_at) || toDateInput(new Date())}
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-brand-border">
              <button
                type="button"
                disabled={savingTerms}
                onClick={() => setEditingTerms(false)}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-brand-muted text-brand-text transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingTerms}
                onClick={handleSaveTerms}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-brand-accent text-brand-primary hover:bg-brand-accent2 flex items-center gap-1.5 transition disabled:opacity-50"
              >
                {savingTerms ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                {savingTerms ? 'Menyimpan...' : 'Simpan Jadwal Termin'}
              </button>
            </div>
          </div>
        ) : invoiceTerms.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <p className="text-xs sm:text-sm text-brand-text-muted">
              Belum ada pembagian termin pada invoice ini.
            </p>
            {invoice.status !== 'cancelled' && (
              <button
                type="button"
                onClick={() => setEditingTerms(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-brand-accent/15 text-brand-accent border border-brand-accent/40 hover:bg-brand-accent/25 transition"
              >
                + Buat Pembagian Termin
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {invoiceTerms.map((t) => (
              <div
                key={t.id}
                className={`p-3.5 sm:p-4 rounded-xl border transition flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  t.is_overdue && t.status !== 'paid'
                    ? 'bg-red-500/5 border-red-500/35'
                    : 'bg-brand-primary/40 border-brand-border/60'
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-brand-accent/15 text-brand-accent text-xs font-bold border border-brand-accent/30 shrink-0">
                      {t.term_number}
                    </span>
                    <span className="text-sm font-bold text-brand-text">{t.name}</span>
                    {t.percentage !== null && t.percentage !== undefined && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-muted text-brand-text-muted border border-brand-border">
                        {Number(t.percentage)}%
                      </span>
                    )}
                    <TermStatusBadge status={t.status} isOverdue={t.is_overdue} />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={12} className="text-brand-accent shrink-0" />
                      Dari <strong className="text-brand-text">{formatDateOnly(t.start_date)}</strong> s/d Jatuh Tempo{' '}
                      <strong className={t.is_overdue && t.status !== 'paid' ? 'text-red-500' : 'text-brand-text'}>
                        {formatDateOnly(t.due_date)}
                      </strong>
                    </span>
                    {t.paid_at && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Lunas: {formatDateOnly(t.paid_at)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-brand-border/40">
                  <div className="text-left sm:text-right">
                    <div className="text-sm sm:text-base font-bold text-brand-text">
                      {formatRupiah(t.amount)}
                    </div>
                    <div className="text-[11px] text-brand-text-muted">
                      Dibayar: <span className="text-emerald-500 font-semibold">{formatRupiah(t.paid_amount)}</span>
                      {t.remaining > 0 && (
                        <>
                          {' '}• Sisa: <span className="text-red-500 font-semibold">{formatRupiah(t.remaining)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {t.status !== 'paid' && invoice.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleQuickPayTerm(t)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-brand-accent text-brand-primary hover:bg-brand-accent2 transition shadow-sm whitespace-nowrap"
                    >
                      Bayar Termin Ini
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ============ FORM PEMBAYARAN ============ */}
      <div
        id="payment-form-section"
        className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-6 mb-4 sm:mb-6 shadow-sm w-full"
      >
        <h3 className="text-xs sm:text-sm font-bold text-brand-text uppercase tracking-widest mb-4 sm:mb-6 flex items-center gap-2 border-b border-brand-border pb-3">
          <CreditCard size={16} className="text-brand-accent shrink-0" />
          <span>Proses Pembayaran</span>
        </h3>

        {invoice.status === 'paid' ? (
          <div className="bg-emerald-500/10 border border-emerald-500/30 p-6 sm:p-8 rounded-xl flex flex-col items-center justify-center text-center">
            <CheckCircle2 size={44} className="text-emerald-500 dark:text-emerald-400 mb-2 sm:mb-3" />
            <p className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400">Lunas</p>
            <p className="text-xs sm:text-sm text-emerald-700/80 dark:text-emerald-300/80 mt-1">
              Tagihan ini sudah dibayar sepenuhnya{invoice.paid_at ? ` pada ${formatDateTime(invoice.paid_at)}` : ''}.
            </p>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-5 w-full">
            {/* Pilih Termin */}
            {unpaidTerms.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                  Pilih Termin yang Dibayar
                </label>
                <select
                  value={selectedTermId}
                  onChange={(e) => handleSelectedTermChange(e.target.value)}
                  className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-sm text-brand-text focus:outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30 transition shadow-sm"
                >
                  <option value="">
                    Otomatis / Semua Sisa Tagihan ({formatRupiah(remaining)})
                  </option>
                  {unpaidTerms.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name} — Sisa {formatRupiah(t.remaining)} (Jatuh tempo: {formatDateOnly(t.due_date)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* 1. Tipe Pembayaran */}
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-2">
                1. Pilih Tipe Pembayaran
              </label>
              <div className="flex gap-2.5 sm:gap-3 w-full">
                <button
                  type="button"
                  onClick={() => handleTypeChange('full')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 sm:py-3 px-3 text-xs sm:text-sm font-semibold rounded-xl border transition ${
                    paymentType === 'full'
                      ? 'bg-brand-accent/15 border-brand-accent text-brand-accent shadow-sm'
                      : 'bg-brand-primary border-brand-border text-brand-text-muted hover:text-brand-text'
                  }`}
                >
                  <Landmark size={15} className="shrink-0" />{' '}
                  {selectedTermObj ? `Lunas ${selectedTermObj.name}` : 'Lunas (Full)'}
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange('dp')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 sm:py-3 px-3 text-xs sm:text-sm font-semibold rounded-xl border transition ${
                    paymentType === 'dp'
                      ? 'bg-brand-accent/15 border-brand-accent text-brand-accent shadow-sm'
                      : 'bg-brand-primary border-brand-border text-brand-text-muted hover:text-brand-text'
                  }`}
                >
                  <CreditCard size={15} className="shrink-0" /> Sebagian / Cicilan
                </button>
              </div>
            </div>

            {/* 2. Nominal & Tanggal Bayar */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                  2. Nominal Bayar (Rp)
                </label>
                <input
                  type="number"
                  min="1"
                  max={maxPayable}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  readOnly={paymentType === 'full'}
                  placeholder={`Maksimal ${maxPayable}`}
                  className={`w-full border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm font-semibold focus:outline-none transition shadow-sm ${
                    paymentType === 'full'
                      ? 'bg-brand-muted/50 border-brand-border text-brand-text-muted cursor-not-allowed'
                      : 'bg-brand-primary border-brand-border text-brand-text focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30'
                  }`}
                />
                {paymentType === 'full' && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                    *Nominal otomatis terisi sesuai sisa {selectedTermObj ? selectedTermObj.name : 'tagihan'}.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                  3. Tanggal & Waktu Bayar
                </label>
                <input
                  type="datetime-local"
                  value={paidAt}
                  onChange={(e) => setPaidAt(e.target.value)}
                  className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30 transition shadow-sm"
                />
              </div>
            </div>

            {/* 4. Catatan Pembayaran */}
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                4. Catatan Pembayaran (Opsional)
              </label>
              <input
                type="text"
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                placeholder="Misal: Transfer BCA a.n. PT ABC termin 1"
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text placeholder:text-brand-text-muted/60 focus:outline-none focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30 transition shadow-sm"
              />
            </div>

            {/* 5. Metode */}
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-2">
                5. Pilih Metode Pembayaran
              </label>
              <div className="flex gap-2 p-1 bg-brand-primary rounded-xl border border-brand-border shadow-sm w-full">
                <button
                  type="button"
                  onClick={() => setPayMethod('manual')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 sm:py-3 px-2 text-xs sm:text-sm font-semibold rounded-lg transition ${
                    payMethod === 'manual'
                      ? 'bg-brand-secondary text-brand-text shadow-sm'
                      : 'text-brand-text-muted hover:text-brand-text'
                  }`}
                >
                  <UploadCloud size={15} className="shrink-0" /> Transfer Manual
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod('qris')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2.5 sm:py-3 px-2 text-xs sm:text-sm font-semibold rounded-lg transition ${
                    payMethod === 'qris'
                      ? 'bg-brand-secondary text-brand-text shadow-sm'
                      : 'text-brand-text-muted hover:text-brand-text'
                  }`}
                >
                  <QrCode size={15} className="shrink-0" /> QRIS / E-Wallet
                </button>
              </div>
            </div>

            {/* Form Manual */}
            {payMethod === 'manual' && (
              <form onSubmit={handleManualSubmit} className="space-y-4 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                    Upload Bukti Transfer
                  </label>
                  <div className="relative border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 flex items-center gap-2 hover:bg-brand-primary/30 transition cursor-pointer shadow-sm bg-brand-primary/40 w-full">
                    <UploadCloud size={18} className="text-brand-text-muted shrink-0" />
                    <span className="text-xs sm:text-sm text-brand-text-muted truncate">
                      {payFile ? payFile.name : 'Pilih file (JPG/PNG/PDF)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => setPayFile(e.target.files[0])}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                </div>
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-brand-accent text-brand-primary px-6 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm transition"
                  >
                    {submitting ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
                    {submitting ? 'Memproses...' : 'Simpan Pembayaran'}
                  </button>
                </div>
              </form>
            )}

            {/* QRIS */}
            {payMethod === 'qris' && (
              <div className="flex flex-col items-center justify-center p-4 sm:p-6 border border-brand-border rounded-xl bg-brand-primary/40">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=QRIS-INV-${invoice.invoice_number}-${payAmount}`}
                  alt="QRIS Code"
                  className="w-36 h-36 sm:w-40 sm:h-40 mb-3 sm:mb-4 rounded-xl border-4 border-white shadow-lg"
                />
                <p className="text-xs sm:text-sm font-bold text-brand-text mb-1 text-center">
                  Scan QRIS untuk Membayar
                </p>
                <p className="text-[11px] sm:text-xs text-brand-text-muted mb-4 sm:mb-6 text-center max-w-xs">
                  Nominal:{' '}
                  <strong className="text-brand-accent">{formatRupiah(payAmount)}</strong>.
                  Buka m-banking atau e-wallet, lalu scan QR code.
                </p>
                <button
                  type="button"
                  onClick={handleQrisSubmit}
                  disabled={submitting}
                  className="w-full bg-blue-600 text-white py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-blue-700 disabled:opacity-50 transition shadow-md"
                >
                  {submitting ? <RefreshCw size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  {submitting ? 'Memverifikasi...' : 'Simulasi Pembayaran Lunas'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Payment History (Riwayat Pembayaran) */}
      <div className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-6 mb-4 sm:mb-6 shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-brand-border pb-3 mb-4">
          <h3 className="text-xs sm:text-sm font-bold text-brand-text uppercase tracking-widest flex items-center gap-2">
            <History size={16} className="text-brand-accent shrink-0" />
            <span>Payment History ({paymentHistory.length})</span>
          </h3>
        </div>

        {paymentHistory.length === 0 ? (
          <div className="text-center py-6 text-xs sm:text-sm text-brand-text-muted italic">
            Belum ada riwayat pembayaran yang tercatat untuk invoice ini.
          </div>
        ) : (
          <div className="space-y-3">
            {paymentHistory.map((p) => (
              <div
                key={p.id}
                className="p-3.5 sm:p-4 rounded-xl bg-brand-primary/40 border border-brand-border/60 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm sm:text-base font-bold text-emerald-600 dark:text-emerald-400">
                      {formatRupiah(p.amount)}
                    </span>
                    {p.invoice_terms?.name && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-500 border border-purple-500/30">
                        {p.invoice_terms.name}
                      </span>
                    )}
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-brand-accent/15 text-brand-accent border border-brand-accent/30">
                      {p.payment_method || 'manual'}
                    </span>
                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-brand-muted text-brand-text-muted border border-brand-border">
                      {p.payment_type === 'dp' ? 'Cicilan' : 'Full'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-brand-text-muted flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="shrink-0" />
                      {formatDateTime(p.paid_at)}
                    </span>
                    {p.users?.name && (
                      <span>Dicatat oleh: <strong className="text-brand-text">{p.users.name}</strong></span>
                    )}
                  </div>

                  {p.notes && (
                    <p className="text-xs text-brand-text/90 bg-brand-secondary/70 border border-brand-border/50 rounded-lg px-2.5 py-1.5 inline-block mt-1">
                      {p.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {p.proof_url ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewFile({
                            url: p.proof_url,
                            name: p.proof_file_name || 'Bukti Pembayaran',
                            type: p.proof_file_type || '',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-primary border border-brand-border text-brand-text hover:border-brand-accent hover:text-brand-accent flex items-center gap-1.5 transition"
                      >
                        <Eye size={14} /> Lihat Bukti
                      </button>
                      <a
                        href={`${p.proof_url}?download=1`}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-primary border border-brand-border text-brand-text-muted hover:text-brand-text flex items-center gap-1.5 transition"
                        title="Download Bukti"
                      >
                        <Download size={14} />
                      </a>
                    </>
                  ) : (
                    <span className="text-xs text-brand-text-muted italic">Tanpa lampiran</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Daftar File Lampiran Bukti */}
      {attachments.length > 0 && (
        <div className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-6 mb-6 sm:mb-8 shadow-sm">
          <h3 className="text-xs sm:text-sm font-bold text-brand-text uppercase tracking-widest flex items-center gap-2 border-b border-brand-border pb-3 mb-4">
            <Paperclip size={16} className="text-brand-accent shrink-0" />
            <span>Lampiran Bukti Pembayaran ({attachments.length})</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="p-3 rounded-xl bg-brand-primary/40 border border-brand-border/60 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-brand-accent/15 text-brand-accent flex items-center justify-center shrink-0">
                    <FileText size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-brand-text truncate">
                      {att.file_name}
                    </div>
                    <div className="text-[11px] text-brand-text-muted">
                      Diunggah: {formatDateTime(att.uploaded_at)}
                    </div>
                  </div>
                </div>

                {att.file_url && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewFile({
                          url: att.file_url,
                          name: att.file_name,
                          type: att.file_type || '',
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-brand-accent border border-brand-accent/40 hover:bg-brand-accent/10 flex items-center gap-1 transition"
                    >
                      <Eye size={13} /> Lihat
                    </button>
                    <a
                      href={`${att.file_url}?download=1`}
                      className="p-1.5 rounded-lg text-brand-text-muted border border-brand-border hover:text-brand-text transition"
                      title="Download"
                    >
                      <Download size={14} />
                    </a>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Struk */}
      <div className="border-t border-brand-border pt-6 sm:pt-8">
        <h2 className="text-base sm:text-lg font-bold text-brand-text mb-3 sm:mb-4 flex items-center gap-2">
          <Receipt size={18} className="text-brand-accent shrink-0" />
          <span>Preview Struk Tagihan</span>
        </h2>

        <div className="bg-white text-black p-4 sm:p-8 rounded-xl shadow-xl border border-gray-300 max-w-md mx-auto font-mono relative overflow-hidden text-xs">
          <div className="absolute top-0 left-0 right-0 h-2 bg-[radial-gradient(circle,transparent,transparent_50%,#f3f4f6_50%,#f3f4f6_100%)] bg-[length:10px_10px]" />

          <div className="text-center mb-4 sm:mb-6 pt-2 sm:pt-4">
            <h2 className="text-lg sm:text-xl font-bold uppercase tracking-widest">TEKNA.ID</h2>
            <p className="text-[11px] text-gray-500 mt-0.5">Solusi Digital Terbaik</p>
            <p className="text-[11px] text-gray-500">Jl. Teknologi No. 123, Jakarta</p>
          </div>

          <div className="text-[11px] sm:text-xs space-y-1 border-t border-b border-dashed border-gray-300 py-2.5 sm:py-3 mb-4">
            <div className="flex justify-between">
              <span>No. Invoice:</span>{' '}
              <span className="font-bold">{invoice.invoice_number}</span>
            </div>
            <div className="flex justify-between">
              <span>Tanggal:</span> <span>{formatDateTime(invoice.created_at)}</span>
            </div>
            {invoice.due_date && (
              <div className="flex justify-between text-red-600 font-bold">
                <span>Jatuh Tempo:</span> <span>{formatDateOnly(invoice.due_date)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Customer:</span>{' '}
              <span className="truncate max-w-[160px]">{customerName}</span>
            </div>
            <div className="flex justify-between">
              <span>PIC:</span> <span className="truncate max-w-[160px]">{picName}</span>
            </div>
          </div>

          {/* Rincian Layanan */}
          <div className="mb-4">
            <div className="flex justify-between text-[11px] sm:text-xs font-bold border-b border-gray-300 pb-1 mb-2">
              <span>Item</span>
              <span>Total</span>
            </div>
            {services.map((svc) => (
              <div key={svc.id} className="flex justify-between text-[11px] sm:text-xs mb-1.5 gap-2">
                <div className="flex-1 min-w-0">
                  <div className="truncate">{svc.service_name_snapshot}</div>
                  <div className="text-[10px] text-gray-500">
                    {svc.quantity} x {formatRupiah(svc.price_deal)}
                  </div>
                </div>
                <div className="text-right shrink-0">{formatRupiah(svc.subtotal)}</div>
              </div>
            ))}
          </div>

          {/* Ringkasan */}
          <div className="text-[11px] sm:text-xs space-y-1 border-t border-dashed border-gray-300 pt-3 mb-4">
            <div className="flex justify-between">
              <span>Subtotal</span> <span>{formatRupiah(invoice.orders?.subtotal)}</span>
            </div>
            {Number(invoice.orders?.discount) > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>Diskon</span> <span>-{formatRupiah(invoice.orders?.discount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Pajak</span> <span>{formatRupiah(invoice.orders?.tax)}</span>
            </div>
            <div className="flex justify-between font-bold text-xs sm:text-sm pt-2 border-t border-gray-300 mt-2">
              <span>Grand Total</span> <span>{formatRupiah(grandTotal)}</span>
            </div>
            <div className="flex justify-between text-emerald-600 font-bold">
              <span>Sudah Dibayar</span> <span>{formatRupiah(totalPaid)}</span>
            </div>
            <div className="flex justify-between text-red-600 font-bold text-xs sm:text-sm">
              <span>Sisa Tagihan</span> <span>{formatRupiah(remaining)}</span>
            </div>
          </div>

          {/* Jadwal Termin di Struk */}
          {invoiceTerms.length > 0 && (
            <div className="border-t border-dashed border-gray-300 pt-3 mb-4">
              <div className="text-[11px] font-bold uppercase mb-2">Jadwal Termin</div>
              <div className="space-y-1.5">
                {invoiceTerms.map((t) => (
                  <div key={t.id} className="flex justify-between gap-2 text-[10px] sm:text-[11px]">
                    <div className="min-w-0">
                      <div className="font-bold truncate">
                        {t.name} ({t.status === 'paid' ? 'LUNAS' : t.status === 'partial' ? 'SEBAGIAN' : 'BELUM'})
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {formatDateOnly(t.start_date)} s/d {formatDateOnly(t.due_date)}
                      </div>
                    </div>
                    <div className="text-right font-bold shrink-0">{formatRupiah(t.amount)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="text-center text-[10px] text-gray-500 border-t border-dashed border-gray-300 pt-3">
            <p>Terima kasih atas kepercayaan Anda.</p>
            <p>Barang/Jasa yang sudah dibeli tidak dapat dikembalikan.</p>
          </div>
        </div>
      </div>

      {/* Modal Preview Bukti Pembayaran */}
      {previewFile && (
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[110] p-3 sm:p-6"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="bg-brand-secondary rounded-2xl shadow-2xl border border-brand-border w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-brand-border flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-brand-text truncate">
                  {previewFile.name}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`${previewFile.url}?download=1`}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-accent text-brand-primary hover:bg-brand-accent2 flex items-center gap-1.5 transition"
                >
                  <Download size={14} /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-lg text-brand-text-muted hover:text-brand-text hover:bg-brand-primary transition"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-black/20">
              {isPdfFile(previewFile.type, previewFile.name) ? (
                <iframe
                  src={previewFile.url}
                  title={previewFile.name}
                  className="w-full h-[70vh] rounded-lg bg-white"
                />
              ) : (
                <img
                  src={previewFile.url}
                  alt={previewFile.name}
                  className="max-w-full max-h-[72vh] object-contain rounded-lg shadow-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Email */}
      {emailOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center z-[100] p-3 sm:p-4">
          <div className="bg-brand-secondary rounded-2xl shadow-2xl border border-brand-border w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between shrink-0">
              <h2 className="text-base sm:text-lg font-bold text-brand-text">
                Kirim Invoice ke Email
              </h2>
              <button
                type="button"
                onClick={() => setEmailOpen(false)}
                className="text-brand-text-muted hover:text-brand-accent text-2xl leading-none p-1"
              >
                ×
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-3 sm:space-y-4 overflow-y-auto flex-1">
              <p className="text-xs sm:text-sm text-brand-text-muted">
                Pilih tujuan pengiriman email:
              </p>

              <label className="flex items-center gap-3 p-3 border border-brand-border rounded-xl cursor-pointer hover:bg-brand-primary/30 transition select-none">
                <input
                  type="checkbox"
                  checked={sendToCustomer}
                  onChange={(e) => setSendToCustomer(e.target.checked)}
                  className="w-4 h-4 rounded border-brand-border text-brand-accent focus:ring-0 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-brand-text truncate">
                    Customer Utama
                  </div>
                  <div className="text-xs text-brand-text-muted truncate">
                    {invoice.customers?.email || 'Email tidak tersedia'}
                  </div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 border border-brand-border rounded-xl cursor-pointer hover:bg-brand-primary/30 transition select-none">
                <input
                  type="checkbox"
                  checked={sendToPic}
                  onChange={(e) => setSendToPic(e.target.checked)}
                  className="w-4 h-4 rounded border-brand-border text-brand-accent focus:ring-0 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-brand-text truncate">
                    PIC Customer
                  </div>
                  <div className="text-xs text-brand-text-muted truncate">
                    {invoice.orders?.pic_email_snapshot || 'Email tidak tersedia'}
                  </div>
                </div>
              </label>
            </div>

            <div className="px-5 py-4 border-t border-brand-border flex flex-col-reverse sm:flex-row justify-end gap-2 shrink-0 bg-brand-secondary">
              <button
                type="button"
                onClick={() => setEmailOpen(false)}
                className="w-full sm:w-auto text-center bg-brand-muted text-brand-text px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSendEmail}
                disabled={sendingEmail || (!sendToCustomer && !sendToPic)}
                className="w-full sm:w-auto justify-center bg-brand-accent text-brand-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition shadow-sm"
              >
                {sendingEmail ? <RefreshCw size={14} className="animate-spin" /> : <Mail size={14} />}
                {sendingEmail ? 'Mengirim...' : 'Kirim Email'}
              </button>
            </div>
          </div>
        </div>
      )}
    </RoleLayout>
  );
}
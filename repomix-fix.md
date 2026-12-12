This file is a merged representation of a subset of the codebase, containing specifically included files, combined into a single document by Repomix.

<file_summary>
This section contains a summary of this file.

<purpose>
This file contains a packed representation of a subset of the repository's contents that is considered the most important context.
It is designed to be easily consumable by AI systems for analysis, code review,
or other automated processes.
</purpose>

<file_format>
The content is organized as follows:
1. This summary section
2. Repository information
3. Directory structure
4. Repository files (if enabled)
5. Multiple file entries, each consisting of:
  - File path as an attribute
  - Full contents of the file
</file_format>

<usage_guidelines>
- This file should be treated as read-only. Any changes should be made to the
  original repository files, not this packed version.
- When processing this file, use the file path to distinguish
  between different files in the repository.
- Be aware that this file may contain sensitive information. Handle it with
  the same level of security as you would the original repository.
</usage_guidelines>

<notes>
- Some files may have been excluded based on .gitignore rules and Repomix's configuration
- Binary files are not included in this packed representation. Please refer to the Repository Structure section for a complete list of file paths, including binary files
- Only files matching these patterns are included: backend-express/prisma/schema.prisma, backend-express/src/server.js, backend-express/src/routes/invoices.js, backend-express/src/routes/payments.js, backend-express/src/routes/orders.js, frontend-laravel/routes/web.php, frontend-laravel/routes/api.php, frontend-laravel/resources/js/Pages/SuperAdmin/Invoices/**, frontend-laravel/resources/js/Pages/SuperAdmin/Orders/**
- Files matching patterns in .gitignore are excluded
- Files matching default ignore patterns are excluded
- Files are sorted by Git change count (files with more changes are at the bottom)
</notes>

</file_summary>

<directory_structure>
backend-express/
  prisma/
    schema.prisma
  src/
    routes/
      invoices.js
      orders.js
      payments.js
    server.js
frontend-laravel/
  resources/
    js/
      Pages/
        SuperAdmin/
          Invoices/
            Index.jsx
            Show.jsx
          Orders/
            Create.jsx
            Index.jsx
            Show.jsx
  routes/
    api.php
    web.php
</directory_structure>

<files>
This section contains the contents of the repository's files.

<file path="backend-express/src/routes/payments.js">
export { invoicesRouter, paymentsRouter } from './invoices.js';
</file>

<file path="frontend-laravel/resources/js/Pages/SuperAdmin/Invoices/Show.jsx">
import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import { Head, Link } from '@inertiajs/react';
import {
  ArrowLeft, RefreshCw, CheckCircle2, AlertCircle,
  UploadCloud, Save, Mail, Receipt, CreditCard, QrCode, Landmark
} from 'lucide-react';

// ============ HELPERS ============
const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

function getBasePath() {
  return window.location.pathname.replace(/\/invoices.*$/, '');
}

function PaymentStatusBadge({ status }) {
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
    <span
      className={`inline-block text-[11px] sm:text-xs px-2.5 py-0.5 sm:py-1 rounded-full font-medium border shrink-0 ${
        colors[status] || colors.unpaid
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

// ============ MAIN COMPONENT ============
export default function InvoiceShow({ invoiceId }) {
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  // Form Pembayaran
  const [paymentType, setPaymentType] = useState('full'); // 'full' | 'dp'
  const [payMethod, setPayMethod] = useState('manual');   // 'manual' | 'qris'
  const [payAmount, setPayAmount] = useState('');
  const [payFile, setPayFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Modal Email
  const [emailOpen, setEmailOpen] = useState(false);
  const [sendToCustomer, setSendToCustomer] = useState(true);
  const [sendToPic, setSendToPic] = useState(true);
  const [sendingEmail, setSendingEmail] = useState(false);

  const basePath = getBasePath();

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3000);
  };

  // ============ LOAD DATA ============
  const load = () => {
    setLoading(true);
    setError('');
    fetch(`/api/v1/invoices/${invoiceId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setInvoice(d.data);
          // Default nominal = sisa tagihan
          setPayAmount(
            Number(d.data.orders?.grand_total || 0) - Number(d.data.total_paid)
          );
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

  // ============ HANDLERS ============
  const handleTypeChange = (type) => {
    setPaymentType(type);
    if (type === 'full') {
      const rem =
        Number(invoice.orders?.grand_total || 0) - Number(invoice.total_paid);
      setPayAmount(rem);
    } else {
      setPayAmount('');
    }
  };

  // Submit Manual (Upload Bukti Transfer)
  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!payAmount || Number(payAmount) <= 0) {
      return showToast('error', 'Nominal tidak valid');
    }
    setSubmitting(true);

    const formData = new FormData();
    formData.append('amount', payAmount);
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
        load();
        showToast('success', 'Pembayaran manual berhasil dicatat');
      }
    } catch {
      showToast('error', 'Gagal menghubungi server');
    } finally {
      setSubmitting(false);
    }
  };

  // Submit QRIS (Simulasi Lunas)
  const handleQrisSubmit = async () => {
    if (!payAmount || Number(payAmount) <= 0) {
      return showToast('error', 'Nominal tidak valid');
    }
    setSubmitting(true);

    const formData = new FormData();
    formData.append('amount', payAmount);

    try {
      const res = await fetch(`/api/v1/invoices/${invoiceId}/pay`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showToast('error', data.message || 'Gagal memproses QRIS');
      } else {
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
          <RefreshCw
            size={24}
            className="animate-spin mx-auto mb-3 text-brand-accent"
          />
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
  const remaining = grandTotal - totalPaid;
  const services = invoice.orders?.order_services || [];
  const customerName =
    invoice.orders?.customer_name_snapshot || invoice.customers?.name || '—';
  const picName = invoice.orders?.pic_name_snapshot || '—';

  // ============ RENDER ============
  return (
    <RoleLayout>
      <Head title={`Invoice — ${invoice.invoice_number}`} />

      {/* Toast Notification (Responsif: Bawah di Mobile, Atas di Desktop) */}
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
              <PaymentStatusBadge status={invoice.status} />
            </h1>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => setEmailOpen(true)}
              className="w-full sm:w-auto justify-center bg-brand-accent text-brand-primary px-4 py-2.5 sm:py-2 rounded-xl hover:bg-brand-accent2 flex items-center gap-2 text-xs sm:text-sm font-semibold transition shadow-sm"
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

      {/* Form Pembayaran */}
      <div className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-6 mb-6 sm:mb-8 shadow-sm w-full">
        <h3 className="text-xs sm:text-sm font-bold text-brand-text uppercase tracking-widest mb-4 sm:mb-6 flex items-center gap-2 border-b border-brand-border pb-3">
          <CreditCard size={16} className="text-brand-accent shrink-0" />
          <span>Proses Pembayaran</span>
        </h3>

        {invoice.status === 'paid' ? (
          <div className="bg-emerald-500/10 border border-emerald-500/30 p-6 sm:p-8 rounded-xl flex flex-col items-center justify-center text-center">
            <CheckCircle2 size={44} className="text-emerald-500 dark:text-emerald-400 mb-2 sm:mb-3" />
            <p className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400">Lunas</p>
            <p className="text-xs sm:text-sm text-emerald-700/80 dark:text-emerald-300/80 mt-1">
              Tagihan ini sudah dibayar sepenuhnya.
            </p>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-6 w-full">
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
                  <Landmark size={15} className="shrink-0" /> Lunas (Full)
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
                  <CreditCard size={15} className="shrink-0" /> DP / Cicilan
                </button>
              </div>
            </div>

            {/* 2. Nominal */}
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                2. Nominal Bayar (Rp)
              </label>
              <input
                type="number"
                min="1"
                max={remaining}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                readOnly={paymentType === 'full'}
                placeholder={`Maksimal ${remaining}`}
                className={`w-full border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm font-semibold focus:outline-none transition shadow-sm ${
                  paymentType === 'full'
                    ? 'bg-brand-muted/50 border-brand-border text-brand-text-muted cursor-not-allowed'
                    : 'bg-brand-primary border-brand-border text-brand-text focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/30'
                }`}
              />
              {paymentType === 'full' && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-medium">
                  *Nominal otomatis terisi sesuai sisa tagihan.
                </p>
              )}
            </div>

            {/* 3. Metode */}
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-2">
                3. Pilih Metode Pembayaran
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

            {/* 4. Form Manual */}
            {payMethod === 'manual' && (
              <form
                onSubmit={handleManualSubmit}
                className="space-y-4 animate-in fade-in duration-300 pt-1"
              >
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
                    {submitting ? (
                      <RefreshCw size={16} className="animate-spin" />
                    ) : (
                      <Save size={16} />
                    )}
                    {submitting ? 'Memproses...' : 'Simpan Pembayaran'}
                  </button>
                </div>
              </form>
            )}

            {/* 4. QRIS */}
            {payMethod === 'qris' && (
              <div className="flex flex-col items-center justify-center p-4 sm:p-6 border border-brand-border rounded-xl bg-brand-primary/40 animate-in fade-in duration-300">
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
                  <strong className="text-brand-accent">
                    {formatRupiah(payAmount)}
                  </strong>
                  . Buka m-banking atau e-wallet, lalu scan QR code.
                </p>
                <button
                  type="button"
                  onClick={handleQrisSubmit}
                  disabled={submitting}
                  className="w-full bg-blue-600 text-white py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-blue-700 disabled:opacity-50 transition shadow-md"
                >
                  {submitting ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  {submitting ? 'Memverifikasi...' : 'Simulasi Pembayaran Lunas'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Preview Struk */}
      <div className="border-t border-brand-border pt-6 sm:pt-8">
        <h2 className="text-base sm:text-lg font-bold text-brand-text mb-3 sm:mb-4 flex items-center gap-2">
          <Receipt size={18} className="text-brand-accent shrink-0" />
          <span>Preview Struk Tagihan</span>
        </h2>

        <div className="bg-white text-black p-4 sm:p-8 rounded-xl shadow-xl border border-gray-300 max-w-md mx-auto font-mono relative overflow-hidden text-xs">
          <div className="absolute top-0 left-0 right-0 h-2 bg-[radial-gradient(circle,transparent,transparent_50%,#f3f4f6_50%,#f3f4f6_100%)] bg-[length:10px_10px]" />

          <div className="text-center mb-4 sm:mb-6 pt-2 sm:pt-4">
            <h2 className="text-lg sm:text-xl font-bold uppercase tracking-widest">
              TEKNA.ID
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5">Solusi Digital Terbaik</p>
            <p className="text-[11px] text-gray-500">
              Jl. Teknologi No. 123, Jakarta
            </p>
          </div>

          <div className="text-[11px] sm:text-xs space-y-1 border-t border-b border-dashed border-gray-300 py-2.5 sm:py-3 mb-4">
            <div className="flex justify-between">
              <span>No. Invoice:</span>{' '}
              <span className="font-bold">{invoice.invoice_number}</span>
            </div>
            <div className="flex justify-between">
              <span>Tanggal:</span> <span>{formatDate(invoice.created_at)}</span>
            </div>
            <div className="flex justify-between">
              <span>Customer:</span> <span className="truncate max-w-[160px]">{customerName}</span>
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
              <span>Subtotal</span>{' '}
              <span>{formatRupiah(invoice.orders?.subtotal)}</span>
            </div>
            {Number(invoice.orders?.discount) > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>Diskon</span>{' '}
                <span>-{formatRupiah(invoice.orders?.discount)}</span>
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

          <div className="text-center text-[10px] text-gray-500 border-t border-dashed border-gray-300 pt-3">
            <p>Terima kasih atas kepercayaan Anda.</p>
            <p>Barang/Jasa yang sudah dibeli tidak dapat dikembalikan.</p>
          </div>
        </div>
      </div>

      {/* Modal Email (Responsif Mobile) */}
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
                disabled={
                  sendingEmail || (!sendToCustomer && !sendToPic)
                }
                className="w-full sm:w-auto justify-center bg-brand-accent text-brand-primary px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 disabled:opacity-50 transition shadow-sm"
              >
                {sendingEmail ? (
                  <RefreshCw size={14} className="animate-spin" />
                ) : (
                  <Mail size={14} />
                )}
                {sendingEmail ? 'Mengirim...' : 'Kirim Email'}
              </button>
            </div>
          </div>
        </div>
      )}
    </RoleLayout>
  );
}
</file>

<file path="frontend-laravel/resources/js/Pages/SuperAdmin/Invoices/Index.jsx">
import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import { Head, Link } from '@inertiajs/react';
import {
  RefreshCw, Search, FileText, CheckCircle2,
  AlertCircle, ChevronDown, Check, X
} from 'lucide-react';

const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');

function getBasePath() {
  return window.location.pathname.replace(/\/invoices.*$/, '');
}

const STATUS_OPTIONS = [
  { value: 'unpaid',    label: 'Unpaid' },
  { value: 'partial',   label: 'Partial' },
  { value: 'paid',      label: 'Paid' },
  { value: 'cancelled', label: 'Cancelled' },
];

function PaymentStatusBadge({ status }) {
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
    <span className={`inline-block text-[11px] sm:text-xs px-2.5 py-0.5 sm:py-1 rounded-full font-medium border shrink-0 ${colors[status] || colors.unpaid}`}>
      {labels[status] || status}
    </span>
  );
}

export default function InvoicesIndex() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const basePath = getBasePath();

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3000);
  };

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
    const matchStatus = !statusFilter || inv.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <RoleLayout>
      <Head title="Invoices" />

      {/* Toast Notification (Responsif: bawah di Mobile, atas di Desktop) */}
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
            {/* Search Input */}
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

            {/* Dropdown Filter Status */}
            <div className="relative sm:w-44 shrink-0">
              <button
                type="button"
                onClick={() => setIsStatusOpen(!isStatusOpen)}
                className="w-full flex items-center justify-between bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all shadow-sm"
              >
                <span className="truncate">
                  {STATUS_OPTIONS.find((s) => s.value === statusFilter)?.label || 'Semua Status'}
                </span>
                <ChevronDown
                  size={16}
                  className={`text-brand-text-muted transition-transform duration-200 shrink-0 ${
                    isStatusOpen ? 'rotate-180 text-brand-accent' : ''
                  }`}
                />
              </button>

              {isStatusOpen && (
                <div className="absolute z-30 top-full left-0 right-0 mt-1.5 p-1 bg-brand-primary border border-brand-border rounded-xl shadow-xl max-h-56 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('');
                      setIsStatusOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs sm:text-sm flex items-center justify-between transition-colors ${
                      !statusFilter
                        ? 'bg-brand-accent/15 text-brand-accent font-medium'
                        : 'text-brand-text hover:bg-brand-border/40'
                    }`}
                  >
                    <span>Semua Status</span>
                    {!statusFilter && <Check size={14} className="text-brand-accent" />}
                  </button>
                  {STATUS_OPTIONS.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => {
                        setStatusFilter(s.value);
                        setIsStatusOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-xs sm:text-sm flex items-center justify-between transition-colors ${
                        statusFilter === s.value
                          ? 'bg-brand-accent/15 text-brand-accent font-medium'
                          : 'text-brand-text hover:bg-brand-border/40'
                      }`}
                    >
                      <span className="truncate">{s.label}</span>
                      {statusFilter === s.value && <Check size={14} className="text-brand-accent" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Refresh Button */}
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

        {/* Ringkasan Filter Aktif */}
        {(search || statusFilter) && (
          <div className="flex items-center justify-between text-xs text-brand-text-muted bg-brand-primary/60 border border-brand-border/60 px-3.5 py-2.5 rounded-xl backdrop-blur-sm">
            <span>
              Menampilkan <strong className="text-brand-text font-semibold">{filtered.length}</strong> dari{' '}
              {invoices.length} invoice
            </span>
            <button
              onClick={() => {
                setSearch('');
                setStatusFilter('');
                setIsStatusOpen(false);
              }}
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
            {/* 1. CARD VIEW (MOBILE - < md) */}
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
                    <PaymentStatusBadge status={inv.status} />
                  </div>

                  <div className="bg-brand-primary/40 rounded-xl p-3 border border-brand-border/40 space-y-2">
                    <div>
                      <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">Customer</span>
                      <span className="text-xs text-brand-text font-medium truncate block">{inv.customer_name || '—'}</span>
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

            {/* 2. TABLE VIEW (DESKTOP - >= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-brand-muted/40 border-b border-brand-border text-brand-text-muted">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Invoice</th>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest">Customer</th>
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
                      <td className="px-4 py-3 text-sm font-medium text-brand-text">{formatRupiah(inv.grand_total)}</td>
                      <td className="px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400 font-semibold">{formatRupiah(inv.total_paid)}</td>
                      <td className="px-4 py-3 text-sm text-red-600 dark:text-red-400 font-medium">{formatRupiah(inv.remaining)}</td>
                      <td className="px-4 py-3"><PaymentStatusBadge status={inv.status} /></td>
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
</file>

<file path="frontend-laravel/routes/api.php">
<?php

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Proxy ke Express.js
|--------------------------------------------------------------------------
| Semua request /api/v1/* diteruskan ke Express dengan header internal.
|
| Perbaikan:
| - Query string ikut diteruskan (mis. ?tab=categories)
| - Header Authorization (Bearer token) ikut diteruskan
| - Content-Type & Accept ikut diteruskan
| - Body JSON & form-data didukung
| - Response headers penting (Content-Type) ikut dikembalikan
*/

Route::any('{path}', function ($path) {
    $express = rtrim(config('services.express.url', env('EXPRESS_API_URL', env('BACKEND_URL', 'http://localhost:4000'))), '/');
    $token   = config('services.express.token', env('EXPRESS_INTERNAL_TOKEN', env('INTERNAL_TOKEN', 'tekna-internal-secret-2026')));

    // Bangun URL + query string asli
    $queryString = request()->getQueryString();
    $url = $express . '/api/' . $path . ($queryString ? '?' . $queryString : '');

    // Kumpulkan header yang perlu diteruskan
    $headers = [
        'X-Internal-Token' => $token,
        'Accept'           => 'application/json',
    ];

    // Teruskan Authorization dari client (kalau ada)
    if ($auth = request()->header('Authorization')) {
        $headers['Authorization'] = $auth;
    }

    // Kirim user context untuk filtering (CS hanya melihat data mereka)
    if (auth()->check()) {
        $headers['X-User-Id'] = auth()->id();
        $headers['X-User-Role'] = auth()->user()->role?->name ?? '';
    }

    // Tentukan payload
    $method  = request()->method();
    $payload = [];

    if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'])) {
        $contentType = request()->header('Content-Type', '');

        if (str_contains($contentType, 'multipart/form-data')) {
            // Kirim sebagai multipart (file upload)
            $payload = ['multipart' => collect(request()->all())->map(function ($value, $key) {
                if (request()->hasFile($key)) {
                    $file = request()->file($key);
                    return [
                        'name'     => $key,
                        'contents' => fopen($file->getRealPath(), 'r'),
                        'filename' => $file->getClientOriginalName(),
                    ];
                }
                return ['name' => $key, 'contents' => is_scalar($value) ? (string) $value : json_encode($value)];
            })->values()->all()];
        } else {
            // Default: JSON
            $headers['Content-Type'] = 'application/json';
            $payload = ['json' => request()->all()];
        }
    }

    try {
        $response = Http::withHeaders($headers)
            ->timeout(30)
            ->send($method, $url, $payload);

        // Kembalikan response + Content-Type asli
        return response(
            $response->body(),
            $response->status()
        )->header('Content-Type', $response->header('Content-Type') ?: 'application/json');

    } catch (\Illuminate\Http\Client\ConnectionException $e) {
        return response()->json([
            'success' => false,
            'message' => 'Express API tidak dapat dihubungi: ' . $e->getMessage(),
        ], 502);
    }
})->where('path', '.*');
</file>

<file path="backend-express/prisma/schema.prisma">
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

model roles {
  id          BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  name        String    @unique(map: "uk_roles_name") @db.VarChar(100)
  description String?   @db.VarChar(255)
  is_default  Boolean   @default(false)
  created_at  DateTime? @default(now()) @db.Timestamp(0)
  updated_at  DateTime? @default(now()) @db.Timestamp(0)
  deleted_at  DateTime? @db.Timestamp(0)
  users       users[]

  @@map("roles")
}

model users {
  id                   BigInt                 @id @default(autoincrement()) @db.UnsignedBigInt
  role_id              BigInt                 @db.UnsignedBigInt
  name                 String                 @db.VarChar(255)
  email                String                 @unique(map: "uk_users_email") @db.VarChar(255)
  password_hash        String                 @db.VarChar(255)
  phone                String?                @db.VarChar(30)
  status               users_status           @default(active)
  last_login_at        DateTime?              @db.Timestamp(0)
  created_at           DateTime?              @default(now()) @db.Timestamp(0)
  updated_at           DateTime?              @default(now()) @db.Timestamp(0)
  deleted_at           DateTime?              @db.Timestamp(0)
  audit_logs           audit_logs[]
  customers            customers[]
  notifications        notifications[]
  order_status_history order_status_history[]
  orders_cancelled_by  orders[]               @relation("orders_cancelled_by")
  orders_sales         orders[]               @relation("orders_sales")
  team_members         team_members[]
  user_jobs            user_jobs[]
  roles                roles                  @relation(fields: [role_id], references: [id], onUpdate: Restrict, map: "fk_users_role")

  @@index([role_id], map: "idx_users_role_id")
  @@index([status], map: "idx_users_status")
  @@map("users")
}

model password_resets {
  id         BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  email      String    @db.VarChar(255)
  token      String    @unique(map: "uk_password_resets_token") @db.VarChar(255)
  expires_at DateTime  @default(now()) @db.Timestamp(0)
  created_at DateTime? @default(now()) @db.Timestamp(0)

  @@index([email], map: "idx_password_resets_email")
  @@map("password_resets")
}

model jobs {
  id                BigInt              @id @default(autoincrement()) @db.UnsignedBigInt
  name              String              @unique(map: "uk_jobs_name") @db.VarChar(100)
  description       String?             @db.VarChar(255)
  status            jobs_status         @default(active)
  created_at        DateTime?           @default(now()) @db.Timestamp(0)
  updated_at        DateTime?           @default(now()) @db.Timestamp(0)
  deleted_at        DateTime?           @db.Timestamp(0)
  order_assignments order_assignments[]
  user_jobs         user_jobs[]

  @@index([status], map: "idx_jobs_status")
  @@map("jobs")
}

model user_jobs {
  id         BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  user_id    BigInt    @db.UnsignedBigInt
  job_id     BigInt    @db.UnsignedBigInt
  is_primary Boolean   @default(false)
  created_at DateTime? @default(now()) @db.Timestamp(0)
  jobs       jobs      @relation(fields: [job_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_uj_job")
  users      users     @relation(fields: [user_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_uj_user")

  @@unique([user_id, job_id], map: "uk_user_job")
  @@index([user_id], map: "idx_uj_user_id")
  @@index([job_id], map: "idx_uj_job_id")
  @@index([user_id, is_primary], map: "idx_uj_primary")
  @@map("user_jobs")
}

model service_categories {
  id          BigInt                    @id @default(autoincrement()) @db.UnsignedBigInt
  name        String                    @unique(map: "uk_service_categories_name") @db.VarChar(255)
  description String?                   @db.Text
  status      service_categories_status @default(active)
  created_at  DateTime?                 @default(now()) @db.Timestamp(0)
  updated_at  DateTime?                 @default(now()) @db.Timestamp(0)
  deleted_at  DateTime?                 @db.Timestamp(0)
  services    services[]

  @@map("service_categories")
}

model services {
  id                 BigInt             @id @default(autoincrement()) @db.UnsignedBigInt
  category_id        BigInt             @db.UnsignedBigInt
  name               String             @db.VarChar(255)
  description        String?            @db.Text
  default_price      Decimal            @default(0.00) @db.Decimal(15, 2)
  duration           Int                @default(0)
  status             services_status    @default(active)
  created_at         DateTime?          @default(now()) @db.Timestamp(0)
  updated_at         DateTime?          @default(now()) @db.Timestamp(0)
  deleted_at         DateTime?          @db.Timestamp(0)
  order_services     order_services[]
  service_categories service_categories @relation(fields: [category_id], references: [id], onUpdate: Restrict, map: "fk_services_category")

  @@index([category_id], map: "idx_services_category_id")
  @@index([status], map: "idx_services_status")
  @@map("services")
}

model customers {
  id            BigInt          @id @default(autoincrement()) @db.UnsignedBigInt
  sales_id      BigInt?         @db.UnsignedBigInt
  name          String          @db.VarChar(255)
  email         String          @unique(map: "uk_customers_email") @db.VarChar(255)
  phone         String?         @db.VarChar(30)
  address       String?         @db.Text
  notes         String?         @db.Text
  created_at    DateTime?       @default(now()) @db.Timestamp(0)
  updated_at    DateTime?       @default(now()) @db.Timestamp(0)
  deleted_at    DateTime?       @db.Timestamp(0)
  customer_pics customer_pics[]
  sales_user    users?          @relation(fields: [sales_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_customers_sales")
  invoices      invoices[]
  orders        orders[]

  @@index([sales_id], map: "idx_customers_sales_id")
  @@map("customers")
}

model customer_pics {
  id          BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  customer_id BigInt    @db.UnsignedBigInt
  name        String    @db.VarChar(255)
  position    String?   @db.VarChar(100)
  email       String?   @db.VarChar(255)
  phone       String?   @db.VarChar(30)
  is_primary  Boolean   @default(false)
  is_active   Boolean   @default(true)
  valid_from  DateTime? @db.Date
  valid_to    DateTime? @db.Date
  notes       String?   @db.Text
  created_at  DateTime? @default(now()) @db.Timestamp(0)
  updated_at  DateTime? @default(now()) @db.Timestamp(0)
  deleted_at  DateTime? @db.Timestamp(0)
  customers   customers @relation(fields: [customer_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_cp_customer")
  orders      orders[]

  @@index([customer_id], map: "idx_cp_customer_id")
  @@index([customer_id, is_active, is_primary], map: "idx_cp_active_primary")
  @@index([email], map: "idx_cp_email")
  @@map("customer_pics")
}

model teams {
  id           BigInt         @id @default(autoincrement()) @db.UnsignedBigInt
  name         String         @unique(map: "uk_teams_name") @db.VarChar(100)
  description  String?        @db.Text
  status       teams_status   @default(active)
  created_at   DateTime?      @default(now()) @db.Timestamp(0)
  updated_at   DateTime?      @default(now()) @db.Timestamp(0)
  deleted_at   DateTime?      @db.Timestamp(0)
  orders       orders[]
  team_members team_members[]

  @@index([status], map: "idx_teams_status")
  @@map("teams")
}

model team_members {
  id                BigInt              @id @default(autoincrement()) @db.UnsignedBigInt
  team_id           BigInt              @db.UnsignedBigInt
  user_id           BigInt              @db.UnsignedBigInt
  joined_at         DateTime?           @default(now()) @db.Timestamp(0)
  status            team_members_status @default(active)
  order_assignments order_assignments[]
  teams             teams               @relation(fields: [team_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_tm_team")
  users             users               @relation(fields: [user_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_tm_user")

  @@unique([team_id, user_id], map: "uk_team_user")
  @@index([team_id], map: "idx_tm_team_id")
  @@index([user_id], map: "idx_tm_user_id")
  @@index([status], map: "idx_tm_status")
  @@map("team_members")
}

model orders {
  id                        BigInt                 @id @default(autoincrement()) @db.UnsignedBigInt
  order_number              String                 @unique(map: "uk_orders_order_number") @db.VarChar(100)
  name                      String                 @db.VarChar(255)
  parent_order_id           BigInt?                @db.UnsignedBigInt
  customer_id               BigInt                 @db.UnsignedBigInt
  pic_id                    BigInt?                @db.UnsignedBigInt
  sales_id                  BigInt?                @db.UnsignedBigInt
  team_id                   BigInt?                @db.UnsignedBigInt
  customer_name_snapshot    String?                @db.VarChar(255)
  customer_address_snapshot String?                @db.Text
  pic_name_snapshot         String?                @db.VarChar(255)
  pic_email_snapshot        String?                @db.VarChar(255)
  status                    orders_status          @default(pending)
  payment_status            orders_payment_status  @default(unpaid)
  subtotal                  Decimal                @default(0.00) @db.Decimal(15, 2)
  discount_type             orders_discount_type   @default(fixed)
  discount                  Decimal                @default(0.00) @db.Decimal(15, 2)
  tax_rate                  Decimal                @default(0.00) @db.Decimal(5, 2)
  tax                       Decimal                @default(0.00) @db.Decimal(15, 2)
  grand_total               Decimal                @default(0.00) @db.Decimal(15, 2)
  start_date_project        DateTime?              @db.DateTime(0)
  end_date_project          DateTime?              @db.DateTime(0)
  notes                     String?                @db.Text
  cancelled_reason          String?                @db.Text
  cancelled_at              DateTime?              @db.Timestamp(0)
  cancelled_by              BigInt?                @db.UnsignedBigInt
  created_at                DateTime?              @default(now()) @db.Timestamp(0)
  updated_at                DateTime?              @default(now()) @db.Timestamp(0)
  deleted_at                DateTime?              @db.Timestamp(0)
  email_logs                email_logs[]
  invoices                  invoices[]
  maintenances              maintenances[]
  order_assignments         order_assignments[]
  order_services            order_services[]
  order_status_history      order_status_history[]
  cancelled_by_user         users?                 @relation("orders_cancelled_by", fields: [cancelled_by], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_orders_cancelled_by")
  customers                 customers              @relation(fields: [customer_id], references: [id], onUpdate: Restrict, map: "fk_orders_customer")
  parent_order              orders?                @relation("OrderParent", fields: [parent_order_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_orders_parent")
  child_orders              orders[]               @relation("OrderParent")
  customer_pics             customer_pics?         @relation(fields: [pic_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_orders_pic")
  sales_user                users?                 @relation("orders_sales", fields: [sales_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_orders_sales")
  teams                     teams?                 @relation(fields: [team_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_orders_team")

  @@index([customer_id], map: "idx_orders_customer_id")
  @@index([pic_id], map: "idx_orders_pic_id")
  @@index([sales_id], map: "idx_orders_sales_id")
  @@index([team_id], map: "idx_orders_team_id")
  @@index([parent_order_id], map: "idx_orders_parent_id")
  @@index([status, payment_status], map: "idx_orders_status_payment")
  @@index([start_date_project, end_date_project], map: "idx_orders_dates")
  @@index([cancelled_by], map: "idx_orders_cancelled_by")
  @@map("orders")
}

model order_services {
  id                     BigInt                @id @default(autoincrement()) @db.UnsignedBigInt
  order_id               BigInt                @db.UnsignedBigInt
  service_id             BigInt?               @db.UnsignedBigInt
  service_name_snapshot  String                @db.VarChar(255)
  category_name_snapshot String?               @db.VarChar(255)
  is_custom              Boolean               @default(false)
  price_deal             Decimal               @default(0.00) @db.Decimal(15, 2)
  quantity               Int                   @default(1)
  subtotal               Decimal               @default(0.00) @db.Decimal(15, 2)
  status                 order_services_status @default(active)
  cancelled_reason       String?               @db.Text
  cancelled_at           DateTime?             @db.Timestamp(0)
  notes                  String?               @db.Text
  created_at             DateTime?             @default(now()) @db.Timestamp(0)
  updated_at             DateTime?             @default(now()) @db.Timestamp(0)
  deleted_at             DateTime?             @db.Timestamp(0)
  orders                 orders                @relation(fields: [order_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_os_order")
  services               services?             @relation(fields: [service_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_os_service")

  @@index([order_id], map: "idx_os_order_id")
  @@index([service_id], map: "idx_os_service_id")
  @@index([status], map: "idx_os_status")
  @@index([is_custom], map: "idx_os_is_custom")
  @@map("order_services")
}

model order_assignments {
  id             BigInt           @id @default(autoincrement()) @db.UnsignedBigInt
  order_id       BigInt           @db.UnsignedBigInt
  team_member_id BigInt           @db.UnsignedBigInt
  job_id         BigInt           @db.UnsignedBigInt
  is_lead        Boolean          @default(false)
  assigned_at    DateTime?        @default(now()) @db.Timestamp(0)
  end_date       DateTime?        @db.Date
  phase_order    Int              @default(1)
  start_date     DateTime?        @db.Date
  jobs           jobs             @relation(fields: [job_id], references: [id], onUpdate: Restrict, map: "fk_oa_job")
  orders         orders           @relation(fields: [order_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_oa_order")
  team_members   team_members     @relation(fields: [team_member_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_oa_team_member")
  progress_order progress_order[]

  @@unique([order_id, team_member_id], map: "uk_order_team_member")
  @@index([order_id], map: "idx_oa_order_id")
  @@index([team_member_id], map: "idx_oa_team_member_id")
  @@index([job_id], map: "idx_oa_job_id")
  @@index([phase_order], map: "idx_oa_phase_order")
  @@index([team_member_id, is_lead], map: "idx_oa_lead")
  @@map("order_assignments")
}

model order_status_history {
  id          BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  order_id    BigInt    @db.UnsignedBigInt
  from_status String?   @db.VarChar(50)
  to_status   String    @db.VarChar(50)
  changed_by  BigInt?   @db.UnsignedBigInt
  notes       String?   @db.Text
  created_at  DateTime? @default(now()) @db.Timestamp(0)
  orders      orders    @relation(fields: [order_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_osh_order")
  users       users?    @relation(fields: [changed_by], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_osh_user")

  @@index([order_id], map: "idx_osh_order_id")
  @@index([created_at], map: "idx_osh_created")
  @@index([changed_by], map: "idx_osh_changed_by")
  @@index([order_id, created_at], map: "idx_osh_order_created")
  @@map("order_status_history")
}

model invoices {
  id                  BigInt                @id @default(autoincrement()) @db.UnsignedBigInt
  invoice_number      String                @unique(map: "uk_invoices_invoice_number") @db.VarChar(100)
  order_id            BigInt                @db.UnsignedBigInt
  customer_id         BigInt                @db.UnsignedBigInt
  total_paid          Decimal               @default(0.00) @db.Decimal(15, 2)
  status              invoices_status       @default(unpaid)
  due_date            DateTime?             @db.Date
  issued_at           DateTime?             @db.Timestamp(0)
  paid_at             DateTime?             @db.Timestamp(0)
  created_at          DateTime?             @default(now()) @db.Timestamp(0)
  updated_at          DateTime?             @default(now()) @db.Timestamp(0)
  deleted_at          DateTime?             @db.Timestamp(0)
  email_logs          email_logs[]
  invoice_attachments invoice_attachments[]
  customers           customers             @relation(fields: [customer_id], references: [id], onUpdate: Restrict, map: "fk_invoices_customer")
  orders              orders                @relation(fields: [order_id], references: [id], onUpdate: Restrict, map: "fk_invoices_order")

  @@index([order_id], map: "idx_invoices_order_id")
  @@index([customer_id], map: "idx_invoices_customer_id")
  @@index([status, due_date], map: "idx_invoices_status_due")
  @@map("invoices")
}

model progress_order {
  id                   BigInt                 @id @default(autoincrement()) @db.UnsignedBigInt
  assignment_id        BigInt                 @db.UnsignedBigInt
  title                String                 @db.VarChar(255)
  description          String?                @db.Text
  status               progress_order_status  @default(pending)
  progress_percentage  Int                    @default(0)
  notes                String?                @db.Text
  started_at           DateTime?              @db.Timestamp(0)
  completed_at         DateTime?              @db.Timestamp(0)
  created_at           DateTime?              @default(now()) @db.Timestamp(0)
  updated_at           DateTime?              @default(now()) @db.Timestamp(0)
  deleted_at           DateTime?              @db.Timestamp(0)
  progress_attachments progress_attachments[]
  order_assignments    order_assignments      @relation(fields: [assignment_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_progress_assignment")

  @@index([assignment_id], map: "idx_progress_assignment_id")
  @@index([status], map: "idx_progress_status")
  @@map("progress_order")
}

model progress_attachments {
  id             BigInt         @id @default(autoincrement()) @db.UnsignedBigInt
  progress_id    BigInt         @db.UnsignedBigInt
  file_path      String         @db.VarChar(500)
  file_name      String         @db.VarChar(255)
  file_type      String?        @db.VarChar(50)
  file_size      BigInt?        @db.UnsignedBigInt
  uploaded_at    DateTime?      @default(now()) @db.Timestamp(0)
  progress_order progress_order @relation(fields: [progress_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_pa_progress")

  @@index([progress_id], map: "idx_pa_progress_id")
  @@index([uploaded_at], map: "idx_pa_uploaded")
  @@map("progress_attachments")
}

model maintenances {
  id             BigInt              @id @default(autoincrement()) @db.UnsignedBigInt
  order_id       BigInt              @db.UnsignedBigInt
  title          String              @db.VarChar(255)
  description    String?             @db.Text
  status         maintenances_status @default(scheduled)
  start_datetime DateTime?           @db.DateTime(0)
  end_datetime   DateTime?           @db.DateTime(0)
  notes          String?             @db.Text
  created_at     DateTime?           @default(now()) @db.Timestamp(0)
  updated_at     DateTime?           @default(now()) @db.Timestamp(0)
  deleted_at     DateTime?           @db.Timestamp(0)
  orders         orders              @relation(fields: [order_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_maintenances_order")

  @@index([order_id], map: "idx_maintenances_order_id")
  @@index([status], map: "idx_maintenances_status")
  @@map("maintenances")
}

model notifications {
  id         BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  user_id    BigInt    @db.UnsignedBigInt
  type       String?   @db.VarChar(100)
  title      String    @db.VarChar(255)
  message    String?   @db.Text
  data       String?   @db.LongText
  is_read    Boolean   @default(false)
  read_at    DateTime? @db.Timestamp(0)
  created_at DateTime? @default(now()) @db.Timestamp(0)
  users      users     @relation(fields: [user_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_notifications_user")

  @@index([user_id], map: "idx_notifications_user_id")
  @@index([is_read], map: "idx_notifications_is_read")
  @@index([user_id, is_read], map: "idx_notifications_user_read")
  @@map("notifications")
}

model email_logs {
  id                  BigInt            @id @default(autoincrement()) @db.UnsignedBigInt
  recipient           String            @db.VarChar(255)
  subject             String?           @db.VarChar(255)
  body                String?           @db.LongText
  status              email_logs_status @default(pending)
  retry_count         Int               @default(0)
  related_order_id    BigInt?           @db.UnsignedBigInt
  related_invoice_id  BigInt?           @db.UnsignedBigInt
  error_message       String?           @db.Text
  provider_message_id String?           @db.VarChar(255)
  sent_at             DateTime?         @db.Timestamp(0)
  created_at          DateTime?         @default(now()) @db.Timestamp(0)
  updated_at          DateTime?         @default(now()) @db.Timestamp(0)
  invoices            invoices?         @relation(fields: [related_invoice_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_email_logs_invoice")
  orders              orders?           @relation(fields: [related_order_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_email_logs_order")

  @@index([related_order_id], map: "idx_email_logs_related_order_id")
  @@index([related_invoice_id], map: "idx_email_logs_related_invoice_id")
  @@index([status], map: "idx_email_logs_status")
  @@map("email_logs")
}

model audit_logs {
  id          BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  user_id     BigInt?   @db.UnsignedBigInt
  action      String    @db.VarChar(100)
  entity_type String?   @db.VarChar(100)
  entity_id   BigInt?   @db.UnsignedBigInt
  before_data String?   @db.LongText
  after_data  String?   @db.LongText
  ip_address  String?   @db.VarChar(45)
  user_agent  String?   @db.VarChar(255)
  created_at  DateTime? @default(now()) @db.Timestamp(0)
  users       users?    @relation(fields: [user_id], references: [id], onDelete: Restrict, onUpdate: Restrict, map: "fk_audit_logs_user")

  @@index([user_id], map: "idx_audit_logs_user_id")
  @@index([entity_type, entity_id], map: "idx_audit_logs_entity")
  @@index([created_at], map: "idx_audit_logs_created")
  @@map("audit_logs")
}

model invoice_attachments {
  id          BigInt    @id @default(autoincrement()) @db.UnsignedBigInt
  invoice_id  BigInt    @db.UnsignedBigInt
  file_path   String    @db.VarChar(500)
  file_name   String    @db.VarChar(255)
  file_type   String?   @db.VarChar(50)
  file_size   BigInt?   @db.UnsignedBigInt
  uploaded_at DateTime? @default(now()) @db.Timestamp(0)
  invoices    invoices  @relation(fields: [invoice_id], references: [id], onDelete: Cascade, onUpdate: Restrict, map: "fk_ia_invoice")

  @@index([invoice_id], map: "idx_ia_invoice_id")
  @@index([uploaded_at], map: "idx_ia_uploaded")
}

model migrations {
  id        Int    @id @default(autoincrement()) @db.UnsignedInt
  migration String @db.VarChar(255)
  batch     Int
}

enum users_status {
  active
  inactive
  suspended
  pending
}

enum service_categories_status {
  active
  inactive
}

enum services_status {
  active
  inactive
}

enum teams_status {
  active
  inactive
}

enum team_members_status {
  active
  inactive
}

enum jobs_status {
  active
  inactive
}

enum orders_status {
  draft
  pending
  in_progress
  completed
  cancelled
}

enum orders_payment_status {
  unpaid
  partial
  paid
  refunded
  failed
}

enum orders_discount_type {
  percent
  fixed
}

enum order_services_status {
  active
  cancelled
  refunded
}

enum invoices_status {
  unpaid
  partial
  paid
  overdue
  cancelled
}

enum progress_order_status {
  pending
  in_progress
  completed
  cancelled
}

enum maintenances_status {
  scheduled
  in_progress
  completed
  cancelled
}

enum email_logs_status {
  pending
  sent
  failed
  retrying
}
</file>

<file path="backend-express/src/routes/invoices.js">
import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import nodemailer from 'nodemailer';
import { createAuditLog } from '../lib/auditHelper.js';

export const invoicesRouter = Router();
export const paymentsRouter = invoicesRouter;

// Helper biar BigInt & Decimal aman di JSON
const safeSerialize = (obj) => {
  return JSON.parse(JSON.stringify(obj, (key, value) => {
    if (typeof value === 'bigint') return value.toString();
    if (value && typeof value === 'object' && value.constructor?.name === 'Decimal') {
      return Number(value);
    }
    return value;
  }));
};

const formatRp = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');

// Setup Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'public/uploads/invoices';
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `INV-PROOF-${Date.now()}${path.extname(file.originalname)}`);
  }
});
const upload = multer({ storage });

function computeInvoiceStatus(totalPaid, grandTotal, currentStatus) {
  if (currentStatus === 'cancelled') return 'cancelled';
  const paid = Number(totalPaid);
  const total = Number(grandTotal);
  if (paid >= total) return 'paid';
  if (paid > 0) return 'partial';
  return 'unpaid';
}

// ============ GET LIST ============
invoicesRouter.get('/', async (req, res, next) => {
  try {
    const userRole = req.header('X-User-Role');
    const userId = req.header('X-User-Id');
    const where = { deleted_at: null };

    // CS hanya melihat invoice dari customer atau order yang ditangani sendiri
    const isCS = userRole && ['CS', 'CUSTOMER SERVICE', 'CUSTOMER_SERVICE'].includes(userRole.toUpperCase());
    
    if (isCS && userId) {
      const salesId = BigInt(userId);
      where.OR = [
        { customers: { sales_id: salesId } },
        { orders: { sales_id: salesId } }
      ];
    }

    const invoices = await prisma.invoices.findMany({
      where,
      select: {
        id: true, invoice_number: true, total_paid: true, status: true,
        due_date: true, issued_at: true, paid_at: true, created_at: true,
        orders: { select: { id: true, name: true, order_number: true, grand_total: true, payment_status: true, sales_id: true } },
        customers: { select: { id: true, name: true, email: true, sales_id: true } },
      },
      orderBy: { created_at: 'desc' },
    });

    const data = invoices.map((inv) => ({
      id: inv.id.toString(),
      invoice_number: inv.invoice_number,
      total_paid: Number(inv.total_paid),
      status: inv.status,
      due_date: inv.due_date,
      order_id: inv.orders?.id?.toString(),
      order_number: inv.orders?.order_number,
      project_name: inv.orders?.name,
      grand_total: Number(inv.orders?.grand_total || 0),
      remaining: Number(inv.orders?.grand_total || 0) - Number(inv.total_paid),
      customer_name: inv.customers?.name,
    }));

    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// ============ GET DETAIL ============
invoicesRouter.get('/:id', async (req, res, next) => {
  try {
    const userRole = req.header('X-User-Role');
    const userId = req.header('X-User-Id');
    const where = { id: BigInt(req.params.id), deleted_at: null };

    const isCS = userRole && ['CS', 'CUSTOMER SERVICE', 'CUSTOMER_SERVICE'].includes(userRole.toUpperCase());
    
    if (isCS && userId) {
      const salesId = BigInt(userId);
      where.OR = [
        { customers: { sales_id: salesId } },
        { orders: { sales_id: salesId } }
      ];
    }

    const invoice = await prisma.invoices.findFirst({
      where,
      include: {
        orders: { include: { order_services: true } },
        customers: true, 
        invoice_attachments: true,
      },
    });

    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice tidak ditemukan' });

    const data = safeSerialize({
      ...invoice,
      total_paid: Number(invoice.total_paid),
      grand_total: Number(invoice.orders?.grand_total || 0),
      remaining: Number(invoice.orders?.grand_total || 0) - Number(invoice.total_paid),
    });

    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// ============ UPDATE PAYMENT ============
invoicesRouter.post('/:id/pay', upload.single('proof_file'), async (req, res, next) => {
  try {
    const id = BigInt(req.params.id);
    const amountPaid = Number(req.body.amount);
    
    if (!amountPaid || amountPaid <= 0) {
      return res.status(422).json({ success: false, message: 'Nominal pembayaran tidak valid' });
    }

    const invoice = await prisma.invoices.findFirst({
      where: { id, deleted_at: null },
      include: { orders: true }
    });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice tidak ditemukan' });

    const currentPaid = Number(invoice.total_paid);
    const newTotalPaid = currentPaid + amountPaid;
    const grandTotal = Number(invoice.orders.grand_total);

    if (newTotalPaid > grandTotal) {
      return res.status(400).json({ success: false, message: `Total bayar melebihi tagihan. Sisa: Rp ${grandTotal - currentPaid}` });
    }

    const newInvoiceStatus = computeInvoiceStatus(newTotalPaid, grandTotal, invoice.status);
    let newOrderPaymentStatus = 'unpaid';
    if (newInvoiceStatus === 'paid') newOrderPaymentStatus = 'paid';
    if (newInvoiceStatus === 'partial') newOrderPaymentStatus = 'partial';

    await prisma.$transaction(async (tx) => {
      if (req.file) {
        await tx.invoice_attachments.create({
          data: {
            invoice_id: id,
            file_path: `/uploads/invoices/${req.file.filename}`,
            file_name: req.file.originalname,
            file_type: req.file.mimetype,
            file_size: req.file.size,
          }
        });
      }
      await tx.invoices.update({
        where: { id },
        data: {
          total_paid: newTotalPaid,
          status: newInvoiceStatus,
          paid_at: newInvoiceStatus === 'paid' ? new Date() : null,
        },
      });
      await tx.orders.update({
        where: { id: invoice.order_id },
        data: { payment_status: newOrderPaymentStatus },
      });
    });

    const detailText = `Mencatat pembayaran invoice ${invoice.invoice_number}.
Nominal: Rp ${amountPaid.toLocaleString('id-ID')}
Total Dibayar: Rp ${newTotalPaid.toLocaleString('id-ID')}
Status Invoice: ${newInvoiceStatus}`;

    await createAuditLog({
      action: 'UPDATE',
      entityType: 'Invoice',
      entityId: id,
      module: 'Invoices',
      details: detailText,
      data: { invoice_number: invoice.invoice_number, amount: amountPaid, status: newInvoiceStatus },
      req,
    });

    res.json({ success: true, message: 'Pembayaran berhasil & Status Order telah disinkronisasi' });
  } catch (err) { next(err); }
});

// ============ SEND EMAIL ============
invoicesRouter.post('/:id/send-email', async (req, res) => {
  try {
    const id = BigInt(req.params.id);
    const { send_to_customer, send_to_pic } = req.body;

    const invoice = await prisma.invoices.findFirst({
      where: { id, deleted_at: null },
      include: { 
        orders: { include: { order_services: true } }, 
        customers: true 
      }
    });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice tidak ditemukan' });

    const recipients = [];
    if (send_to_customer && invoice.customers?.email) recipients.push(invoice.customers.email.trim());
    if (send_to_pic && invoice.orders?.pic_email_snapshot) recipients.push(invoice.orders.pic_email_snapshot.trim());
    const uniqueRecipients = [...new Set(recipients)];

    if (uniqueRecipients.length === 0) {
      return res.status(422).json({ success: false, message: 'Tidak ada email tujuan yang valid' });
    }

    const mailUser = process.env.MAIL_USER;
    const mailPass = (process.env.MAIL_PASS || process.env.MAIL_PASSWORD || '').replace(/\s/g, '');
    const mailFrom = process.env.MAIL_FROM || `"ERP Jasa" <${mailUser}>`;
    const mailHost = process.env.MAIL_HOST || 'smtp.gmail.com';
    const mailPort = Number(process.env.MAIL_PORT) || 587;

    const transporter = nodemailer.createTransport({
      host: mailHost,
      port: mailPort,
      secure: mailPort === 465,
      auth: { user: mailUser, pass: mailPass },
    });

    await transporter.verify();

    const customerName = invoice.orders?.customer_name_snapshot || invoice.customers?.name || '—';
    const picName = invoice.orders?.pic_name_snapshot || '—';
    const services = invoice.orders?.order_services || [];
    const grandTotal = Number(invoice.orders?.grand_total || 0);
    const totalPaid = Number(invoice.total_paid);
    const remaining = grandTotal - totalPaid;

    const formatRp = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');
    const formatDateEmail = (d) => d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

    const itemsHtml = services.map(svc => `
      <tr>
        <td style="padding: 6px 0;">
          <div style="font-weight: bold; color: #000;">${svc.service_name_snapshot}</div>
          <div style="font-size: 10px; color: #6b7280;">${Number(svc.quantity)} x ${formatRp(svc.price_deal)}</div>
        </td>
        <td style="text-align: right; vertical-align: top; color: #000;">${formatRp(svc.subtotal)}</td>
      </tr>
    `).join('');

    const discountHtml = Number(invoice.orders?.discount) > 0 ? `
      <div style="display: flex; justify-content: space-between; color: #4b5563;">
        <span>Diskon</span><span>-${formatRp(invoice.orders?.discount)}</span>
      </div>
    ` : '';

    const htmlBody = `
      <div style="font-family: 'Courier New', Courier, monospace; max-width: 400px; margin: 0 auto; background: #ffffff; padding: 32px; border: 1px solid #d1d5db; border-radius: 12px; color: #000000;">
        
        <div style="text-align: center; margin-bottom: 24px; padding-top: 8px;">
          <h2 style="margin: 0; font-size: 20px; font-weight: bold; text-transform: uppercase; letter-spacing: 3px;">TEKNA.ID</h2>
          <p style="margin: 4px 0 0; font-size: 12px; color: #6b7280;">Solusi Digital Terbaik</p>
          <p style="margin: 2px 0 0; font-size: 12px; color: #6b7280;">Jl. Teknologi No. 123, Jakarta</p>
        </div>

        <div style="font-size: 12px; border-top: 1px dashed #d1d5db; border-bottom: 1px dashed #d1d5db; padding: 12px 0; margin-bottom: 16px; line-height: 22px;">
          <div style="display: flex; justify-content: space-between;"><span>No. Invoice:</span><span style="font-weight: bold;">${invoice.invoice_number}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>Tanggal:</span><span>${formatDateEmail(invoice.created_at)}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>Customer:</span><span>${customerName}</span></div>
          <div style="display: flex; justify-content: space-between;"><span>PIC:</span><span>${picName}</span></div>
        </div>

        <table style="width: 100%; font-size: 12px; border-collapse: collapse; margin-bottom: 16px;">
          <thead>
            <tr style="border-bottom: 1px solid #d1d5db;">
              <th style="text-align: left; padding-bottom: 8px;">Item</th>
              <th style="text-align: right; padding-bottom: 8px;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>

        <div style="font-size: 12px; border-top: 1px dashed #d1d5db; padding-top: 12px; line-height: 22px;">
          <div style="display: flex; justify-content: space-between;"><span>Subtotal</span><span>${formatRp(invoice.orders?.subtotal)}</span></div>
          ${discountHtml}
          <div style="display: flex; justify-content: space-between;"><span>Pajak</span><span>${formatRp(invoice.orders?.tax)}</span></div>
          <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 14px; border-top: 1px solid #d1d5db; padding-top: 8px; margin-top: 8px;">
            <span>Grand Total</span><span>${formatRp(grandTotal)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; color: #059669; font-weight: bold; margin-top: 4px;">
            <span>Sudah Dibayar</span><span>${formatRp(totalPaid)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; color: #dc2626; font-weight: bold; font-size: 14px; margin-top: 4px;">
            <span>Sisa Tagihan</span><span>${formatRp(remaining)}</span>
          </div>
        </div>

        <div style="text-align: center; font-size: 10px; color: #9ca3af; border-top: 1px dashed #d1d5db; padding-top: 16px; margin-top: 20px; line-height: 14px;">
          <p style="margin: 0;">Terima kasih atas kepercayaan Anda.</p>
          <p style="margin: 4px 0 0;">Barang/Jasa yang sudah dibeli tidak dapat dikembalikan.</p>
        </div>
      </div>
    `;

    for (const email of uniqueRecipients) {
      await transporter.sendMail({
        from: mailFrom,
        to: email,
        subject: `Invoice Tagihan ${invoice.invoice_number}`,
        html: htmlBody,
      });

      try {
        await prisma.email_logs.create({
          data: {
            recipient: email,
            subject: `Invoice Tagihan ${invoice.invoice_number}`,
            body: htmlBody,
            status: 'sent',
            related_order_id: invoice.order_id,
            related_invoice_id: invoice.id,
            sent_at: new Date(),
          }
        });
      } catch (e) {
        console.warn('Log gagal:', e.message);
      }
    }

    const detailText = `Mengirim invoice ${invoice.invoice_number} ke email:\n${uniqueRecipients.map(e => `- ${e}`).join('\n')}`;
    
    await createAuditLog({
      action: 'SEND_EMAIL',
      entityType: 'Invoice',
      entityId: invoice.id,
      module: 'Invoices',
      details: detailText,
      data: { 
        recipients: uniqueRecipients, 
        recipient_count: uniqueRecipients.length,
        invoice_number: invoice.invoice_number 
      },
      req,
    });

    res.json({ success: true, message: `Invoice berhasil dikirim ke ${uniqueRecipients.length} email.` });
  } catch (err) { 
    console.error('Email Error Detail:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ============ CANCEL ============
invoicesRouter.patch('/:id/cancel', async (req, res, next) => {
  try {
    const id = BigInt(req.params.id);
    await prisma.invoices.update({ where: { id }, data: { status: 'cancelled' } });
    res.json({ success: true, message: 'Invoice dibatalkan' });
  } catch (err) { next(err); }
});
</file>

<file path="frontend-laravel/resources/js/Pages/SuperAdmin/Orders/Index.jsx">
import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import { Head, Link } from '@inertiajs/react';
import {
  RefreshCw, Search, Plus, FileText,
  CheckCircle2, AlertCircle, Users, ChevronDown, Check, X
} from 'lucide-react';

const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');
function getBasePath() {
  return window.location.pathname.replace(/\/orders.*$/, '');
}

const STATUS_OPTIONS = [
  { value: 'pending',     label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed',   label: 'Completed' },
  { value: 'cancelled',   label: 'Cancelled' },
];

function OrderStatusBadge({ status }) {
  const labels = {
    draft: 'Draft',
    pending: 'Pending',
    in_progress: 'In Progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };
  const colors = {
    draft: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/40',
    pending: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40',
    in_progress: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40',
    completed: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40',
    cancelled: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40',
  };
  return (
    <span className={`inline-block text-[11px] sm:text-xs px-2.5 py-0.5 rounded-full font-medium border shrink-0 ${colors[status] || colors.draft}`}>
      {labels[status] || status}
    </span>
  );
}

export default function OrdersIndex() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const basePath = getBasePath();

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3000);
  };

  const load = () => {
    setLoading(true);
    setError('');
    fetch('/api/v1/orders')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setOrders(d.data || []);
        else setError(d.message || 'Gagal ambil data');
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  };

  useEffect(() => { load(); }, []);

  const filtered = orders.filter((o) => {
    const q = search.toLowerCase();
    const matchSearch = !q
      || o.name?.toLowerCase().includes(q)
      || o.customer_name_snapshot?.toLowerCase().includes(q);
    const matchStatus = !statusFilter || o.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <RoleLayout>
      <Head title="Orders" />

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
        <h1 className="text-xl sm:text-2xl font-bold text-brand-text">Orders</h1>
        <p className="text-xs sm:text-sm text-brand-text-muted mt-0.5">Total {orders.length} order</p>
      </div>

      {/* ============ FILTER BAR ============ */}
      <div className="mb-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          
          {/* SEARCH + STATUS FILTER */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
            {/* Search Input */}
            <div className="relative flex-1 min-w-0">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-text-muted" />
              <input
                type="text"
                placeholder="Cari nama order atau customer..."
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

            {/* Custom Dropdown Status */}
            <div className="relative sm:w-44 shrink-0">
              <button
                type="button"
                onClick={() => setIsStatusOpen(!isStatusOpen)}
                className="w-full flex items-center justify-between bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-xs sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all shadow-sm"
              >
                <span className="truncate">{STATUS_OPTIONS.find((s) => s.value === statusFilter)?.label || 'Semua Status'}</span>
                <ChevronDown size={16} className={`text-brand-text-muted transition-transform duration-200 shrink-0 ${isStatusOpen ? 'rotate-180 text-brand-accent' : ''}`} />
              </button>

              {isStatusOpen && (
                <div className="absolute z-30 top-full left-0 right-0 mt-1.5 p-1 bg-brand-primary border border-brand-border rounded-xl shadow-xl max-h-56 overflow-y-auto">
                  <button 
                    type="button" 
                    onClick={() => { setStatusFilter(''); setIsStatusOpen(false); }} 
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs sm:text-sm flex items-center justify-between transition-colors ${!statusFilter ? 'bg-brand-accent/15 text-brand-accent font-medium' : 'text-brand-text hover:bg-brand-border/40'}`}
                  >
                    <span>Semua Status</span>{!statusFilter && <Check size={14} className="text-brand-accent" />}
                  </button>
                  {STATUS_OPTIONS.map((s) => (
                    <button 
                      key={s.value} 
                      type="button" 
                      onClick={() => { setStatusFilter(s.value); setIsStatusOpen(false); }} 
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-xs sm:text-sm flex items-center justify-between transition-colors ${statusFilter === s.value ? 'bg-brand-accent/15 text-brand-accent font-medium' : 'text-brand-text hover:bg-brand-border/40'}`}
                    >
                      <span className="truncate">{s.label}</span>{statusFilter === s.value && <Check size={14} className="text-brand-accent" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* REFRESH + BUAT ORDER */}
          <div className="flex items-center gap-2 lg:shrink-0 lg:ml-auto">
            <button 
              onClick={load} 
              className="flex-1 sm:flex-initial justify-center bg-brand-primary border border-brand-border text-brand-text px-3 py-2.5 sm:py-3 rounded-xl hover:bg-brand-muted flex items-center gap-2 text-xs sm:text-sm font-medium transition shadow-sm"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /><span>Refresh</span>
            </button>
            <Link 
              href={`${basePath}/orders/create`} 
              className="flex-1 sm:flex-initial justify-center bg-brand-accent text-brand-primary font-semibold px-4 py-2.5 sm:py-3 rounded-xl hover:bg-brand-accent2 flex items-center gap-1.5 text-xs sm:text-sm transition shadow-sm whitespace-nowrap"
            >
              <Plus size={16} /> Buat Order
            </Link>
          </div>
        </div>

        {/* Info Filter Aktif */}
        {(search || statusFilter) && (
          <div className="flex items-center justify-between text-xs text-brand-text-muted bg-brand-primary/60 border border-brand-border/60 px-3.5 py-2.5 rounded-xl backdrop-blur-sm">
            <span>Menampilkan <strong className="text-brand-text font-semibold">{filtered.length}</strong> dari {orders.length} order</span>
            <button 
              onClick={() => { setSearch(''); setStatusFilter(''); setIsStatusOpen(false); }} 
              className="text-brand-accent hover:text-brand-accent2 flex items-center gap-1.5 font-medium transition"
            >
              <X size={13} /> Reset filter
            </button>
          </div>
        )}
      </div>

      {/* ============ DATA VIEW CONTAINER ============ */}
      <div className="bg-brand-secondary rounded-xl border border-brand-border overflow-hidden shadow-sm">
        {loading && (
          <div className="p-8 sm:p-12 text-center text-brand-text-muted">
            <RefreshCw size={24} className="animate-spin mx-auto mb-3 text-brand-accent" />
            <p className="text-xs sm:text-sm">Loading...</p>
          </div>
        )}
        
        {error && (
          <div className="p-6 sm:p-8 text-center">
            <p className="text-red-600 dark:text-red-400 mb-3 text-xs sm:text-sm">Error: {error}</p>
            <button onClick={load} className="text-brand-accent underline hover:no-underline text-xs sm:text-sm font-medium">Coba lagi</button>
          </div>
        )}
        
        {!loading && !error && filtered.length === 0 && (
          <div className="p-8 sm:p-12 text-center">
            <FileText size={48} className="mx-auto mb-3 text-brand-text-muted/40" />
            <p className="text-brand-text-muted text-xs sm:text-sm">
              {orders.length === 0 ? 'Tidak ada order' : 'Tidak ada order yang cocok'}
            </p>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <>
            {/* 1. CARD VIEW (MOBILE - < md) */}
            <div className="block md:hidden divide-y divide-brand-border/50">
              {filtered.map((o) => (
                <div key={o.id} className="p-4 space-y-3 hover:bg-brand-muted/30 transition">
                  <div className="flex items-center justify-end gap-2">
                    <OrderStatusBadge status={o.status} />
                  </div>

                  <div className="bg-brand-primary/40 rounded-xl p-3 border border-brand-border/40 space-y-2">
                    <div>
                      <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold mb-0.5">Nama Order</span>
                      <span className="text-xs text-brand-text font-medium truncate block">
                        {o.name || <span className="text-brand-text-muted italic">—</span>}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-brand-border/30">
                      <div>
                        <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">Customer</span>
                        <span className="text-brand-text truncate block font-medium">{o.customer_name_snapshot || '—'}</span>
                      </div>
                      <div>
                        <span className="text-brand-text-muted text-[10px] uppercase tracking-wider block font-semibold">Tim</span>
                        <span className="text-brand-text truncate block font-medium">
                          {o.teams?.name ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-brand-text">
                              <Users size={11} className="text-brand-text-muted shrink-0" /> {o.teams.name}
                            </span>
                          ) : '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <div>
                      <span className="text-[10px] text-brand-text-muted uppercase tracking-wider block font-semibold">Total</span>
                      <span className="text-sm font-bold text-brand-accent">{formatRupiah(o.grand_total)}</span>
                    </div>
                    <Link
                      href={`${basePath}/orders/${o.id}`}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-brand-accent border border-brand-accent/40 hover:bg-brand-accent/10 transition"
                    >
                      Detail Order
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* 2. TABLE VIEW (DESKTOP - >= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-brand-muted/40 border-b border-brand-border">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold text-brand-text-muted uppercase tracking-widest">Nama Order</th>
                    <th className="px-4 py-3 text-xs font-semibold text-brand-text-muted uppercase tracking-widest">Customer</th>
                    <th className="px-4 py-3 text-xs font-semibold text-brand-text-muted uppercase tracking-widest">Tim</th>
                    <th className="px-4 py-3 text-xs font-semibold text-brand-text-muted uppercase tracking-widest">Total</th>
                    <th className="px-4 py-3 text-xs font-semibold text-brand-text-muted uppercase tracking-widest">Status</th>
                    <th className="px-4 py-3 text-xs font-semibold text-brand-text-muted uppercase tracking-widest text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border/50">
                  {filtered.map((o) => (
                    <tr key={o.id} className="hover:bg-brand-muted/40 transition">
                      <td className="px-4 py-3 text-sm text-brand-text font-medium">
                        {o.name || <span className="text-brand-text-muted italic">—</span>}
                      </td>
                      <td className="px-4 py-3 text-sm text-brand-text">{o.customer_name_snapshot}</td>
                      <td className="px-4 py-3 text-sm text-brand-text-muted">
                        {o.teams?.name ? (
                          <span className="inline-flex items-center gap-1 text-xs bg-brand-muted/50 px-2 py-1 rounded border border-brand-border">
                            <Users size={12} /> {o.teams.name}
                          </span>
                        ) : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-brand-accent">{formatRupiah(o.grand_total)}</td>
                      <td className="px-4 py-3"><OrderStatusBadge status={o.status} /></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end">
                          <Link
                            href={`${basePath}/orders/${o.id}`}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-brand-accent border border-brand-accent/40 hover:bg-brand-accent/10 transition"
                          >
                            Detail
                          </Link>
                        </div>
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
</file>

<file path="frontend-laravel/resources/js/Pages/SuperAdmin/Orders/Create.jsx">
import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import { Head, Link, router } from '@inertiajs/react';
import {
  ArrowLeft, RefreshCw, Save, ChevronDown, Check, Search, X,
  User, UserCircle, Briefcase, Users, Package, Percent, Plus, Trash2, AlertCircle
} from 'lucide-react';

const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');

function getBasePath() {
  return window.location.pathname.replace(/\/orders.*$/, '');
}

function CustomSelect({ label, value, options, onChange, placeholder, disabled, icon: Icon }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const selectedOption = options.find(o => String(o.value) === String(value));

  const filteredOptions = options.filter(opt => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const labelMatch = String(opt.label || '').toLowerCase().includes(q);
    const subtextMatch = String(opt.subtext || '').toLowerCase().includes(q);
    const searchTextMatch = String(opt.searchText || '').toLowerCase().includes(q);
    const badgeMatch = String(opt.badge || '').toLowerCase().includes(q);
    return labelMatch || subtextMatch || searchTextMatch || badgeMatch;
  });

  const handleClose = () => {
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="relative">
      {label && <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">{label}</label>}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!isOpen) setSearchQuery('');
          setIsOpen(!isOpen);
        }}
        className="w-full flex items-center justify-between bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <div className="flex items-center gap-2 min-w-0">
          {Icon && <Icon size={14} className="text-brand-text-muted shrink-0" />}
          <span className={`truncate ${!selectedOption ? 'text-brand-text-muted/60' : ''}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>
        <ChevronDown size={16} className={`text-brand-text-muted transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-brand-accent' : ''}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={handleClose} />
          <div className="absolute z-30 top-full left-0 right-0 mt-1.5 p-1.5 bg-brand-primary border border-brand-border rounded-xl shadow-xl max-h-64 flex flex-col">
            {/* Input Pencarian */}
            <div className="p-1 pb-1.5 border-b border-brand-border/60">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-brand-text-muted" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari..."
                  className="w-full pl-8 pr-3 py-1.5 bg-brand-secondary border border-brand-border rounded-lg text-xs text-brand-text placeholder:text-brand-text-muted/60 focus:outline-none focus:ring-1 focus:ring-brand-accent"
                />
              </div>
            </div>

            <div className="overflow-y-auto max-h-48 pt-1 space-y-0.5">
              <button
                type="button"
                onClick={() => { onChange(''); handleClose(); }}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between ${!value ? 'bg-brand-accent/15 text-brand-accent font-medium' : 'text-brand-text hover:bg-brand-border/40'}`}
              >
                <span>{placeholder}</span>
                {!value && <Check size={14} className="text-brand-accent" />}
              </button>

              {filteredOptions.length === 0 ? (
                <div className="p-3 text-center text-xs text-brand-text-muted italic">
                  Tidak ditemukan
                </div>
              ) : (
                filteredOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={opt.disabled}
                    onClick={() => {
                      if (opt.disabled) return;
                      onChange(opt.value);
                      handleClose();
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between transition ${
                      opt.disabled
                        ? 'opacity-40 cursor-not-allowed bg-transparent text-brand-text-muted'
                        : String(value) === String(opt.value)
                        ? 'bg-brand-accent/15 text-brand-accent font-medium'
                        : 'text-brand-text hover:bg-brand-border/40'
                    }`}
                  >
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="truncate">{opt.label}</span>
                      {opt.subtext && <span className="text-[10px] text-brand-text-muted truncate">{opt.subtext}</span>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                      {opt.badge && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${opt.badgeClassName || 'bg-brand-accent/10 text-brand-accent'}`}>
                          {opt.badge}
                        </span>
                      )}
                      {String(value) === String(opt.value) && <Check size={14} className="text-brand-accent shrink-0" />}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const getRequiredJobKeywords = (svcNames) => {
  if (!svcNames || svcNames.length === 0) return [];
  const text = svcNames.join(' ').toLowerCase();
  const keywords = [];

  if (text.includes('ui/ux') || text.includes('ui') || text.includes('ux')) {
    keywords.push('ui/ux', 'ui', 'ux');
  }
  if (text.includes('logo') || text.includes('branding') || text.includes('grafis') || text.includes('graphic')) {
    keywords.push('graphic', 'grafis', 'desain', 'designer', 'logo');
  }
  if (text.includes('website') || text.includes('web') || text.includes('landing') || text.includes('company profile') || text.includes('commerce')) {
    keywords.push('frontend', 'backend', 'full-stack', 'web');
  }
  if (text.includes('aplikasi') || text.includes('android') || text.includes('ios') || text.includes('mobile')) {
    keywords.push('frontend', 'backend', 'full-stack', 'mobile');
  }
  if (text.includes('maintenance') || text.includes('pemeliharaan')) {
    keywords.push('devops', 'backend', 'frontend', 'full-stack', 'qa');
  }
  if (keywords.length === 0 && (text.includes('desain') || text.includes('design'))) {
    keywords.push('design', 'desain', 'ui', 'ux', 'graphic');
  }
  return [...new Set(keywords)];
};

const computeDefaultAssignments = (team, keywords, startDateProject = '', endDateProject = '') => {
  if (!team || !team.team_members) return {};
  const assignments = {};

  const hasPrimaryMatch = keywords.length > 0 && team.team_members.some(tm => {
    const primary = tm.users?.user_jobs?.find(uj => uj.is_primary) || tm.users?.user_jobs?.[0];
    return primary && keywords.some(k => (primary.jobs?.name || '').toLowerCase().includes(k));
  });

  team.team_members.forEach(tm => {
    const userJobs = tm.users?.user_jobs || [];
    const primaryJob = userJobs.find(uj => uj.is_primary) || userJobs[0];
    const primaryMatches = primaryJob && keywords.some(k => (primaryJob.jobs?.name || '').toLowerCase().includes(k));
    const secondaryMatch = userJobs.find(uj => keywords.some(k => (uj.jobs?.name || '').toLowerCase().includes(k)));

    let isAssigned = true;
    let chosenJobId = primaryJob ? String(primaryJob.job_id) : '';

    if (keywords.length > 0) {
      if (primaryMatches) {
        isAssigned = true;
        chosenJobId = String(primaryJob.job_id);
      } else if (!hasPrimaryMatch && secondaryMatch) {
        isAssigned = true;
        chosenJobId = String(secondaryMatch.job_id);
      } else {
        isAssigned = false;
        chosenJobId = secondaryMatch ? String(secondaryMatch.job_id) : (primaryJob ? String(primaryJob.job_id) : '');
      }
    }

    assignments[tm.id] = {
      team_member_id: tm.id,
      job_id: chosenJobId,
      is_assigned: isAssigned,
      is_lead: false,
      phase_order: 1,
      start_date: startDateProject || '',
      end_date: endDateProject || ''
    };
  });

  return assignments;
};

export default function OrderCreate() {
  const [options, setOptions] = useState({
    customers: [],
    services: [],
    sales: [],
    teams: [],
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [memberSearch, setMemberSearch] = useState('');

  const [form, setForm] = useState({
    name: '',              
    customer_id: '',
    pic_id: '',
    sales_id: '',
    team_id: '',
    services: [
      { service_id: '', price_deal: '' } 
    ],
    discount_type: 'fixed',
    discount: '',
    tax_rate: '',
    start_date_project: '',
    end_date_project: '',
    notes: '',
    assignments: {}
  });

  const basePath = getBasePath();

  useEffect(() => {
    Promise.all([
      fetch('/api/v1/orders/options/customers').then((r) => r.json()),
      fetch('/api/v1/orders/options/services').then((r) => r.json()),
      fetch('/api/v1/orders/options/sales').then((r) => r.json()),
      fetch('/api/v1/orders/options/teams').then((r) => r.json()),
    ])
      .then(([c, s, sa, t]) => {
        setOptions({
          customers: c.success ? c.data : [],
          services: s.success ? s.data : [],
          sales: sa.success ? sa.data : [],
          teams: t.success ? t.data : [],
        });
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const subtotal = form.services.reduce((acc, curr) => {
    return acc + (Number(curr.price_deal) || 0);
  }, 0);

  const discountAmount = form.discount_type === 'percent' 
    ? (subtotal * (Number(form.discount) || 0)) / 100 
    : (Number(form.discount) || 0);
    
  const taxAmount = ((subtotal - discountAmount) * (Number(form.tax_rate) || 0)) / 100;
  const grandTotal = subtotal - discountAmount + taxAmount;

  // Otomatis set CS ketika Customer dipilih
  const handleCustomerChange = (val) => {
    const selectedCust = options.customers.find(c => String(c.id) === String(val));
    const assignedSalesId = selectedCust?.sales_id || selectedCust?.customer_service_id || '';

    setForm(prev => ({
      ...prev,
      customer_id: val,
      pic_id: '',
      sales_id: assignedSalesId ? String(assignedSalesId) : ''
    }));
  };

  // Otomatis update tanggal mulai & deadline anggota tim saat tanggal proyek diubah
  const handleProjectDateChange = (field, value) => {
    setForm(prev => {
      const nextAssignments = { ...prev.assignments };

      Object.keys(nextAssignments).forEach(tmId => {
        const assign = { ...nextAssignments[tmId] };
        if (field === 'start_date_project') {
          if (!assign.start_date || assign.start_date === prev.start_date_project) {
            assign.start_date = value;
          }
        } else if (field === 'end_date_project') {
          if (!assign.end_date || assign.end_date === prev.end_date_project) {
            assign.end_date = value;
          }
        }
        nextAssignments[tmId] = assign;
      });

      return {
        ...prev,
        [field]: value,
        assignments: nextAssignments
      };
    });
  };

  const currentCustomer = options.customers.find(c => String(c.id) === String(form.customer_id));
  const customerPics = currentCustomer?.customer_pics || [];

  // Opsi Customer Service selalu menampilkan seluruh CS terdaftar
  const salesOptions = options.sales.map(s => ({
    value: s.id,
    label: s.name
  }));

  const getServiceNamesFromList = (serviceRows) => {
    return serviceRows
      .map(s => options.services.find(opt => String(opt.id) === String(s.service_id))?.name)
      .filter(Boolean);
  };

  const handleServiceChange = (index, field, value) => {
    const newServices = [...form.services];

    if (field === 'service_id') {
      const selectedService = options.services.find(s => String(s.id) === String(value));
      newServices[index] = {
        ...newServices[index],
        service_id: value,
        price_deal: selectedService ? selectedService.default_price : ''
      };
    } else {
      newServices[index] = { ...newServices[index], [field]: value };
    }

    const svcNames = getServiceNamesFromList(newServices);
    const newKeywords = getRequiredJobKeywords(svcNames);

    setForm(prev => {
      let nextTeamId = prev.team_id;
      let nextAssignments = prev.assignments;

      if (nextTeamId) {
        const currentTeam = options.teams.find(t => String(t.id) === String(nextTeamId));
        const memberJobs = currentTeam?.team_members?.flatMap((tm) => tm.users?.user_jobs?.map((uj) => uj.jobs?.name) || []) || [];
        const isTeamValid = newKeywords.length === 0 || memberJobs.some((jn) => newKeywords.some((k) => jn.toLowerCase().includes(k)));

        if (!isTeamValid) {
          nextTeamId = '';
          nextAssignments = {};
        } else if (currentTeam) {
          nextAssignments = computeDefaultAssignments(currentTeam, newKeywords, prev.start_date_project, prev.end_date_project);
        }
      }

      return {
        ...prev,
        services: newServices,
        team_id: nextTeamId,
        assignments: nextAssignments
      };
    });
  };

  const addServiceRow = () => {
    setForm({
      ...form,
      services: [...form.services, { service_id: '', price_deal: '' }]
    });
  };

  const removeServiceRow = (index) => {
    if (form.services.length === 1) return;
    const newServices = form.services.filter((_, i) => i !== index);
    const svcNames = getServiceNamesFromList(newServices);
    const newKeywords = getRequiredJobKeywords(svcNames);

    setForm(prev => {
      let nextTeamId = prev.team_id;
      let nextAssignments = prev.assignments;

      if (nextTeamId) {
        const currentTeam = options.teams.find(t => String(t.id) === String(nextTeamId));
        const memberJobs = currentTeam?.team_members?.flatMap((tm) => tm.users?.user_jobs?.map((uj) => uj.jobs?.name) || []) || [];
        const isTeamValid = newKeywords.length === 0 || memberJobs.some((jn) => newKeywords.some((k) => jn.toLowerCase().includes(k)));

        if (!isTeamValid) {
          nextTeamId = '';
          nextAssignments = {};
        } else if (currentTeam) {
          nextAssignments = computeDefaultAssignments(currentTeam, newKeywords, prev.start_date_project, prev.end_date_project);
        }
      }

      return {
        ...prev,
        services: newServices,
        team_id: nextTeamId,
        assignments: nextAssignments
      };
    });
  };

  const currentSvcNames = getServiceNamesFromList(form.services);
  const requiredKeywords = getRequiredJobKeywords(currentSvcNames);

  // Opsi tim dengan pencarian berbasis nama tim, nama anggota, dan keahlian
  const teamOptions = options.teams.map((t) => {
    const memberJobs = t.team_members?.flatMap((tm) => tm.users?.user_jobs?.map((uj) => uj.jobs?.name) || []) || [];
    const memberNames = t.team_members?.map((tm) => tm.users?.name).filter(Boolean).join(', ') || '';
    const uniqueJobs = [...new Set(memberJobs)];

    let hasMatch = true;
    let badge = null;
    let badgeClassName = '';

    if (requiredKeywords.length > 0) {
      hasMatch = memberJobs.some((jn) => requiredKeywords.some((k) => jn.toLowerCase().includes(k)));
      if (hasMatch) {
        badge = 'Cocok';
        badgeClassName = 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30';
      } else {
        badge = 'Keahlian Tidak Ada';
        badgeClassName = 'bg-red-500/15 text-red-400 border border-red-500/30';
      }
    }

    return {
      value: t.id,
      label: t.name,
      subtext: memberNames ? `Anggota: ${memberNames}` : (uniqueJobs.length > 0 ? `Keahlian: ${uniqueJobs.join(', ')}` : 'Belum ada anggota'),
      searchText: `${t.name} ${memberNames} ${uniqueJobs.join(' ')}`,
      disabled: requiredKeywords.length > 0 && !hasMatch,
      badge: badge,
      badgeClassName: badgeClassName,
    };
  });

  const handleTeamChange = (val) => {
    setForm(prev => {
      const selectedTeam = options.teams.find(t => String(t.id) === String(val));
      const svcNames = getServiceNamesFromList(prev.services);
      const keywords = getRequiredJobKeywords(svcNames);

      return {
        ...prev,
        team_id: val,
        assignments: selectedTeam ? computeDefaultAssignments(selectedTeam, keywords, prev.start_date_project, prev.end_date_project) : {}
      };
    });
  };

  // LOGIK HANYA 1 LEAD TIM
  const handleAssignmentChange = (teamMemberId, field, value) => {
    setForm(prev => {
      const nextAssignments = { ...prev.assignments };

      if (field === 'is_lead' && value) {
        Object.keys(nextAssignments).forEach(tmId => {
          nextAssignments[tmId] = {
            ...nextAssignments[tmId],
            is_lead: false
          };
        });
      }

      const currentAssign = nextAssignments[teamMemberId] || {};
      let updatedAssign = { ...currentAssign, [field]: value };

      if (field === 'is_assigned') {
        if (value) {
          if (!updatedAssign.start_date && prev.start_date_project) {
            updatedAssign.start_date = prev.start_date_project;
          }
          if (!updatedAssign.end_date && prev.end_date_project) {
            updatedAssign.end_date = prev.end_date_project;
          }
        } else {
          updatedAssign.is_lead = false;
        }
      }

      nextAssignments[teamMemberId] = updatedAssign;

      return {
        ...prev,
        assignments: nextAssignments
      };
    });
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    const newErrors = {};
    if (!form.name.trim()) newErrors.name = ['Nama order wajib diisi'];
    if (!form.customer_id) newErrors.customer_id = ['Customer wajib dipilih'];
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const hasEmptyService = form.services.some(s => !s.service_id || !s.price_deal);
    if (hasEmptyService) return alert('Harap lengkapi semua layanan dan harganya.');

    const assignmentsArray = Object.values(form.assignments)
      .filter(a => a.is_assigned && a.job_id)
      .map(a => ({
        team_member_id: Number(a.team_member_id),
        job_id: Number(a.job_id),
        is_lead: Boolean(a.is_lead),
        phase_order: Number(a.phase_order || 1),
        start_date: a.start_date || null,
        end_date: a.end_date || null,
      }));

    if (form.team_id && assignmentsArray.length === 0) {
      alert('Pilih minimal satu anggota tim untuk ditugaskan pada proyek ini.');
      return;
    }

    setSubmitting(true);
    setErrors({});

    const payload = {
      name: form.name.trim(),
      customer_id: form.customer_id,
      pic_id: form.pic_id || null,
      sales_id: form.sales_id || null, // FIX: Disesuaikan ke sales_id agar dibaca oleh skema DB/Express
      team_id: form.team_id || null,
      services: form.services.map(s => ({
        service_id: Number(s.service_id),
        price_deal: Number(s.price_deal),
        quantity: 1 
      })),
      discount_type: form.discount_type,
      discount: Number(form.discount) || 0,
      tax_rate: Number(form.tax_rate) || 0,
      start_date_project: form.start_date_project || null,
      end_date_project: form.end_date_project || null,
      notes: form.notes || null,
      assignments: assignmentsArray
    };

    try {
      const res = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.errors) setErrors(data.errors);
        alert(data.message || 'Gagal menyimpan order');
      } else {
        router.visit(`${basePath}/orders`);
      }
    } catch {
      alert('Gagal menghubungi server');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <RoleLayout>
        <Head title="Buat Order" />
        <div className="p-8 sm:p-12 text-center text-brand-text-muted">
          <RefreshCw size={24} className="animate-spin mx-auto mb-3 text-brand-accent" />
          <p className="text-xs sm:text-sm">Memuat form...</p>
        </div>
      </RoleLayout>
    );
  }

  const currentSelectedTeam = options.teams.find(t => String(t.id) === String(form.team_id));
  const filteredTeamMembers = currentSelectedTeam?.team_members?.filter(tm => {
    if (!memberSearch) return true;
    const q = memberSearch.toLowerCase();
    const nameMatch = tm.users?.name?.toLowerCase().includes(q);
    const jobsMatch = tm.users?.user_jobs?.some(uj => uj.jobs?.name?.toLowerCase().includes(q));
    return nameMatch || jobsMatch;
  }) || [];

  return (
    <RoleLayout>
      <Head title="Buat Order Baru" />

      {/* Header */}
      <div className="mb-4 sm:mb-6">
        <Link href={`${basePath}/orders`} className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-brand-text-muted hover:text-brand-accent transition mb-6">
          <ArrowLeft size={16} /> Kembali ke Orders
        </Link>
        <h1 className="text-xl sm:text-2xl font-bold text-brand-text">Buat Order Baru</h1>
        <p className="text-xs sm:text-sm text-brand-text-muted mt-0.5">Invoice akan otomatis dibuat setelah order tersimpan.</p>
      </div>

      {/* Main Container Card */}
      <div className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-6 w-full shadow-sm">
        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4 sm:space-y-6">

          {/* Nama Order */}
          <div>
            <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
              Nama Order <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Website Company Profile PT ABC"
              className={`w-full bg-brand-primary border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text placeholder:text-brand-text-muted/60 focus:outline-none focus:ring-2 focus:ring-brand-accent/30 transition-all ${
                errors.name ? 'border-red-500' : 'border-brand-border focus:border-brand-accent'
              }`}
            />
            {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name[0]}</p>}
          </div>

          {/* Customer & PIC Customer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <CustomSelect
              label="Customer *"
              placeholder="Pilih Customer"
              value={form.customer_id}
              options={options.customers.map(c => ({ value: c.id, label: c.name }))}
              onChange={handleCustomerChange}
              icon={User}
            />
            <CustomSelect
              label="PIC Customer"
              placeholder="Pilih PIC"
              value={form.pic_id}
              options={customerPics.map(p => ({ value: p.id, label: p.name }))}
              onChange={(val) => setForm({ ...form, pic_id: val })}
              disabled={!form.customer_id}
              icon={UserCircle}
            />
          </div>

          {/* Customer Service & Tim Pengerjaan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <CustomSelect
              label="Customer Service"
              placeholder="Pilih Customer Service"
              value={form.sales_id}
              options={salesOptions}
              onChange={(val) => setForm({ ...form, sales_id: val })}
              icon={Briefcase}
            />
            <CustomSelect
              label="Tim Pengerjaan"
              placeholder="Pilih Tim"
              value={form.team_id}
              options={teamOptions}
              onChange={handleTeamChange}
              icon={Users}
            />
          </div>

          {/* Daftar Layanan */}
          <div className="pt-4 border-t border-brand-border">
            <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
              <label className="block text-xs sm:text-sm font-bold text-brand-text uppercase sm:normal-case tracking-wider sm:tracking-normal">Daftar Layanan</label>
              <button
                type="button"
                onClick={addServiceRow}
                className="text-xs bg-brand-primary border border-brand-border hover:bg-brand-muted hover:text-brand-accent px-3 py-1.5 sm:py-2 rounded-xl flex items-center gap-1.5 transition font-semibold shadow-sm shrink-0"
              >
                <Plus size={14} /> Tambah Layanan
              </button>
            </div>

            <div className="space-y-3 sm:space-y-4">
              {form.services.map((svc, index) => (
                <div key={index} className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-end bg-brand-primary/30 p-3.5 sm:p-4 rounded-xl border border-brand-border/60 relative">
                  <div className="flex-1 w-full">
                    <CustomSelect
                      label="Layanan / Service *"
                      placeholder="Pilih Layanan"
                      value={svc.service_id}
                      options={options.services.map(s => ({ value: s.id, label: s.name }))}
                      onChange={(val) => handleServiceChange(index, 'service_id', val)}
                      icon={Package}
                    />
                  </div>
                  <div className="w-full sm:w-64"> 
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">Harga Deal (Rp) *</label>
                    <input
                      type="number"
                      min="0"
                      value={svc.price_deal}
                      onChange={(e) => handleServiceChange(index, 'price_deal', e.target.value)}
                      placeholder="0"
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
                      required
                    />
                  </div>
                  <div className="flex justify-end sm:block">
                    <button
                      type="button"
                      onClick={() => removeServiceRow(index)}
                      disabled={form.services.length === 1}
                      className="p-2.5 text-red-500 hover:bg-red-500/10 rounded-xl transition disabled:opacity-30 flex items-center gap-1 text-xs sm:text-sm"
                      title="Hapus Layanan"
                    >
                      <Trash2 size={18} />
                      <span className="sm:hidden font-medium">Hapus</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Tipe Diskon, Nilai Diskon, Pajak */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 bg-brand-primary/20 p-4 sm:p-5 rounded-xl border border-brand-border mt-4 sm:mt-6">
            <CustomSelect
              label="Tipe Diskon"
              placeholder="Pilih Tipe"
              value={form.discount_type}
              options={[
                { value: 'fixed', label: 'Nominal (Rp)' },
                { value: 'percent', label: 'Persen (%)' }
              ]}
              onChange={(val) => setForm({ ...form, discount_type: val })}
              icon={Percent}
            />
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">Nilai Diskon</label>
              <input 
                type="number" 
                min="0" 
                value={form.discount} 
                onChange={(e) => setForm({ ...form, discount: e.target.value })} 
                placeholder="0"
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all" 
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">Pajak / PPN (%)</label>
              <input 
                type="number" 
                min="0" 
                value={form.tax_rate} 
                onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} 
                placeholder="0"
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all" 
              />
            </div>
          </div>

          {/* Mulai Proyek & Selesai Proyek */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">Mulai Proyek</label>
              <input 
                type="date" 
                value={form.start_date_project} 
                onChange={(e) => handleProjectDateChange('start_date_project', e.target.value)} 
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all" 
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">Selesai Proyek</label>
              <input 
                type="date" 
                value={form.end_date_project} 
                min={form.start_date_project || undefined}
                onChange={(e) => handleProjectDateChange('end_date_project', e.target.value)} 
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all" 
              />
            </div>
          </div>

          {/* Tim Assignments */}
          {form.team_id && Object.keys(form.assignments).length > 0 && (
            <div className="pt-4 border-t border-brand-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest">
                    Atur Posisi & Fase Anggota Tim
                  </label>
                  <p className="text-xs text-brand-text-muted mt-0.5">
                    Pilih anggota tim yang ditugaskan untuk pengerjaan proyek ini.
                  </p>
                </div>
                
                <div className="flex items-center gap-3">
                  {/* Search Bar Anggota Tim */}
                  <div className="relative w-full sm:w-56">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-text-muted" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Cari anggota tim..."
                      className="w-full pl-8 pr-7 py-1.5 bg-brand-primary border border-brand-border rounded-xl text-xs text-brand-text placeholder:text-brand-text-muted/60 focus:outline-none focus:ring-1 focus:ring-brand-accent"
                    />
                    {memberSearch && (
                      <button
                        type="button"
                        onClick={() => setMemberSearch('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-brand-text-muted hover:text-brand-text p-0.5"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  <div className="text-xs text-brand-text-muted shrink-0">
                    Ditugaskan: <span className="font-semibold text-brand-accent">
                      {Object.values(form.assignments).filter(a => a.is_assigned).length}
                    </span> dari {Object.keys(form.assignments).length} anggota
                  </div>
                </div>
              </div>

              <div className="space-y-3 sm:space-y-4">
                {filteredTeamMembers.length === 0 ? (
                  <div className="p-4 text-center text-xs text-brand-text-muted bg-brand-primary/20 rounded-xl border border-brand-border/40 italic">
                    Anggota tim tidak ditemukan.
                  </div>
                ) : (
                  filteredTeamMembers.map((tm) => {
                    const assign = form.assignments[tm.id] || {};
                    const userJobs = tm.users?.user_jobs || [];
                    const isAssigned = Boolean(assign.is_assigned);

                    return (
                      <div
                        key={tm.id}
                        className={`border p-3.5 sm:p-4 rounded-xl space-y-3 transition-all ${
                          isAssigned
                            ? 'bg-brand-primary/40 border-brand-border'
                            : 'bg-brand-primary/10 border-dashed border-brand-border/40 opacity-60'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-brand-border/40 pb-2">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <label className="flex items-center gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isAssigned}
                                onChange={(e) => handleAssignmentChange(tm.id, 'is_assigned', e.target.checked)}
                                className="w-4 h-4 rounded border-brand-border text-brand-accent focus:ring-brand-accent cursor-pointer shrink-0"
                              />
                              <span className={`text-xs sm:text-sm font-semibold flex items-center gap-1.5 ${isAssigned ? 'text-brand-text' : 'text-brand-text-muted'}`}>
                                <User size={15} className={isAssigned ? 'text-brand-accent shrink-0' : 'text-brand-text-muted shrink-0'} />
                                <span>{tm.users?.name}</span>
                                {userJobs.length === 0 && (
                                  <span className="text-[11px] text-red-500 font-normal flex items-center gap-1">
                                    <AlertCircle size={12} className="shrink-0" /> Belum punya Job
                                  </span>
                                )}
                              </span>
                            </label>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                isAssigned
                                  ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                  : 'bg-gray-500/15 text-gray-400 border border-gray-500/30'
                              }`}
                            >
                              {isAssigned ? 'Ditugaskan' : 'Tidak Ditugaskan'}
                            </span>
                          </div>

                          {isAssigned && (
                            <label className="flex items-center gap-2 cursor-pointer select-none self-start sm:self-auto">
                              <input
                                type="checkbox"
                                checked={assign.is_lead || false}
                                onChange={(e) => handleAssignmentChange(tm.id, 'is_lead', e.target.checked)}
                                className="w-4 h-4 rounded border-brand-border text-amber-500 focus:ring-amber-500 cursor-pointer shrink-0"
                              />
                              <span className="text-xs font-semibold text-brand-text-muted">Lead Tim</span>
                            </label>
                          )}
                        </div>

                        {isAssigned ? (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                            <div>
                              <CustomSelect
                                label="Posisi / Job *"
                                placeholder="— Pilih Job —"
                                value={assign.job_id || ''}
                                options={userJobs.map(uj => ({ value: uj.job_id, label: uj.jobs?.name }))}
                                onChange={(val) => handleAssignmentChange(tm.id, 'job_id', val)}
                                disabled={userJobs.length === 0}
                              />
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                                Urutan Pengerjaan
                              </label>
                              <select
                                value={assign.phase_order || 1}
                                onChange={(e) => handleAssignmentChange(tm.id, 'phase_order', Number(e.target.value))}
                                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                              >
                                <option value={1}>Fase 1 (Mulai Pertama)</option>
                                <option value={2}>Fase 2 (Setelah Fase 1 Selesai)</option>
                                <option value={3}>Fase 3 (Setelah Fase 2 Selesai)</option>
                                <option value={4}>Fase 4 (Setelah Fase 3 Selesai)</option>
                                <option value={5}>Fase 5 (Setelah Fase 4 Selesai)</option>
                              </select>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                                  Tgl Mulai
                                </label>
                                <input
                                  type="date"
                                  value={assign.start_date || ''}
                                  min={form.start_date_project || undefined}
                                  max={assign.end_date || form.end_date_project || undefined}
                                  onChange={(e) => handleAssignmentChange(tm.id, 'start_date', e.target.value)}
                                  className="w-full bg-brand-primary border border-brand-border rounded-xl px-2.5 py-2 text-xs text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                                  Deadline
                                </label>
                                <input
                                  type="date"
                                  value={assign.end_date || ''}
                                  min={assign.start_date || form.start_date_project || undefined}
                                  max={form.end_date_project || undefined}
                                  onChange={(e) => handleAssignmentChange(tm.id, 'end_date', e.target.value)}
                                  className="w-full bg-brand-primary border border-brand-border rounded-xl px-2.5 py-2 text-xs text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-brand-text-muted italic py-1">
                            Anggota ini tidak diikutsertakan dalam pengerjaan order ini. Centang "Tugaskan" di atas jika ingin menyertakannya.
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Catatan Tambahan & Summary Order */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-4 sm:pt-6 border-t border-brand-border">
            <div>
              <textarea 
                rows={4} 
                value={form.notes} 
                onChange={(e) => setForm({ ...form, notes: e.target.value })} 
                placeholder="Catatan..." 
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all resize-none" 
              />
            </div>

            <div className="bg-brand-primary/40 p-4 sm:p-6 rounded-xl border border-brand-border space-y-2.5 flex flex-col justify-center">
              <div className="flex justify-between text-xs sm:text-sm text-brand-text-muted">
                <span>Subtotal Layanan</span>
                <span className="font-medium text-brand-text">{formatRupiah(subtotal)}</span>
              </div>
              <div className="flex justify-between text-xs sm:text-sm text-red-500">
                <span>Diskon</span>
                <span className="font-medium">-{formatRupiah(discountAmount)}</span>
              </div>
              <div className="flex justify-between text-xs sm:text-sm text-brand-text-muted">
                <span>Pajak ({form.tax_rate || 0}%)</span>
                <span className="font-medium text-brand-text">+{formatRupiah(taxAmount)}</span>
              </div>
              <div className="flex justify-between text-base sm:text-lg font-bold text-brand-accent pt-2.5 border-t border-brand-border mt-1">
                <span>Grand Total</span>
                <span>{formatRupiah(grandTotal)}</span>
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-4 sm:pt-6 border-t border-brand-border">
            <Link 
              href={`${basePath}/orders`} 
              className="w-full sm:w-auto text-center bg-brand-muted text-brand-text px-6 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition"
            >
              Batal
            </Link>
            <button 
              type="submit" 
              disabled={submitting} 
              className="w-full sm:w-auto justify-center bg-brand-accent text-brand-primary px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition disabled:opacity-50 shadow-sm"
            >
              {submitting ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
              {submitting ? 'Menyimpan...' : 'Simpan & Buat Invoice'}
            </button>
          </div>
        </form>
      </div>
    </RoleLayout>
  );
}
</file>

<file path="frontend-laravel/resources/js/Pages/SuperAdmin/Orders/Show.jsx">
import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import { Head, Link } from '@inertiajs/react';
import {
  ArrowLeft, RefreshCw, CheckCircle2, AlertCircle,
  MapPin, Star, ChevronDown, Check, Clock, Eye, FileText, X,
  ShieldCheck, Calendar, Layers, Tag, Percent, Receipt
} from 'lucide-react';

const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');
const formatDate = (d) => d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const formatDateTime = (d) => d ? new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const STATUS_OPTIONS = [
  { value: 'draft',       label: 'Draft' },
  { value: 'pending',     label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed',   label: 'Completed' },
  { value: 'cancelled',   label: 'Cancelled' },
];

function OrderStatusBadge({ status }) {
  const labels = {
    draft: 'Draft',
    pending: 'Pending',
    in_progress: 'In Progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };
  const colors = {
    draft: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/40',
    pending: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40',
    in_progress: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/40',
    completed: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40',
    cancelled: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/40',
  };
  return (
    <span className={`inline-block text-[11px] sm:text-xs px-2.5 py-0.5 sm:py-1 rounded-lg font-semibold border shrink-0 ${colors[status] || colors.draft}`}>
      {labels[status] || status}
    </span>
  );
}

export default function OrderShow({ orderId }) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [toast, setToast] = useState(null);

  const [selectedAssignment, setSelectedAssignment] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3000);
  };

  const load = () => {
    setLoading(true);
    setError('');
    fetch(`/api/v1/orders/${orderId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setOrder(d.data);
        else setError(d.message || 'Gagal mengambil data order');
        setLoading(false);
      })
      .catch((e) => {
        setError(e.message);
        setLoading(false);
      });
  };

  useEffect(() => {
    load();
  }, [orderId]);

  const handleStatusChange = async (newStatus) => {
    setIsStatusOpen(false);
    if (!order || newStatus === order.status) return;

    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/v1/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        showToast('error', data.message || 'Gagal mengubah status');
      } else {
        load();
        showToast('success', `Status order pusat berhasil diubah menjadi ${newStatus.toUpperCase()}`);
      }
    } catch {
      showToast('error', 'Gagal menghubungi server');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleBack = () => {
    window.history.back();
  };

  if (loading) {
    return (
      <RoleLayout>
        <Head title="Detail Order" />
        <div className="p-8 sm:p-12 text-center text-brand-text-muted">
          <RefreshCw size={24} className="animate-spin mx-auto mb-3 text-brand-accent" />
          <p className="text-xs sm:text-sm">Loading order...</p>
        </div>
      </RoleLayout>
    );
  }

  if (error || !order) {
    return (
      <RoleLayout>
        <Head title="Detail Order" />
        <div className="p-6 sm:p-8 text-center">
          <p className="text-red-600 dark:text-red-400 mb-3 text-xs sm:text-sm">Error: {error || 'Data tidak ditemukan'}</p>
          <button onClick={handleBack} className="text-brand-accent underline hover:no-underline text-xs sm:text-sm font-medium">
            ← Kembali ke halaman sebelumnya
          </button>
        </div>
      </RoleLayout>
    );
  }

  const services = order.order_services || [];
  const assignments = order.order_assignments || [];

  const allTasksFinished = assignments.length > 0 && assignments.every((a) => {
    const latestProgress = a.progress_order?.[0];
    return latestProgress && (latestProgress.status === 'completed' || Number(latestProgress.progress_percentage) === 100);
  });

  return (
    <RoleLayout>
      <Head title={`Detail Order — ${order.name || order.order_number}`} />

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

      {/* Navigation & Header */}
      <div className="mb-4 sm:mb-6">
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-brand-text-muted hover:text-brand-accent transition mb-6"
        >
          <ArrowLeft size={16} /> Kembali
        </button>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-brand-text break-words">
                {order.name || order.order_number}
              </h1>
              {order.parent_order_id && (
                <span className="text-[10px] sm:text-xs px-2.5 py-0.5 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30 font-medium">
                  Order Perbaikan Maintenance
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-brand-text-muted mt-1 truncate">
              <span className="font-mono">{order.order_number}</span> &bull; Dibuat pada {formatDate(order.created_at)}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <div className="relative flex-1 sm:flex-initial">
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => setIsStatusOpen(!isStatusOpen)}
                className="w-full flex items-center justify-between gap-2.5 bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-brand-text shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-accent/30 transition"
                title="Hanya Super Admin yang berwenang mengubah status order pusat"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-brand-text-muted font-normal text-xs hidden sm:inline">Status:</span>
                  <OrderStatusBadge status={order.status} />
                </div>
                <ChevronDown size={16} className={`text-brand-text-muted transition-transform shrink-0 ${isStatusOpen ? 'rotate-180' : ''}`} />
              </button>

              {isStatusOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setIsStatusOpen(false)} />
                  <div className="absolute z-30 top-full right-0 mt-2 w-52 p-1.5 bg-brand-primary border border-brand-border rounded-xl shadow-2xl">
                    <div className="px-3 py-1.5 text-[10px] font-bold text-brand-text-muted border-b border-brand-border/60 uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck size={12} className="text-brand-accent" /> Otoritas Super Admin
                    </div>
                    {STATUS_OPTIONS.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => handleStatusChange(s.value)}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs sm:text-sm flex items-center justify-between transition ${
                          order.status === s.value ? 'bg-brand-accent/15 text-brand-accent font-medium' : 'text-brand-text hover:bg-brand-border/40'
                        }`}
                      >
                        <span>{s.label}</span>
                        {order.status === s.value && <Check size={14} />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <button 
              onClick={load} 
              className="bg-brand-secondary border border-brand-border text-brand-text px-3 py-2.5 sm:py-2 rounded-xl hover:bg-brand-muted flex items-center justify-center gap-2 text-xs sm:text-sm transition shadow-sm shrink-0"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* KIRI: Info Customer, Customer Service, Tim */}
        <div className="lg:col-span-1 space-y-4 sm:space-y-6">
          <Card title="Informasi Customer">
            <div className="space-y-3">
              <div>
                <div className="text-[11px] sm:text-xs text-brand-text-muted uppercase tracking-widest font-semibold">Nama Customer</div>
                <div className="text-xs sm:text-sm font-bold text-brand-text mt-0.5">{order.customer_name_snapshot}</div>
              </div>
              <div>
                <div className="text-[11px] sm:text-xs text-brand-text-muted uppercase tracking-widest font-semibold">Alamat</div>
                <div className="text-xs sm:text-sm text-brand-text flex items-start gap-1.5 mt-0.5 break-words">
                  <MapPin size={14} className="shrink-0 mt-0.5 text-brand-text-muted" />
                  <span>{order.customer_address_snapshot || '—'}</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] sm:text-xs text-brand-text-muted uppercase tracking-widest font-semibold">PIC Customer</div>
                <div className="text-xs sm:text-sm text-brand-text mt-0.5">{order.pic_name_snapshot || '—'}</div>
                <div className="text-xs text-brand-text-muted truncate">{order.pic_email_snapshot || ''}</div>
              </div>
            </div>
          </Card>

          <Card title="Customer Service">
            {order.sales_user ? (
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-brand-accent/15 border border-brand-accent/40 rounded-full flex items-center justify-center text-brand-accent font-semibold text-xs shrink-0">
                  {order.sales_user.name.substring(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-medium text-brand-text truncate">{order.sales_user.name}</div>
                  <div className="text-xs text-brand-text-muted truncate">{order.sales_user.email}</div>
                </div>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-brand-text-muted italic">Tidak ada Customer Service yang terkait</p>
            )}
          </Card>

          <Card title="Informasi Waktu & Tim">
            <div className="space-y-3 text-xs sm:text-sm">
              <div>
                <div className="text-[11px] sm:text-xs text-brand-text-muted uppercase tracking-widest font-semibold">Tim Penanggung Jawab</div>
                <div className="font-semibold text-brand-text mt-0.5">{order.teams?.name || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] sm:text-xs text-brand-text-muted uppercase tracking-widest font-semibold">Target Selesai Proyek</div>
                <div className="font-semibold text-brand-text mt-0.5">{formatDate(order.end_date_project)}</div>
              </div>
            </div>
          </Card>
        </div>

        {/* KANAN: Layanan & Setoran Progres Tim Developer */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6">
          {/* Card Layanan Dipesan (Clean UI/UX Redesign) */}
          <Card title="Layanan yang Dipesan">
            <div className="space-y-3">
              {/* Item List Layanan */}
              <div className="divide-y divide-brand-border/40">
                {services.map((s) => (
                  <div key={s.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-brand-accent/10 border border-brand-accent/20 text-brand-accent flex items-center justify-center shrink-0 mt-0.5">
                        <Layers size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-brand-text truncate">
                          {s.service_name_snapshot}
                        </div>
                        {s.category_name_snapshot && (
                          <div className="text-xs text-brand-text-muted flex items-center gap-1 mt-0.5">
                            <Tag size={11} className="shrink-0" />
                            <span>{s.category_name_snapshot}</span>
                          </div>
                        )}
                        {s.notes && (
                          <p className="text-xs text-brand-text-muted/90 bg-brand-primary/40 px-2.5 py-1 rounded-lg border border-brand-border/40 mt-1.5 inline-block">
                            {s.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-1 sm:pt-0">
                      <div className="text-xs text-brand-text-muted">
                        <span>{formatRupiah(s.price_deal)}</span>
                        <span className="mx-1">×</span>
                        <span className="font-semibold text-brand-text">{s.quantity}</span>
                      </div>
                      <div className="text-sm font-bold text-brand-text">
                        {formatRupiah(s.subtotal)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Rincian Pembayaran Box */}
              <div className="mt-4 pt-4 border-t border-brand-border/60">
                <div className="bg-brand-primary/50 border border-brand-border/60 rounded-xl p-4 space-y-2.5 w-full sm:max-w-xs ml-auto">
                  <div className="flex justify-between text-xs text-brand-text-muted">
                    <span>Subtotal</span>
                    <span className="font-semibold text-brand-text">{formatRupiah(order.subtotal)}</span>
                  </div>

                  {Number(order.discount) > 0 && (
                    <div className="flex justify-between text-xs text-red-500 font-medium">
                      <span>Diskon</span>
                      <span>-{formatRupiah(order.discount)}</span>
                    </div>
                  )}

                  {Number(order.tax) > 0 && (
                    <div className="flex justify-between text-xs text-brand-text-muted">
                      <span>Pajak ({order.tax_rate}%)</span>
                      <span className="font-semibold text-brand-text">+{formatRupiah(order.tax)}</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-brand-border/60 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-brand-text-muted">Grand Total</span>
                    <span className="text-base font-bold text-brand-accent">
                      {formatRupiah(order.grand_total)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* Card Progres Developer */}
          <Card title="Tim Pengerjaan & Progres Developer">
            {allTasksFinished && order.status !== 'completed' && (
              <div className="mb-4 sm:mb-5 p-3.5 sm:p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 size={20} className="text-emerald-500 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-emerald-700 dark:text-emerald-200 text-xs sm:text-sm">
                      Seluruh Tugas Developer Telah Selesai 100%
                    </h3>
                    <p className="text-xs text-emerald-600/80 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
                      Semua anggota tim telah menyetorkan progresnya. Anda dapat mengesahkan status order pusat menjadi <strong>Completed</strong>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => handleStatusChange('completed')}
                  className="w-full sm:w-auto shrink-0 justify-center bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs px-4 py-2.5 rounded-xl shadow transition flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check size={14} /> Sahkan Order Completed
                </button>
              </div>
            )}

            {order.status === 'completed' && (
              <div className="mb-4 sm:mb-5 p-3 sm:p-3.5 rounded-xl bg-brand-primary/60 border border-brand-border text-xs text-brand-text-muted flex items-center gap-2.5">
                <CheckCircle2 size={16} className="text-emerald-500 dark:text-emerald-400 shrink-0" />
                <span>Order ini telah disahkan berstatus <strong className="text-emerald-500 dark:text-emerald-400">Completed</strong> oleh Super Admin.</span>
              </div>
            )}

            {assignments.length === 0 ? (
              <p className="text-xs sm:text-sm text-brand-text-muted italic text-center py-4">Belum ada anggota tim yang ditugaskan.</p>
            ) : (
              <div className="space-y-3">
                {assignments.map((a) => {
                  const latestProgress = a.progress_order?.[0];
                  const progress = latestProgress?.progress_percentage ?? 0;
                  const taskStatus = latestProgress?.status ?? (progress === 100 ? 'completed' : progress > 0 ? 'in_progress' : 'pending');
                  const devName = a.team_members?.users?.name || 'Developer';
                  const initials = devName.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();

                  return (
                    <div
                      key={a.id}
                      className="p-3.5 sm:p-4 bg-brand-primary/40 border border-brand-border/60 hover:border-brand-accent/40 rounded-xl transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      {/* Developer Details & Role */}
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-brand-accent/15 border border-brand-accent/30 text-brand-accent font-bold text-xs flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-brand-text truncate">{devName}</span>
                            {a.is_lead && (
                              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-500 font-semibold border border-amber-500/30">
                                <Star size={10} className="fill-amber-500" /> Lead
                              </span>
                            )}
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30">
                              Fase {a.phase_order || 1}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 text-xs text-brand-text-muted mt-1 flex-wrap">
                            <span className="font-medium text-brand-text/90">{a.jobs?.name || '—'}</span>
                            {a.start_date && a.end_date && (
                              <span className="flex items-center gap-1 text-[11px] text-brand-text-muted/80">
                                <Calendar size={12} className="shrink-0" />
                                {formatDate(a.start_date)} - {formatDate(a.end_date)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Status, Visual Progress & Action */}
                      <div className="flex items-center justify-between md:justify-end gap-4 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-brand-border/40">
                        {/* Progress Bar & Status Badge */}
                        <div className="flex items-center gap-3 min-w-[150px] sm:min-w-[180px]">
                          <div className="flex-1 space-y-1">
                            <div className="flex justify-between items-center text-[11px]">
                              <span className="text-brand-text-muted font-medium">
                                {taskStatus === 'completed' || progress === 100 ? (
                                  <span className="text-emerald-500 font-semibold">Selesai</span>
                                ) : taskStatus === 'in_progress' || progress > 0 ? (
                                  <span className="text-blue-400 font-semibold">Proses</span>
                                ) : (
                                  <span className="text-brand-text-muted">Belum Dimulai</span>
                                )}
                              </span>
                              <span className="font-bold text-brand-text">{progress}%</span>
                            </div>
                            <div className="w-full bg-brand-muted rounded-full h-1.5 overflow-hidden border border-brand-border/40">
                              <div
                                className={`h-full transition-all duration-300 ${
                                  progress === 100 ? 'bg-emerald-500' : progress > 0 ? 'bg-blue-500' : 'bg-gray-500/40'
                                }`}
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Action Detail */}
                        <button
                          type="button"
                          onClick={() => setSelectedAssignment(a)}
                          className="px-3 py-2 rounded-xl text-xs font-semibold bg-brand-primary border border-brand-border text-brand-text hover:border-brand-accent hover:text-brand-accent transition shadow-sm flex items-center gap-1.5 shrink-0"
                          title="Lihat Detail Setoran"
                        >
                          <Eye size={14} />
                          <span className="hidden sm:inline">Detail</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* MODAL DETAIL ASSIGNMENT */}
      {selectedAssignment && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-brand-secondary border border-brand-border rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-brand-border flex items-center justify-between bg-brand-primary/50 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand-accent/15 border border-brand-accent/40 flex items-center justify-center text-brand-accent font-bold text-xs sm:text-sm shrink-0">
                  {selectedAssignment.team_members?.users?.name?.substring(0, 2).toUpperCase() || 'DV'}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-brand-text text-sm sm:text-base flex items-center gap-1.5 flex-wrap truncate">
                    <span>{selectedAssignment.team_members?.users?.name || 'Developer'}</span>
                    {selectedAssignment.is_lead && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-500 font-semibold border border-amber-500/30">
                        <Star size={10} className="fill-amber-500" /> Lead
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-brand-text-muted truncate">
                    Posisi: {selectedAssignment.jobs?.name || '—'} &bull; Fase {selectedAssignment.phase_order || 1}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAssignment(null)}
                className="text-brand-text-muted hover:text-brand-text p-1 rounded-lg hover:bg-brand-primary transition shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Content Scrollable */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-brand-primary/60 border border-brand-border rounded-xl p-3 sm:p-3.5">
                  <div className="text-[10px] sm:text-[11px] font-semibold text-brand-text-muted uppercase tracking-widest">Status Tugas</div>
                  <div className="mt-1">
                    {(() => {
                      const latest = selectedAssignment.progress_order?.[0];
                      const p = latest?.progress_percentage ?? 0;
                      const s = latest?.status ?? (p === 100 ? 'completed' : p > 0 ? 'in_progress' : 'pending');
                      if (s === 'completed' || p === 100) {
                        return (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 size={13} /> Selesai 100%
                          </span>
                        );
                      }
                      if (s === 'in_progress' || p > 0) {
                        return (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                            <Clock size={13} /> Sedang Dikerjakan
                          </span>
                        );
                      }
                      return (
                        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                          Belum Dimulai
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div className="bg-brand-primary/60 border border-brand-border rounded-xl p-3 sm:p-3.5">
                  <div className="text-[10px] sm:text-[11px] font-semibold text-brand-text-muted uppercase tracking-widest">Progres Setoran</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-base sm:text-lg font-bold text-brand-text">
                      {selectedAssignment.progress_order?.[0]?.progress_percentage ?? 0}%
                    </span>
                    <div className="flex-1 bg-brand-muted rounded-full h-2 overflow-hidden border border-brand-border/40">
                      <div
                        className="bg-brand-accent h-full transition-all"
                        style={{ width: `${selectedAssignment.progress_order?.[0]?.progress_percentage ?? 0}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-brand-primary/60 border border-brand-border rounded-xl p-3 sm:p-3.5">
                  <div className="text-[10px] sm:text-[11px] font-semibold text-brand-text-muted uppercase tracking-widest">Jadwal Target</div>
                  <div className="text-xs font-semibold text-brand-text mt-1 break-words">
                    {selectedAssignment.start_date && selectedAssignment.end_date
                      ? `${formatDate(selectedAssignment.start_date)} - ${formatDate(selectedAssignment.end_date)}`
                      : selectedAssignment.end_date
                      ? `Deadline: ${formatDate(selectedAssignment.end_date)}`
                      : '—'}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-brand-text-muted mb-2 flex items-center gap-1.5">
                  <FileText size={14} className="text-brand-accent shrink-0" />
                  <span>Laporan / Catatan Setoran Terkini</span>
                </h4>
                <div className="bg-brand-primary border border-brand-border rounded-xl p-3.5 sm:p-4 text-xs sm:text-sm text-brand-text leading-relaxed whitespace-pre-wrap break-words">
                  {selectedAssignment.progress_order?.[0]?.notes || (
                    <span className="text-brand-text-muted italic">Developer belum mengisi catatan laporan setoran.</span>
                  )}
                </div>
                {selectedAssignment.progress_order?.[0]?.updated_at && (
                  <p className="text-[11px] text-brand-text-muted mt-1.5">
                    Waktu Setoran Terakhir: {formatDateTime(selectedAssignment.progress_order[0].updated_at)}
                  </p>
                )}
              </div>

              {selectedAssignment.progress_order && selectedAssignment.progress_order.length > 1 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-brand-text-muted mb-2 flex items-center gap-1.5">
                    <Clock size={14} className="text-purple-500 dark:text-purple-400 shrink-0" />
                    <span>Riwayat Log Setoran ({selectedAssignment.progress_order.length} riwayat)</span>
                  </h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {selectedAssignment.progress_order.map((log, idx) => (
                      <div key={log.id || idx} className="p-3 rounded-xl bg-brand-primary/40 border border-brand-border/60 text-xs space-y-1">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-brand-text-muted">
                          <span className="font-semibold text-brand-text">Progres: {log.progress_percentage}% &bull; Status: {log.status}</span>
                          <span className="text-[10px] sm:text-xs">{formatDateTime(log.created_at || log.updated_at)}</span>
                        </div>
                        {log.notes && (
                          <p className="text-brand-text/90 whitespace-pre-wrap break-words mt-1">{log.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 sm:p-3.5 bg-blue-500/10 border border-blue-500/30 rounded-xl text-xs text-blue-600 dark:text-blue-300 flex items-start gap-2.5">
                <AlertCircle size={16} className="text-blue-500 dark:text-blue-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Otoritas Pusat:</strong> Progres dan status di atas adalah laporan pengerjaan teknis dari developer. Pengesahan status order di sistem pusat (misal <em>Completed</em> atau <em>Cancelled</em>) hanya dapat dilakukan oleh Super Admin via dropdown status di bagian atas halaman.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-4 sm:px-6 py-3 border-t border-brand-border flex items-center justify-between bg-brand-primary/30 shrink-0">
              <span className="text-[11px] sm:text-xs text-brand-text-muted">ID Assignment: #{selectedAssignment.id}</span>
              <button
                type="button"
                onClick={() => setSelectedAssignment(null)}
                className="px-4 py-2 bg-brand-primary border border-brand-border rounded-xl text-xs font-semibold text-brand-text hover:bg-brand-muted transition shadow-sm"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </RoleLayout>
  );
}

function Card({ title, children }) {
  return (
    <div className="bg-brand-secondary rounded-xl border border-brand-border overflow-hidden shadow-sm">
      <div className="px-4 sm:px-5 py-3.5 border-b border-brand-border">
        <h2 className="text-xs sm:text-sm font-bold text-brand-text uppercase tracking-widest">{title}</h2>
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </div>
  );
}
</file>

<file path="backend-express/src/server.js">
// ============ PATCH BigInt SEBELUM APAPUN ============
BigInt.prototype.toJSON = function () {
  return this.toString();
};

// ============ LOAD ENV PALING AWAL ============
import 'dotenv/config';

// ============ BARU IMPORT LAINNYA ============
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { internalAuth } from './middlewares/internalAuth.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { usersRouter } from './routes/users.js';
import { servicesRouter } from './routes/services.js';
import { ordersRouter } from './routes/orders.js';
import { authRouter } from './routes/auth.js';
import { dashboardRouter } from './routes/dashboard.js';
import { rolesRouter } from './routes/roles.js';
import { categoriesRouter } from './routes/categories.js';
import { teamsRouter } from './routes/teams.js';
import { teamMembersRouter } from './routes/team-members.js';
import { customersRouter } from './routes/customers.js';
import { invoicesRouter, paymentsRouter } from './routes/invoices.js';
import { assignmentsRouter, orderAssignmentsRouter } from './routes/assignments.js';
import { schedulesRouter } from './routes/schedules.js';
import { progressRouter, orderProgressRouter } from './routes/progress.js';
import { jobsRouter } from './routes/jobs.js';
import { maintenancesRouter } from './routes/maintenances.js';
import { auditLogsRouter } from './routes/audit-logs.js';
import { developerDashboardRouter } from './routes/developer-dashboard.js';
import { developerTasksRouter } from './routes/developer-tasks.js';
import { developerMaintenanceRouter } from './routes/developer-maintenance.js';
import swaggerUi from 'swagger-ui-express';
import { openapiSpecification } from './docs/swagger.js';

const app = express();
const PORT = process.env.PORT || 4000;

// ============ MIDDLEWARE ============
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

// ============ HEALTH ============
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'express-api',
    time: new Date().toISOString(),
  });
});

// ============ SWAGGER ============
app.get('/api/openapi.json', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.json(openapiSpecification);
});

app.use(
  '/api/docs',
  swaggerUi.serve,
  swaggerUi.setup(openapiSpecification, {
    swaggerOptions: { persistAuthorization: true },
    customSiteTitle: 'Tekna ERP API Documentation',
  })
);

// ============ AUTH INTERNAL ============
app.use('/api', internalAuth);

// ============ ROUTES ============
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/users', usersRouter);
app.use('/api/v1/services', servicesRouter);
app.use('/api/v1/orders', ordersRouter);
app.use('/api/v1/roles', rolesRouter);
app.use('/api/v1/dashboard', dashboardRouter);
app.use('/api/v1/service-categories', categoriesRouter);
app.use('/api/v1/teams', teamsRouter);
app.use('/api/v1/team-members', teamMembersRouter);
app.use('/api/v1/customers', customersRouter);
app.use('/api/v1/invoices', invoicesRouter);
app.use('/api/v1/payments', invoicesRouter);
app.use('/api/v1/assignments', assignmentsRouter);
app.use('/api/v1/orders/:orderId/assignments', orderAssignmentsRouter);
app.use('/api/v1/progress', progressRouter);
app.use('/api/v1/schedules', schedulesRouter);
app.use('/api/v1/orders/:orderId/progress', orderProgressRouter);
app.use('/api/v1/jobs', jobsRouter);
app.use('/api/v1/maintenances', maintenancesRouter);
app.use('/api/v1/audit-logs', auditLogsRouter);
app.use('/api/v1/developer/dashboard', developerDashboardRouter);
app.use('/api/v1/developer/tasks', developerTasksRouter);
app.use('/api/v1/developer/maintenance', developerMaintenanceRouter);

// ============ 404 ============
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan' });
});

// ============ ERROR HANDLER ============
app.use(errorHandler);

// ============ START ============
app.listen(PORT, () => {
  console.log(`✅ Express API jalan di http://localhost:${PORT}`);
  console.log(`   Health: http://localhost:${PORT}/health`);
});
</file>

<file path="backend-express/src/routes/orders.js">
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

import { generateOrderNumber, generateInvoiceNumber } from '../lib/orderHelpers.js';
import { createAuditLog } from '../lib/auditHelper.js';

export const ordersRouter = Router();

// ============ OPTIONS ============
ordersRouter.get('/options/customers', async (_req, res, next) => {
  try {
    const data = await prisma.customers.findMany({
      where: { deleted_at: null },
      select: {
        id: true, 
        name: true, 
        address: true,
        sales_id: true,
        sales_user: { select: { id: true, name: true, email: true } },
        customer_pics: {
          where: { deleted_at: null, is_active: true },
          select: { id: true, name: true, email: true }
        }
      },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

ordersRouter.get('/options/services', async (_req, res, next) => {
  try {
    const data = await prisma.services.findMany({
      where: { deleted_at: null, status: 'active' },
      select: { id: true, name: true, default_price: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

ordersRouter.get('/options/sales', async (_req, res, next) => {
  try {
    const data = await prisma.users.findMany({
      where: { deleted_at: null, status: 'active', roles: { name: { in: ['CS', 'Customer Service', 'cs'] } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

ordersRouter.get('/options/teams', async (_req, res, next) => {
  try {
    const data = await prisma.teams.findMany({
      where: { deleted_at: null, status: 'active' },
      select: {
        id: true, name: true,
        team_members: {
          select: {
            id: true,
            users: {
              select: {
                id: true, name: true,
                user_jobs: { include: { jobs: { select: { id: true, name: true } } } }
              }
            }
          }
        }
      },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// ============ GET LIST ============
ordersRouter.get('/', async (_req, res, next) => {
  try {
    const orders = await prisma.orders.findMany({
      where: { deleted_at: null },
      orderBy: { created_at: 'desc' },
      include: {
        customers: { select: { id: true, name: true } },
        teams: { select: { id: true, name: true } },
      },
    });
    res.json({ success: true, data: orders });
  } catch (err) { next(err); }
});

// ============ GET DETAIL ============
ordersRouter.get('/:id', async (req, res, next) => {
  try {
    const order = await prisma.orders.findFirst({
      where: { id: BigInt(req.params.id), deleted_at: null },
      include: {
        customers: true,
        customer_pics: true,
        sales_user: true,
        teams: true,
        order_services: true,
        invoices: true,
        order_assignments: {
          include: {
            team_members: { include: { users: true } },
            jobs: true,
            progress_order: {
              orderBy: { created_at: 'desc' },
            },
          },
          orderBy: { phase_order: 'asc' },
        },
      },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order tidak ditemukan' });
    res.json({ success: true, data: order });
  } catch (err) { next(err); }
});

// ============ CREATE ORDER + AUTO INVOICE ============
const createSchema = z.object({
  name: z.string().min(1, 'Nama order wajib diisi'),
  customer_id: z.coerce.number().int().positive(),
  pic_id: z.coerce.number().int().positive().optional().nullable(),
  sales_id: z.coerce.number().int().positive().optional().nullable(),
  team_id: z.coerce.number().int().positive().optional().nullable(),

  services: z.array(z.object({
    service_id: z.coerce.number().int().positive(),
    price_deal: z.coerce.number().min(0),
    quantity: z.coerce.number().int().min(1).default(1)
  })).min(1, 'Minimal pilih 1 layanan'),

  discount_type: z.enum(['fixed', 'percent']).default('fixed'),
  discount: z.coerce.number().min(0).default(0),
  tax_rate: z.coerce.number().min(0).default(0),
  start_date_project: z.string().optional().nullable(),
  end_date_project: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  assignments: z.array(z.object({
    team_member_id: z.coerce.number().int().positive(),
    job_id: z.coerce.number().int().positive(),
    is_lead: z.boolean().optional().default(false),
    phase_order: z.coerce.number().int().min(1).default(1),
    start_date: z.string().optional().nullable(),
    end_date: z.string().optional().nullable(),
  })).optional()
});

ordersRouter.post('/', async (req, res, next) => {
  try {
    console.log("=== PAYLOAD MASUK ===");
    console.log("Services:", req.body.services);
    console.log("Assignments:", req.body.assignments);
    console.log("=====================");

    if (!req.body.services && req.body.service_id) {
      req.body.services = [{
        service_id: req.body.service_id,
        price_deal: req.body.price_deal ?? 0,
        quantity: req.body.quantity ?? 1
      }];
    }

    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) return res.status(422).json({ success: false, message: 'Validasi gagal', errors: parsed.error.flatten().fieldErrors });

    const {
      name, customer_id, pic_id, sales_id, team_id, services,
      discount_type, discount, tax_rate,
      start_date_project, end_date_project, notes, assignments
    } = parsed.data;

    if (team_id && (!assignments || assignments.length === 0)) {
      return res.status(422).json({ success: false, message: 'Harap pilih minimal satu anggota tim yang ditugaskan untuk proyek ini.' });
    }

    const customer = await prisma.customers.findFirst({ where: { id: BigInt(customer_id), deleted_at: null } });
    if (!customer) return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });

    const pic = pic_id ? await prisma.customer_pics.findFirst({ where: { id: BigInt(pic_id) } }) : null;

    let subtotal = 0;
    const servicesData = [];

    for (const s of services) {
      const service = await prisma.services.findFirst({
        where: { id: BigInt(s.service_id), deleted_at: null },
        include: { service_categories: true }
      });
      if (!service) throw new Error(`Service dengan ID ${s.service_id} tidak ditemukan`);

      const price = Number(s.price_deal ?? service.default_price);
      const sSubtotal = price * s.quantity;
      subtotal += sSubtotal;

      servicesData.push({
        service_id: service.id,
        service_name_snapshot: service.name,
        category_name_snapshot: service.service_categories?.name || null,
        price_deal: price,
        quantity: s.quantity,
        subtotal: sSubtotal
      });
    }

    const discountAmount = discount_type === 'percent' ? (subtotal * discount) / 100 : discount;
    const taxAmount = ((subtotal - discountAmount) * tax_rate) / 100;
    const grandTotal = subtotal - discountAmount + taxAmount;

    const order = await prisma.$transaction(async (tx) => {
      const orderNum = await generateOrderNumber(tx);

      const newOrder = await tx.orders.create({
        data: {
          order_number: orderNum,
          name,
          customer_id: BigInt(customer_id),
          pic_id: pic ? pic.id : null,
          sales_id: sales_id ? BigInt(sales_id) : null,
          team_id: team_id ? BigInt(team_id) : null,
          customer_name_snapshot: customer.name,
          customer_address_snapshot: customer.address,
          pic_name_snapshot: pic?.name || null,
          pic_email_snapshot: pic?.email || null,
          status: 'pending',
          payment_status: 'unpaid',
          subtotal,
          discount_type,
          discount: discountAmount,
          tax_rate,
          tax: taxAmount,
          grand_total: grandTotal,
          start_date_project: start_date_project ? new Date(start_date_project) : null,
          end_date_project: end_date_project ? new Date(end_date_project) : null,
          notes: notes || null,
        },
      });

      for (const sd of servicesData) {
        await tx.order_services.create({
          data: {
            order_id: newOrder.id,
            ...sd,
            is_custom: false,
            status: 'active',
            notes: null,
          },
        });
      }

      if (assignments && assignments.length > 0) {
        for (const a of assignments) {
          const newAssignment = await tx.order_assignments.create({
            data: {
              order_id: newOrder.id,
              team_member_id: BigInt(a.team_member_id),
              job_id: BigInt(a.job_id),
              is_lead: a.is_lead,
              phase_order: a.phase_order || 1,
              start_date: a.start_date ? new Date(a.start_date) : null,
              end_date: a.end_date ? new Date(a.end_date) : null,
              assigned_at: new Date(),
            }
          });

          await tx.progress_order.create({
            data: {
              assignment_id: newAssignment.id,
              title: `Pengerjaan Modul Fase ${a.phase_order || 1}`,
              status: 'pending',
              progress_percentage: 0,
            }
          });
        }
      }

      const invoiceNum = await generateInvoiceNumber(tx);

      await tx.invoices.create({
        data: {
          invoice_number: invoiceNum,
          order_id: newOrder.id,
          customer_id: newOrder.customer_id,
          total_paid: 0,
          status: 'unpaid',
          issued_at: new Date(),
        }
      });

      await tx.order_status_history.create({
        data: {
          order_id: newOrder.id,
          from_status: null,
          to_status: 'pending',
          changed_by: sales_id ? BigInt(sales_id) : null,
          notes: 'Order dibuat & Invoice otomatis diterbitkan',
        },
      });

      return newOrder;
    });

    const userId = req.headers['x-user-id'];
    const detailText = `Menambahkan order baru.
Order Number: ${order.order_number}
Nama Order: ${order.name}
Customer: ${customer.name}${pic ? '\nPIC: ' + pic.name : ''}
Grand Total: Rp ${grandTotal.toLocaleString('id-ID')}`;

    await createAuditLog({
      userId,
      action: 'CREATE',
      entityType: 'Order',
      entityId: order.id,
      module: 'Orders',
      details: detailText,
      data: {
        order_number: order.order_number,
        name: order.name,
        customer: customer.name,
        services_count: servicesData.length,
        grand_total: grandTotal
      },
      req,
    });

    res.status(201).json({ success: true, data: order, message: 'Order berhasil dibuat & Invoice otomatis terbuat' });
  } catch (err) { next(err); }
});

ordersRouter.patch('/:id/status', async (req, res, next) => {
  try {
    const { status } = req.body;
    const validStatuses = ['draft', 'pending', 'in_progress', 'completed', 'cancelled'];

    if (!validStatuses.includes(status)) {
      return res.status(422).json({ success: false, message: 'Status tidak valid' });
    }

    const id = BigInt(req.params.id);
    const existing = await prisma.orders.findFirst({ where: { id, deleted_at: null } });
    if (!existing) return res.status(404).json({ success: false, message: 'Order tidak ditemukan' });

    const updatedOrder = await prisma.orders.update({
      where: { id },
      data: { status },
    });

    await prisma.order_status_history.create({
      data: {
        order_id: id,
        from_status: existing.status,
        to_status: status,
        notes: `Status pengerjaan diubah menjadi ${status}`,
      }
    });

    if (status === 'completed') {
      const existingCentral = await prisma.maintenances.findFirst({
        where: {
          order_id: id,
          title: { contains: 'Pasca Rilis' },
          deleted_at: null,
        },
      });

      if (!existingCentral) {
        const orderData = await prisma.orders.findUnique({ where: { id } });
        await prisma.maintenances.create({
          data: {
            order_id: id,
            title: 'Garansi Sistem Pasca Rilis (Pusat)',
            description: 'Proyek telah disahkan selesai (Completed) dan resmi masuk masa garansi dan pemeliharaan sistem pusat.',
            status: 'scheduled',
            start_datetime: new Date(),
            end_datetime: orderData?.end_date_project
              ? new Date(new Date(orderData.end_date_project).getTime() + 30 * 24 * 60 * 60 * 1000)
              : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          },
        });
      }
    }

    const detailText = `Mengedit status order ${existing.order_number}.
Status: "${existing.status}" → "${status}"`;

    await createAuditLog({
      action: 'UPDATE',
      entityType: 'Order',
      entityId: id,
      module: 'Orders',
      details: detailText,
      data: { order_number: existing.order_number, from: existing.status, to: status },
      req,
    });

    res.json({ success: true, data: updatedOrder, message: 'Status pengerjaan berhasil diupdate' });
  } catch (err) {
    next(err);
  }
});

ordersRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = BigInt(req.params.id);
    const existing = await prisma.orders.findFirst({ where: { id, deleted_at: null } });
    if (!existing) return res.status(404).json({ success: false, message: 'Order tidak ditemukan' });

    await prisma.orders.update({ where: { id }, data: { deleted_at: new Date() } });

    const detailText = `Menghapus order ${existing.order_number}.
Customer: ${existing.customer_name_snapshot || '-'}
Grand Total: Rp ${Number(existing.grand_total || 0).toLocaleString('id-ID')}
Status: ${existing.status}`;

    await createAuditLog({
      action: 'DELETE',
      entityType: 'Order',
      entityId: id,
      module: 'Orders',
      details: detailText,
      data: { order_number: existing.order_number },
      req,
    });

    res.json({ success: true, message: 'Order berhasil dihapus' });
  } catch (err) { next(err); }
});
</file>

<file path="frontend-laravel/routes/web.php">
<?php

use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ProfileController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// Landing Welcome
Route::get('/', function () {
    return Inertia::render('Shared/Welcome');
});

// Portofolio Routes
Route::get('/portofolio', fn() => Inertia::render('Shared/Tekna/Portofolio/index'))->name('portofolio');
Route::get('/portofolio/{slug}', fn($slug) => Inertia::render('Shared/Tekna/Portofolio/show', ['slug' => $slug]))->name('portofolio.show');

// Products Routes
Route::get('/products', fn() => Inertia::render('Shared/Tekna/Products/index'))->name('products');
Route::get('/products/{id}', fn($id) => Inertia::render('Shared/Tekna/Products/show', ['id' => $id]))->name('products.show');

Route::get('/blog', fn() => Inertia::render('Shared/Tekna/Blog/index'))->name('blog');
Route::get('/career', fn() => Inertia::render('Shared/Tekna/Career/index'))->name('career');

Route::middleware(['auth'])->group(function () {
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
});

Route::middleware('auth')->group(function () {
    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');
});

// ========================================
// SUPER ADMIN
// ========================================
Route::middleware(['auth', 'role:super_admin'])->prefix('super-admin')->name('super-admin.')->group(function () {
    Route::get('/users', fn() => Inertia::render('SuperAdmin/Users/Index'))->name('users.index');
    Route::get('/users/{id}', fn($id) => Inertia::render('SuperAdmin/Users/Show', ['userId' => (int) $id]))->name('users.show');

    Route::get('/roles', fn() => Inertia::render('SuperAdmin/Roles/Index'))->name('roles.index');
    Route::get('/roles/{id}', fn($id) => Inertia::render('SuperAdmin/Roles/Show', ['roleId' => (int) $id]))->name('roles.show'); 

    Route::get('/audit-logs', fn() => Inertia::render('SuperAdmin/AuditLogs/Index'))->name('audit-logs.index');
    Route::get('/schedules', fn() => Inertia::render('SuperAdmin/Schedules/Index'))->name('schedules.index');

    Route::get('/customers', fn() => Inertia::render('SuperAdmin/Customers/Index'))->name('customers.index');
    Route::get('/customers/{id}', fn($id) => Inertia::render('SuperAdmin/Customers/Show', ['customerId' => (int) $id]))->name('customers.show');

    Route::get('/orders', fn() => Inertia::render('SuperAdmin/Orders/Index'))->name('orders.index');
    Route::get('/orders/create', fn() => Inertia::render('SuperAdmin/Orders/Create'))->name('orders.create');
    Route::get('/orders/{id}', fn($id) => Inertia::render('SuperAdmin/Orders/Show', ['orderId' => (int) $id]))->name('orders.show'); 

    Route::get('/maintenance', fn() => Inertia::render('SuperAdmin/Maintenance/Index'))->name('maintenance.index');
    Route::get('/maintenance/{id}', fn($id) => Inertia::render('SuperAdmin/Maintenance/Show', ['maintenanceId' => (int) $id]))->name('maintenance.show');

    Route::get('/invoices', fn() => Inertia::render('SuperAdmin/Invoices/Index'))->name('invoices.index');
    Route::get('/invoices/{id}', fn($id) => Inertia::render('SuperAdmin/Invoices/Show', ['invoiceId' => (int) $id]))->name('invoices.show');

    // MASTER DATA
    Route::get('/master-data', fn() => Inertia::render('SuperAdmin/MasterData/Index'))->name('master-data.index');
    Route::get('/master-data/categories', fn() => redirect('/super-admin/master-data?tab=categories'))->name('master-data.categories');
    Route::get('/master-data/categories/{id}', fn($id) => Inertia::render('SuperAdmin/MasterData/Categories/Show', ['categoryId' => (int) $id]))->name('master-data.categories.show');
    Route::get('/master-data/services', fn() => redirect('/super-admin/master-data?tab=services'))->name('master-data.services');
    Route::get('/master-data/services/{id}', fn($id) => Inertia::render('SuperAdmin/MasterData/Services/Show', ['serviceId' => (int) $id]))->name('master-data.services.show');
    Route::get('/master-data/teams', fn() => redirect('/super-admin/master-data?tab=teams'))->name('master-data.teams');
    Route::get('/master-data/teams/{id}', fn($id) => Inertia::render('SuperAdmin/MasterData/Teams/Show', ['teamId' => (int) $id]))->name('master-data.teams.show');
    Route::get('/master-data/jobs', fn() => redirect('/super-admin/master-data?tab=jobs'))->name('master-data.jobs');
    Route::get('/master-data/jobs/{id}', fn($id) => Inertia::render('SuperAdmin/MasterData/Jobs/Show', ['jobId' => (int) $id]))->name('master-data.jobs.show');
});

// ========================================
// ADMIN
// ========================================
Route::middleware(['auth', 'role:admin'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('/master-data', fn() => Inertia::render('Admin/MasterData/Index'))->name('master-data.index');
    Route::get('/services', fn() => redirect('/admin/master-data?tab=services'))->name('services.index');
    Route::get('/master-data/services', fn() => redirect('/admin/master-data?tab=services'))->name('master-data.services');
    Route::get('/master-data/services/{id}', fn($id) => Inertia::render('Admin/MasterData/Services/Show', ['serviceId' => (int) $id]))->name('master-data.services.show');
    Route::get('/teams', fn() => redirect('/admin/master-data?tab=teams'))->name('teams.index');
    Route::get('/master-data/teams', fn() => redirect('/admin/master-data?tab=teams'))->name('master-data.teams');
    Route::get('/master-data/teams/{id}', fn($id) => Inertia::render('Admin/MasterData/Teams/Show', ['teamId' => (int) $id]))->name('master-data.teams.show');

    Route::get('/customers', fn() => Inertia::render('Admin/Customers/Index'))->name('customers.index');
    Route::get('/customers/{id}', fn($id) => Inertia::render('Admin/Customers/Show', ['customerId' => (int) $id]))->name('customers.show');

    Route::get('/orders', fn() => Inertia::render('Admin/Orders/Index'))->name('orders.index');
    Route::get('/orders/create', fn() => Inertia::render('Admin/Orders/Create'))->name('orders.create');
    Route::get('/orders/{id}', fn($id) => Inertia::render('Admin/Orders/Show', ['orderId' => (int) $id]))->name('orders.show');
    
    Route::get('/maintenance', fn() => Inertia::render('Admin/Maintenance/Index'))->name('maintenance.index');
    Route::get('/maintenance/{id}', fn($id) => Inertia::render('Admin/Maintenance/Show', ['maintenanceId' => (int) $id]))->name('maintenance.show');
    Route::get('/schedules', fn() => Inertia::render('Admin/Schedules/Index'))->name('schedules.index');

    Route::get('/invoices', fn() => Inertia::render('Admin/Invoices/Index'))->name('invoices.index');
    Route::get('/invoices/{id}', fn($id) => Inertia::render('Admin/Invoices/Show', ['invoiceId' => (int) $id]))->name('invoices.show');
});

// ========================================
// CS (CUSTOMER SERVICE)
// ========================================
Route::middleware(['auth', 'role:cs,CS'])->prefix('cs')->name('cs.')->group(function () {
    Route::get('/customers', fn() => Inertia::render('CS/Customers/Index'))->name('customers.index');
    Route::get('/customers/{id}', fn($id) => Inertia::render('CS/Customers/Show', ['customerId' => (int) $id]))->name('customers.show');
    Route::get('/orders', fn() => Inertia::render('CS/Orders/Index'))->name('orders.index');
    Route::get('/orders/create', fn() => Inertia::render('CS/Orders/Create'))->name('orders.create');
    Route::get('/orders/{id}', fn($id) => Inertia::render('CS/Orders/Show', ['orderId' => (int) $id]))->name('orders.show');
    Route::get('/invoices', fn() => Inertia::render('CS/Invoices/Index'))->name('invoices.index');
    Route::get('/invoices/{id}', fn($id) => Inertia::render('CS/Invoices/Show', ['invoiceId' => (int) $id]))->name('invoices.show');
});

// DEVELOPER
Route::middleware(['auth'])->group(function () {
    Route::get('/developer/dashboard', fn() => Inertia::render('Developer/Index'))->name('developer.dashboard');
    Route::get('/developer/tasks', fn() => Inertia::render('Developer/Tasks/Index'))->name('developer.tasks');
    Route::get('/developer/schedules', fn() => Inertia::render('Developer/Schedules/Index'))->name('developer.schedules');
    Route::get('/developer/maintenance', fn() => Inertia::render('Developer/Maintenance/Index'))->name('developer.maintenance');
    Route::get('/developer/maintenance/{id}', fn($id) => Inertia::render('Developer/Maintenance/Show', ['maintenanceId' => (string) $id]))->name('developer.maintenance.show');
});

require __DIR__.'/auth.php';
</file>

</files>

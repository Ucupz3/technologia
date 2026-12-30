import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import PaymentTermsEditor, {
  addDaysToDateStr,
  toDateInput,
} from '@/Components/Orders/PaymentTermsEditor';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
  ArrowLeft, RefreshCw, Save, Search, X,
  User, Plus, Trash2, AlertCircle
} from 'lucide-react';

const formatRupiah = (val) => 'Rp ' + Number(val || 0).toLocaleString('id-ID');

function getBasePath() {
  return window.location.pathname.replace(/\/orders.*$/, '');
}

const buildAssignmentsMap = (team, existingAssignments = [], startDateProject = '', endDateProject = '') => {
  if (!team || !team.team_members) return {};
  const existingByMember = new Map(
    existingAssignments.map((a) => [String(a.team_member_id), a])
  );
  const map = {};

  team.team_members.forEach((tm) => {
    const found = existingByMember.get(String(tm.id));
    const userJobs = tm.users?.user_jobs || [];
    const primaryJob = userJobs.find((uj) => uj.is_primary) || userJobs[0];

    if (found) {
      map[tm.id] = {
        team_member_id: tm.id,
        job_id: String(found.job_id || (primaryJob ? primaryJob.job_id : '')),
        is_assigned: true,
        is_lead: Boolean(found.is_lead),
        phase_order: Number(found.phase_order || 1),
        start_date: toDateInput(found.start_date) || startDateProject || '',
        end_date: toDateInput(found.end_date) || endDateProject || '',
      };
    } else {
      map[tm.id] = {
        team_member_id: tm.id,
        job_id: primaryJob ? String(primaryJob.job_id) : '',
        is_assigned: false,
        is_lead: false,
        phase_order: 1,
        start_date: startDateProject || '',
        end_date: endDateProject || '',
      };
    }
  });

  return map;
};

export default function OrderEdit({ orderId }) {
  const { auth } = usePage().props;
  const basePath = getBasePath();
  const isCS = basePath === '/cs';
  const currentUserId = auth?.user?.id ? String(auth.user.id) : '';

  const [options, setOptions] = useState({
    customers: [],
    services: [],
    sales: [],
    teams: [],
  });
  const [orderMeta, setOrderMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [memberSearch, setMemberSearch] = useState('');

  const [form, setForm] = useState({
    name: '',
    customer_id: '',
    pic_id: '',
    sales_id: '',
    team_id: '',
    services: [{ service_id: '', price_deal: '', quantity: 1 }],
    discount_type: 'fixed',
    discount: '',
    tax_rate: '',
    start_date_project: '',
    end_date_project: '',
    terms: [],
    notes: '',
    assignments: {},
  });

  useEffect(() => {
    setLoading(true);
    setError('');
    Promise.all([
      fetch(`/api/v1/orders/${orderId}`).then((r) => r.json()),
      fetch('/api/v1/orders/options/customers').then((r) => r.json()),
      fetch('/api/v1/orders/options/services').then((r) => r.json()),
      fetch('/api/v1/orders/options/sales').then((r) => r.json()),
      fetch('/api/v1/orders/options/teams').then((r) => r.json()),
    ])
      .then(([ordRes, c, s, sa, t]) => {
        if (!ordRes.success || !ordRes.data) {
          setError(ordRes.message || 'Order tidak ditemukan');
          setLoading(false);
          return;
        }

        const ord = ordRes.data;
        const teamsData = t.success ? t.data : [];

        setOptions({
          customers: c.success ? c.data : [],
          services: s.success ? s.data : [],
          sales: sa.success ? sa.data : [],
          teams: teamsData,
        });

        const activeInvoice =
          (ord.invoices || []).find((inv) => !inv.deleted_at) || ord.invoices?.[0] || null;
        setOrderMeta({
          order_number: ord.order_number,
          status: ord.status,
          already_paid: Number(activeInvoice?.total_paid || 0),
        });

        const startDateStr = toDateInput(ord.start_date_project);
        const endDateStr = toDateInput(ord.end_date_project);

        const rawSubtotal = Number(ord.subtotal || 0);
        const rawDiscount = Number(ord.discount || 0);
        const displayDiscount =
          ord.discount_type === 'percent' && rawSubtotal > 0
            ? Math.round((rawDiscount / rawSubtotal) * 10000) / 100
            : rawDiscount;

        const mappedServices =
          ord.order_services && ord.order_services.length > 0
            ? ord.order_services.map((os) => ({
                service_id: os.service_id ? String(os.service_id) : '',
                price_deal: String(Number(os.price_deal || 0)),
                quantity: Number(os.quantity || 1),
              }))
            : [{ service_id: '', price_deal: '', quantity: 1 }];

        const selectedTeam = teamsData.find((tm) => String(tm.id) === String(ord.team_id));
        const mappedAssignments = selectedTeam
          ? buildAssignmentsMap(selectedTeam, ord.order_assignments || [], startDateStr, endDateStr)
          : {};

        const existingTerms = activeInvoice?.invoice_terms || [];
        const fallbackStart =
          toDateInput(activeInvoice?.issued_at) || startDateStr || toDateInput(new Date());
        const fallbackDue =
          toDateInput(activeInvoice?.due_date) || addDaysToDateStr(fallbackStart, 14);

        const mappedTerms =
          existingTerms.length > 0
            ? existingTerms.map((tm, idx) => ({
                id: tm.id,
                term_number: Number(tm.term_number || idx + 1),
                name: tm.name || `Termin ${idx + 1}`,
                percentage:
                  tm.percentage !== null && tm.percentage !== undefined
                    ? Number(tm.percentage)
                    : Number(ord.grand_total) > 0
                    ? Math.round((Number(tm.amount || 0) / Number(ord.grand_total)) * 10000) / 100
                    : 0,
                amount: Number(tm.amount || 0),
                paid_amount: Number(tm.paid_amount || 0),
                status: tm.status || 'unpaid',
                start_date: toDateInput(tm.start_date) || fallbackStart,
                due_date: toDateInput(tm.due_date) || fallbackDue,
                notes: tm.notes || '',
              }))
            : [
                {
                  term_number: 1,
                  name: 'Termin 1 (Lunas 100%)',
                  percentage: 100,
                  amount: Number(ord.grand_total || 0),
                  paid_amount: Number(activeInvoice?.total_paid || 0),
                  status: activeInvoice?.status || 'unpaid',
                  start_date: fallbackStart,
                  due_date: fallbackDue,
                  notes: '',
                },
              ];

        setForm({
          name: ord.name || '',
          customer_id: ord.customer_id ? String(ord.customer_id) : '',
          pic_id: ord.pic_id ? String(ord.pic_id) : '',
          sales_id: isCS ? currentUserId : ord.sales_id ? String(ord.sales_id) : '',
          team_id: ord.team_id ? String(ord.team_id) : '',
          services: mappedServices,
          discount_type: ord.discount_type || 'fixed',
          discount: displayDiscount ? String(displayDiscount) : '',
          tax_rate: Number(ord.tax_rate || 0) ? String(Number(ord.tax_rate)) : '',
          start_date_project: startDateStr,
          end_date_project: endDateStr,
          terms: mappedTerms,
          notes: ord.notes || '',
          assignments: mappedAssignments,
        });

        setLoading(false);
      })
      .catch((e) => {
        setError(e.message || 'Gagal memuat data order');
        setLoading(false);
      });
  }, [orderId, isCS, currentUserId]);

  const subtotal = form.services.reduce((acc, curr) => {
    return acc + (Number(curr.price_deal) || 0) * (Number(curr.quantity) || 1);
  }, 0);

  const discountAmount =
    form.discount_type === 'percent'
      ? (subtotal * (Number(form.discount) || 0)) / 100
      : Number(form.discount) || 0;

  const taxAmount = ((subtotal - discountAmount) * (Number(form.tax_rate) || 0)) / 100;
  const grandTotal = Math.max(subtotal - discountAmount + taxAmount, 0);

  const currentCustomer = options.customers.find((c) => String(c.id) === String(form.customer_id));
  const customerPics = currentCustomer?.customer_pics || [];

  const handleCustomerChange = (val) => {
    const selectedCust = options.customers.find((c) => String(c.id) === String(val));
    setForm((prev) => ({
      ...prev,
      customer_id: val,
      pic_id: '',
      sales_id: isCS
        ? currentUserId || prev.sales_id
        : selectedCust?.sales_id
        ? String(selectedCust.sales_id)
        : prev.sales_id,
    }));
  };

  const handleTeamChange = (val) => {
    const selectedTeam = options.teams.find((t) => String(t.id) === String(val));
    setForm((prev) => ({
      ...prev,
      team_id: val,
      assignments: selectedTeam
        ? buildAssignmentsMap(selectedTeam, [], prev.start_date_project, prev.end_date_project)
        : {},
    }));
  };

  const handleServiceChange = (index, field, value) => {
    const updated = [...form.services];
    if (field === 'service_id') {
      const found = options.services.find((s) => String(s.id) === String(value));
      updated[index] = {
        ...updated[index],
        service_id: value,
        price_deal: found ? String(found.default_price) : updated[index].price_deal,
      };
    } else {
      updated[index] = { ...updated[index], [field]: value };
    }
    setForm({ ...form, services: updated });
  };

  const addServiceRow = () => {
    setForm({
      ...form,
      services: [...form.services, { service_id: '', price_deal: '', quantity: 1 }],
    });
  };

  const removeServiceRow = (index) => {
    if (form.services.length === 1) return;
    setForm({
      ...form,
      services: form.services.filter((_, i) => i !== index),
    });
  };

  const handleAssignmentChange = (teamMemberId, field, value) => {
    setForm((prev) => {
      const nextAssignments = { ...prev.assignments };

      if (field === 'is_lead' && value) {
        Object.keys(nextAssignments).forEach((tmId) => {
          nextAssignments[tmId] = { ...nextAssignments[tmId], is_lead: false };
        });
      }

      const currentAssign = nextAssignments[teamMemberId] || {};
      const updatedAssign = { ...currentAssign, [field]: value };

      if (field === 'is_assigned' && !value) {
        updatedAssign.is_lead = false;
      }

      nextAssignments[teamMemberId] = updatedAssign;
      return { ...prev, assignments: nextAssignments };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = {};
    if (!form.name.trim()) newErrors.name = ['Nama order wajib diisi'];
    if (!form.customer_id) newErrors.customer_id = ['Customer wajib dipilih'];
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    const hasEmptyService = form.services.some((s) => !s.service_id || s.price_deal === '');
    if (hasEmptyService) {
      return alert('Harap lengkapi semua layanan dan harganya.');
    }

    if (orderMeta?.already_paid > 0 && grandTotal < orderMeta.already_paid) {
      return alert(
        `Grand total (${formatRupiah(grandTotal)}) tidak boleh lebih kecil dari nominal yang sudah dibayar (${formatRupiah(orderMeta.already_paid)}).`
      );
    }

    if (!form.terms || form.terms.length === 0) {
      return alert('Minimal harus ada 1 termin pembayaran.');
    }
    let sumTerms = 0;
    for (let i = 0; i < form.terms.length; i++) {
      const t = form.terms[i];
      if (!t.name?.trim()) return alert(`Nama Termin ${i + 1} wajib diisi.`);
      if (!t.start_date || !t.due_date) {
        return alert(`Tanggal mulai dan jatuh tempo wajib diisi pada ${t.name}.`);
      }
      if (t.due_date < t.start_date) {
        return alert(`Jatuh tempo tidak boleh lebih awal dari tanggal mulai pada ${t.name}.`);
      }
      sumTerms += Number(t.amount || 0);
    }
    if (Math.abs(sumTerms - grandTotal) > 1) {
      return alert(
        `Total nominal termin (${formatRupiah(sumTerms)}) harus sama dengan Grand Total (${formatRupiah(grandTotal)}). Klik "Sesuaikan Otomatis" pada bagian termin.`
      );
    }

    const assignmentsArray = Object.values(form.assignments)
      .filter((a) => a.is_assigned && a.job_id)
      .map((a) => ({
        team_member_id: Number(a.team_member_id),
        job_id: Number(a.job_id),
        is_lead: Boolean(a.is_lead),
        phase_order: Number(a.phase_order || 1),
        start_date: a.start_date || null,
        end_date: a.end_date || null,
      }));

    if (form.team_id && assignmentsArray.length === 0) {
      return alert('Pilih minimal satu anggota tim untuk ditugaskan pada proyek ini.');
    }

    setSubmitting(true);
    setErrors({});

    const payload = {
      name: form.name.trim(),
      customer_id: Number(form.customer_id),
      pic_id: form.pic_id ? Number(form.pic_id) : null,
      sales_id: isCS
        ? Number(currentUserId || form.sales_id) || null
        : form.sales_id
        ? Number(form.sales_id)
        : null,
      team_id: form.team_id ? Number(form.team_id) : null,
      services: form.services.map((s) => ({
        service_id: Number(s.service_id),
        price_deal: Number(s.price_deal),
        quantity: Number(s.quantity || 1),
      })),
      discount_type: form.discount_type,
      discount: Number(form.discount) || 0,
      tax_rate: Number(form.tax_rate) || 0,
      start_date_project: form.start_date_project || null,
      end_date_project: form.end_date_project || null,
      terms: form.terms.map((t, idx) => ({
        term_number: idx + 1,
        name: t.name.trim(),
        percentage: t.percentage !== '' && t.percentage !== null ? Number(t.percentage) : null,
        amount: Number(t.amount || 0),
        start_date: t.start_date,
        due_date: t.due_date,
        notes: t.notes || null,
      })),
      notes: form.notes || null,
      assignments: assignmentsArray,
    };

    try {
      const res = await fetch(`/api/v1/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.errors) setErrors(data.errors);
        alert(data.message || 'Gagal memperbarui order');
      } else {
        router.visit(`${basePath}/orders/${orderId}`);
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
        <Head title="Edit Order" />
        <div className="p-8 sm:p-12 text-center text-brand-text-muted">
          <RefreshCw size={24} className="animate-spin mx-auto mb-3 text-brand-accent" />
          <p className="text-xs sm:text-sm">Memuat data order...</p>
        </div>
      </RoleLayout>
    );
  }

  if (error) {
    return (
      <RoleLayout>
        <Head title="Edit Order" />
        <div className="p-6 sm:p-8 text-center">
          <p className="text-red-500 mb-3 text-xs sm:text-sm">{error}</p>
          <Link href={`${basePath}/orders`} className="text-brand-accent underline text-xs sm:text-sm">
            ← Kembali ke Orders
          </Link>
        </div>
      </RoleLayout>
    );
  }

  const currentSelectedTeam = options.teams.find((t) => String(t.id) === String(form.team_id));
  const filteredTeamMembers =
    currentSelectedTeam?.team_members?.filter((tm) => {
      if (!memberSearch) return true;
      const q = memberSearch.toLowerCase();
      return (
        tm.users?.name?.toLowerCase().includes(q) ||
        tm.users?.user_jobs?.some((uj) => uj.jobs?.name?.toLowerCase().includes(q))
      );
    }) || [];

  const isCancelled = orderMeta?.status === 'cancelled';

  return (
    <RoleLayout>
      <Head title={`Edit Order — ${orderMeta?.order_number || ''}`} />

      <div className="mb-4 sm:mb-6">
        <Link
          href={`${basePath}/orders/${orderId}`}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-brand-text-muted hover:text-brand-accent transition mb-6"
        >
          <ArrowLeft size={16} /> Kembali ke Detail Order
        </Link>
        <h1 className="text-xl sm:text-2xl font-bold text-brand-text">
          Edit Order <span className="font-mono text-brand-accent">{orderMeta?.order_number}</span>
        </h1>
        <p className="text-xs sm:text-sm text-brand-text-muted mt-0.5">
          Perubahan layanan, nominal, dan jadwal termin akan otomatis disinkronkan dengan invoice terkait.
        </p>
      </div>

      {isCancelled && (
        <div className="mb-4 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs sm:text-sm flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span>Order berstatus Cancelled tidak dapat diedit.</span>
        </div>
      )}

      {orderMeta?.already_paid > 0 && !isCancelled && (
        <div className="mb-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs sm:text-sm flex items-center gap-2">
          <AlertCircle size={18} className="shrink-0" />
          <span>
            Invoice order ini sudah dibayar sebesar <strong>{formatRupiah(orderMeta.already_paid)}</strong>.
            Grand Total baru tidak boleh kurang dari nominal tersebut.
          </span>
        </div>
      )}

      <div className="bg-brand-secondary rounded-xl border border-brand-border p-4 sm:p-6 w-full shadow-sm">
        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4 sm:space-y-6">
          {/* Nama Order */}
          <div>
            <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
              Nama Order <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              disabled={isCancelled}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={`w-full bg-brand-primary border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 transition-all ${
                errors.name ? 'border-red-500' : 'border-brand-border focus:border-brand-accent'
              }`}
            />
            {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name[0]}</p>}
          </div>

          {/* Customer & PIC */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Customer <span className="text-red-500">*</span>
              </label>
              <select
                disabled={isCancelled}
                value={form.customer_id}
                onChange={(e) => handleCustomerChange(e.target.value)}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
              >
                <option value="">Pilih Customer</option>
                {options.customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                PIC Customer
              </label>
              <select
                disabled={isCancelled || !form.customer_id}
                value={form.pic_id}
                onChange={(e) => setForm({ ...form, pic_id: e.target.value })}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent disabled:opacity-50"
              >
                <option value="">Pilih PIC</option>
                {customerPics.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* CS & Tim */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Customer Service
              </label>
              <select
                disabled={isCancelled || isCS}
                value={form.sales_id}
                onChange={(e) => setForm({ ...form, sales_id: e.target.value })}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {!isCS && <option value="">Pilih Customer Service</option>}
                {options.sales.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Tim Pengerjaan
              </label>
              <select
                disabled={isCancelled}
                value={form.team_id}
                onChange={(e) => handleTeamChange(e.target.value)}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent"
              >
                <option value="">Pilih Tim</option>
                {options.teams.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Daftar Layanan */}
          <div className="pt-4 border-t border-brand-border">
            <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
              <label className="block text-xs sm:text-sm font-bold text-brand-text uppercase tracking-wider">
                Daftar Layanan
              </label>
              <button
                type="button"
                disabled={isCancelled}
                onClick={addServiceRow}
                className="text-xs bg-brand-primary border border-brand-border hover:bg-brand-muted hover:text-brand-accent px-3 py-1.5 sm:py-2 rounded-xl flex items-center gap-1.5 transition font-semibold shadow-sm shrink-0 disabled:opacity-50"
              >
                <Plus size={14} /> Tambah Layanan
              </button>
            </div>

            <div className="space-y-3 sm:space-y-4">
              {form.services.map((svc, index) => (
                <div
                  key={index}
                  className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-end bg-brand-primary/30 p-3.5 sm:p-4 rounded-xl border border-brand-border/60"
                >
                  <div className="flex-1 w-full">
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                      Layanan / Service *
                    </label>
                    <select
                      disabled={isCancelled}
                      value={svc.service_id}
                      onChange={(e) => handleServiceChange(index, 'service_id', e.target.value)}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                      required
                    >
                      <option value="">Pilih Layanan</option>
                      {options.services.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="w-full sm:w-24">
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                      Qty *
                    </label>
                    <input
                      type="number"
                      min="1"
                      disabled={isCancelled}
                      value={svc.quantity}
                      onChange={(e) => handleServiceChange(index, 'quantity', e.target.value)}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                      required
                    />
                  </div>

                  <div className="w-full sm:w-56">
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                      Harga Deal (Rp) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={isCancelled}
                      value={svc.price_deal}
                      onChange={(e) => handleServiceChange(index, 'price_deal', e.target.value)}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                      required
                    />
                  </div>

                  <div className="flex justify-end sm:block">
                    <button
                      type="button"
                      onClick={() => removeServiceRow(index)}
                      disabled={isCancelled || form.services.length === 1}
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

          {/* Diskon & Pajak */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 bg-brand-primary/20 p-4 sm:p-5 rounded-xl border border-brand-border">
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Tipe Diskon
              </label>
              <select
                disabled={isCancelled}
                value={form.discount_type}
                onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
              >
                <option value="fixed">Nominal (Rp)</option>
                <option value="percent">Persen (%)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Nilai Diskon
              </label>
              <input
                type="number"
                min="0"
                step="any"
                disabled={isCancelled}
                value={form.discount}
                onChange={(e) => setForm({ ...form, discount: e.target.value })}
                placeholder="0"
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Pajak / PPN (%)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                disabled={isCancelled}
                value={form.tax_rate}
                onChange={(e) => setForm({ ...form, tax_rate: e.target.value })}
                placeholder="0"
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
              />
            </div>
          </div>

          {/* Tanggal Proyek */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Mulai Proyek
              </label>
              <input
                type="date"
                disabled={isCancelled}
                value={form.start_date_project}
                onChange={(e) => setForm({ ...form, start_date_project: e.target.value })}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Selesai Proyek
              </label>
              <input
                type="date"
                disabled={isCancelled}
                value={form.end_date_project}
                min={form.start_date_project || undefined}
                onChange={(e) => setForm({ ...form, end_date_project: e.target.value })}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
              />
            </div>
          </div>

          {/* Pembagian Termin Pembayaran */}
          <div className="pt-4 border-t border-brand-border">
            <PaymentTermsEditor
              terms={form.terms}
              onChange={(nextTerms) => setForm((prev) => ({ ...prev, terms: nextTerms }))}
              grandTotal={grandTotal}
              defaultStartDate={form.start_date_project || toDateInput(new Date())}
              disabled={isCancelled}
            />
          </div>

          {/* Penugasan Tim */}
          {form.team_id && Object.keys(form.assignments).length > 0 && (
            <div className="pt-4 border-t border-brand-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest">
                    Atur Posisi & Fase Anggota Tim
                  </label>
                  <p className="text-xs text-brand-text-muted mt-0.5">
                    Progress developer yang tetap ditugaskan tidak akan terhapus saat disimpan.
                  </p>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-text-muted" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Cari anggota tim..."
                    className="w-full pl-8 pr-7 py-1.5 bg-brand-primary border border-brand-border rounded-xl text-xs text-brand-text focus:outline-none focus:ring-1 focus:ring-brand-accent"
                  />
                  {memberSearch && (
                    <button
                      type="button"
                      onClick={() => setMemberSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-brand-text-muted p-0.5"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                {filteredTeamMembers.map((tm) => {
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
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            disabled={isCancelled}
                            checked={isAssigned}
                            onChange={(e) => handleAssignmentChange(tm.id, 'is_assigned', e.target.checked)}
                            className="w-4 h-4 rounded border-brand-border text-brand-accent"
                          />
                          <span className="text-xs sm:text-sm font-semibold text-brand-text flex items-center gap-1.5">
                            <User size={14} className="text-brand-accent" />
                            {tm.users?.name}
                          </span>
                        </label>

                        {isAssigned && (
                          <label className="flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              disabled={isCancelled}
                              checked={assign.is_lead || false}
                              onChange={(e) => handleAssignmentChange(tm.id, 'is_lead', e.target.checked)}
                              className="w-4 h-4 rounded border-brand-border text-amber-500"
                            />
                            <span className="text-xs font-semibold text-brand-text-muted">Lead Tim</span>
                          </label>
                        )}
                      </div>

                      {isAssigned && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                          <div>
                            <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                              Posisi / Job *
                            </label>
                            <select
                              disabled={isCancelled || userJobs.length === 0}
                              value={assign.job_id || ''}
                              onChange={(e) => handleAssignmentChange(tm.id, 'job_id', e.target.value)}
                              className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                            >
                              <option value="">— Pilih Job —</option>
                              {userJobs.map((uj) => (
                                <option key={uj.job_id} value={uj.job_id}>{uj.jobs?.name}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                              Urutan Pengerjaan
                            </label>
                            <select
                              disabled={isCancelled}
                              value={assign.phase_order || 1}
                              onChange={(e) => handleAssignmentChange(tm.id, 'phase_order', Number(e.target.value))}
                              className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                            >
                              <option value={1}>Fase 1</option>
                              <option value={2}>Fase 2</option>
                              <option value={3}>Fase 3</option>
                              <option value={4}>Fase 4</option>
                              <option value={5}>Fase 5</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                                Tgl Mulai
                              </label>
                              <input
                                type="date"
                                disabled={isCancelled}
                                value={assign.start_date || ''}
                                onChange={(e) => handleAssignmentChange(tm.id, 'start_date', e.target.value)}
                                className="w-full bg-brand-primary border border-brand-border rounded-xl px-2.5 py-2 text-xs text-brand-text"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-brand-text-muted uppercase tracking-wider mb-1.5">
                                Deadline
                              </label>
                              <input
                                type="date"
                                disabled={isCancelled}
                                value={assign.end_date || ''}
                                onChange={(e) => handleAssignmentChange(tm.id, 'end_date', e.target.value)}
                                className="w-full bg-brand-primary border border-brand-border rounded-xl px-2.5 py-2 text-xs text-brand-text"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Catatan & Ringkasan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-4 sm:pt-6 border-t border-brand-border">
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Catatan
              </label>
              <textarea
                rows={4}
                disabled={isCancelled}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Catatan..."
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 resize-none"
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

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 pt-4 sm:pt-6 border-t border-brand-border">
            <Link
              href={`${basePath}/orders/${orderId}`}
              className="w-full sm:w-auto text-center bg-brand-muted text-brand-text px-6 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={submitting || isCancelled}
              className="w-full sm:w-auto justify-center bg-brand-accent text-brand-primary px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition disabled:opacity-50 shadow-sm"
            >
              {submitting ? <RefreshCw size={16} className="animate-spin" /> : <Save size={16} />}
              {submitting ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </RoleLayout>
  );
}
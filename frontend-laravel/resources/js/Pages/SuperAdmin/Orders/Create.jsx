import { useEffect, useState } from 'react';
import RoleLayout from '@/Layouts/RoleLayout';
import PaymentTermsEditor, {
  buildPresetTerms,
  recalcTermsForGrandTotal,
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

const getRequiredJobKeywords = (svcNames) => {
  if (!svcNames || svcNames.length === 0) return [];
  const text = svcNames.join(' ').toLowerCase();
  const keywords = [];

  if (text.includes('ui/ux') || text.includes('ui') || text.includes('ux')) {
    keywords.push('ui/ux', 'ui', 'ux');
  }
  if (
    text.includes('logo') ||
    text.includes('branding') ||
    text.includes('grafis') ||
    text.includes('graphic')
  ) {
    keywords.push('graphic', 'grafis', 'desain', 'designer', 'logo');
  }
  if (
    text.includes('website') ||
    text.includes('web') ||
    text.includes('landing') ||
    text.includes('company profile') ||
    text.includes('commerce')
  ) {
    keywords.push('frontend', 'backend', 'full-stack', 'web');
  }
  if (
    text.includes('aplikasi') ||
    text.includes('android') ||
    text.includes('ios') ||
    text.includes('mobile')
  ) {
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

  const hasPrimaryMatch =
    keywords.length > 0 &&
    team.team_members.some((tm) => {
      const primary =
        tm.users?.user_jobs?.find((uj) => uj.is_primary) || tm.users?.user_jobs?.[0];
      return primary && keywords.some((k) => (primary.jobs?.name || '').toLowerCase().includes(k));
    });

  team.team_members.forEach((tm) => {
    const userJobs = tm.users?.user_jobs || [];
    const primaryJob = userJobs.find((uj) => uj.is_primary) || userJobs[0];
    const primaryMatches =
      primaryJob && keywords.some((k) => (primaryJob.jobs?.name || '').toLowerCase().includes(k));
    const secondaryMatch = userJobs.find((uj) =>
      keywords.some((k) => (uj.jobs?.name || '').toLowerCase().includes(k))
    );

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
        chosenJobId = secondaryMatch
          ? String(secondaryMatch.job_id)
          : primaryJob
          ? String(primaryJob.job_id)
          : '';
      }
    }

    assignments[tm.id] = {
      team_member_id: tm.id,
      job_id: chosenJobId,
      is_assigned: isAssigned,
      is_lead: false,
      phase_order: 1,
      start_date: startDateProject || '',
      end_date: endDateProject || '',
    };
  });

  return assignments;
};

export default function OrderCreate() {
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
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [memberSearch, setMemberSearch] = useState('');

  const [form, setForm] = useState({
    name: '',
    customer_id: '',
    pic_id: '',
    sales_id: isCS ? currentUserId : '',
    team_id: '',
    services: [{ service_id: '', price_deal: '', quantity: 1 }],
    discount_type: 'fixed',
    discount: '',
    tax_rate: '',
    start_date_project: '',
    end_date_project: '',
    terms: buildPresetTerms('2', 0, toDateInput(new Date())),
    notes: '',
    assignments: {},
  });

  useEffect(() => {
    Promise.all([
      fetch('/api/v1/orders/options/customers').then((r) => r.json()),
      fetch('/api/v1/orders/options/services').then((r) => r.json()),
      fetch('/api/v1/orders/options/sales').then((r) => r.json()),
      fetch('/api/v1/orders/options/teams').then((r) => r.json()),
    ])
      .then(([c, s, sa, t]) => {
        const salesList = sa.success ? sa.data : [];
        setOptions({
          customers: c.success ? c.data : [],
          services: s.success ? s.data : [],
          sales: salesList,
          teams: t.success ? t.data : [],
        });
        if (isCS) {
          const selfSalesId = currentUserId || (salesList[0]?.id ? String(salesList[0].id) : '');
          setForm((prev) => ({ ...prev, sales_id: selfSalesId }));
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [isCS, currentUserId]);

  const subtotal = form.services.reduce((acc, curr) => {
    return acc + (Number(curr.price_deal) || 0) * (Number(curr.quantity) || 1);
  }, 0);

  const discountAmount =
    form.discount_type === 'percent'
      ? (subtotal * (Number(form.discount) || 0)) / 100
      : Number(form.discount) || 0;

  const taxAmount = ((subtotal - discountAmount) * (Number(form.tax_rate) || 0)) / 100;
  const grandTotal = Math.max(subtotal - discountAmount + taxAmount, 0);

  // Sinkronkan nominal termin otomatis saat grandTotal berubah
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      terms: recalcTermsForGrandTotal(prev.terms, grandTotal),
    }));
  }, [grandTotal]);

  const handleCustomerChange = (val) => {
    const selectedCust = options.customers.find((c) => String(c.id) === String(val));
    const assignedSalesId = isCS
      ? currentUserId || form.sales_id
      : selectedCust?.sales_id || selectedCust?.customer_service_id || '';

    setForm((prev) => ({
      ...prev,
      customer_id: val,
      pic_id: '',
      sales_id: assignedSalesId ? String(assignedSalesId) : '',
    }));
  };

  const handleProjectDateChange = (field, value) => {
    setForm((prev) => {
      const nextAssignments = { ...prev.assignments };

      Object.keys(nextAssignments).forEach((tmId) => {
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
        assignments: nextAssignments,
      };
    });
  };

  const currentCustomer = options.customers.find(
    (c) => String(c.id) === String(form.customer_id)
  );
  const customerPics = currentCustomer?.customer_pics || [];

  const getServiceNamesFromList = (serviceRows) => {
    return serviceRows
      .map((s) => options.services.find((opt) => String(opt.id) === String(s.service_id))?.name)
      .filter(Boolean);
  };

  const handleServiceChange = (index, field, value) => {
    const newServices = [...form.services];

    if (field === 'service_id') {
      const selectedService = options.services.find((s) => String(s.id) === String(value));
      newServices[index] = {
        ...newServices[index],
        service_id: value,
        price_deal: selectedService ? selectedService.default_price : '',
      };
    } else {
      newServices[index] = { ...newServices[index], [field]: value };
    }

    const svcNames = getServiceNamesFromList(newServices);
    const newKeywords = getRequiredJobKeywords(svcNames);

    setForm((prev) => {
      let nextTeamId = prev.team_id;
      let nextAssignments = prev.assignments;

      if (nextTeamId) {
        const currentTeam = options.teams.find((t) => String(t.id) === String(nextTeamId));
        const memberJobs =
          currentTeam?.team_members?.flatMap(
            (tm) => tm.users?.user_jobs?.map((uj) => uj.jobs?.name) || []
          ) || [];
        const isTeamValid =
          newKeywords.length === 0 ||
          memberJobs.some((jn) => newKeywords.some((k) => jn.toLowerCase().includes(k)));

        if (!isTeamValid) {
          nextTeamId = '';
          nextAssignments = {};
        } else if (currentTeam) {
          nextAssignments = computeDefaultAssignments(
            currentTeam,
            newKeywords,
            prev.start_date_project,
            prev.end_date_project
          );
        }
      }

      return {
        ...prev,
        services: newServices,
        team_id: nextTeamId,
        assignments: nextAssignments,
      };
    });
  };

  const addServiceRow = () => {
    setForm({
      ...form,
      services: [...form.services, { service_id: '', price_deal: '', quantity: 1 }],
    });
  };

  const removeServiceRow = (index) => {
    if (form.services.length === 1) return;
    const newServices = form.services.filter((_, i) => i !== index);
    const svcNames = getServiceNamesFromList(newServices);
    const newKeywords = getRequiredJobKeywords(svcNames);

    setForm((prev) => {
      let nextTeamId = prev.team_id;
      let nextAssignments = prev.assignments;

      if (nextTeamId) {
        const currentTeam = options.teams.find((t) => String(t.id) === String(nextTeamId));
        const memberJobs =
          currentTeam?.team_members?.flatMap(
            (tm) => tm.users?.user_jobs?.map((uj) => uj.jobs?.name) || []
          ) || [];
        const isTeamValid =
          newKeywords.length === 0 ||
          memberJobs.some((jn) => newKeywords.some((k) => jn.toLowerCase().includes(k)));

        if (!isTeamValid) {
          nextTeamId = '';
          nextAssignments = {};
        } else if (currentTeam) {
          nextAssignments = computeDefaultAssignments(
            currentTeam,
            newKeywords,
            prev.start_date_project,
            prev.end_date_project
          );
        }
      }

      return {
        ...prev,
        services: newServices,
        team_id: nextTeamId,
        assignments: nextAssignments,
      };
    });
  };

  const currentSvcNames = getServiceNamesFromList(form.services);
  const requiredKeywords = getRequiredJobKeywords(currentSvcNames);

  const teamOptions = options.teams.map((t) => {
    const memberJobs =
      t.team_members?.flatMap((tm) => tm.users?.user_jobs?.map((uj) => uj.jobs?.name) || []) || [];
    const hasMatch =
      requiredKeywords.length === 0 ||
      memberJobs.some((jn) => requiredKeywords.some((k) => jn.toLowerCase().includes(k)));

    return {
      id: t.id,
      name: t.name,
      disabled: requiredKeywords.length > 0 && !hasMatch,
      statusTag:
        requiredKeywords.length > 0 ? (hasMatch ? ' (Cocok)' : ' (Keahlian Tidak Ada)') : '',
    };
  });

  const handleTeamChange = (val) => {
    setForm((prev) => {
      const selectedTeam = options.teams.find((t) => String(t.id) === String(val));
      const svcNames = getServiceNamesFromList(prev.services);
      const keywords = getRequiredJobKeywords(svcNames);

      return {
        ...prev,
        team_id: val,
        assignments: selectedTeam
          ? computeDefaultAssignments(
              selectedTeam,
              keywords,
              prev.start_date_project,
              prev.end_date_project
            )
          : {},
      };
    });
  };

  const handleAssignmentChange = (teamMemberId, field, value) => {
    setForm((prev) => {
      const nextAssignments = { ...prev.assignments };

      if (field === 'is_lead' && value) {
        Object.keys(nextAssignments).forEach((tmId) => {
          nextAssignments[tmId] = {
            ...nextAssignments[tmId],
            is_lead: false,
          };
        });
      }

      const currentAssign = nextAssignments[teamMemberId] || {};
      const updatedAssign = { ...currentAssign, [field]: value };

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
        assignments: nextAssignments,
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

    const hasEmptyService = form.services.some((s) => !s.service_id || s.price_deal === '');
    if (hasEmptyService) return alert('Harap lengkapi semua layanan dan harganya.');

    // Validasi Termin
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
      alert('Pilih minimal satu anggota tim untuk ditugaskan pada proyek ini.');
      return;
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
      const res = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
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

  const currentSelectedTeam = options.teams.find((t) => String(t.id) === String(form.team_id));
  const filteredTeamMembers =
    currentSelectedTeam?.team_members?.filter((tm) => {
      if (!memberSearch) return true;
      const q = memberSearch.toLowerCase();
      const nameMatch = tm.users?.name?.toLowerCase().includes(q);
      const jobsMatch = tm.users?.user_jobs?.some((uj) =>
        uj.jobs?.name?.toLowerCase().includes(q)
      );
      return nameMatch || jobsMatch;
    }) || [];

  return (
    <RoleLayout>
      <Head title="Buat Order Baru" />

      <div className="mb-4 sm:mb-6">
        <Link
          href={`${basePath}/orders`}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-brand-text-muted hover:text-brand-accent transition mb-6"
        >
          <ArrowLeft size={16} /> Kembali ke Orders
        </Link>
        <h1 className="text-xl sm:text-2xl font-bold text-brand-text">Buat Order Baru</h1>
        <p className="text-xs sm:text-sm text-brand-text-muted mt-0.5">
          Invoice beserta jadwal termin pembayaran akan otomatis dibuat setelah order tersimpan.
        </p>
      </div>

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
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Customer <span className="text-red-500">*</span>
              </label>
              <select
                value={form.customer_id}
                onChange={(e) => handleCustomerChange(e.target.value)}
                className={`w-full bg-brand-primary border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 transition-all ${
                  errors.customer_id
                    ? 'border-red-500'
                    : 'border-brand-border focus:border-brand-accent'
                }`}
              >
                <option value="">
                  {options.customers.length === 0 && isCS
                    ? 'Belum ada customer yang Anda tangani'
                    : 'Pilih Customer'}
                </option>
                {options.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {errors.customer_id && (
                <p className="text-xs text-red-500 mt-1">{errors.customer_id[0]}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                PIC Customer
              </label>
              <select
                value={form.pic_id}
                onChange={(e) => setForm({ ...form, pic_id: e.target.value })}
                disabled={!form.customer_id}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <option value="">Pilih PIC</option>
                {customerPics.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Customer Service & Tim Pengerjaan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Customer Service
              </label>
              <select
                value={form.sales_id}
                disabled={isCS}
                onChange={(e) => setForm({ ...form, sales_id: e.target.value })}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {!isCS && <option value="">Pilih Customer Service</option>}
                {options.sales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Tim Pengerjaan
              </label>
              <select
                value={form.team_id}
                onChange={(e) => handleTeamChange(e.target.value)}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
              >
                <option value="">Pilih Tim</option>
                {teamOptions.map((t) => (
                  <option key={t.id} value={t.id} disabled={t.disabled}>
                    {t.name}
                    {t.statusTag}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Daftar Layanan */}
          <div className="pt-4 border-t border-brand-border">
            <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
              <label className="block text-xs sm:text-sm font-bold text-brand-text uppercase sm:normal-case tracking-wider sm:tracking-normal">
                Daftar Layanan
              </label>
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
                <div
                  key={index}
                  className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-end bg-brand-primary/30 p-3.5 sm:p-4 rounded-xl border border-brand-border/60"
                >
                  <div className="flex-1 w-full">
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                      Layanan / Service <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={svc.service_id}
                      onChange={(e) => handleServiceChange(index, 'service_id', e.target.value)}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
                      required
                    >
                      <option value="">Pilih Layanan</option>
                      {options.services.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="w-full sm:w-24">
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                      Qty <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={svc.quantity}
                      onChange={(e) => handleServiceChange(index, 'quantity', e.target.value)}
                      className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
                      required
                    />
                  </div>

                  <div className="w-full sm:w-56">
                    <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                      Harga Deal (Rp) <span className="text-red-500">*</span>
                    </label>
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
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Tipe Diskon
              </label>
              <select
                value={form.discount_type}
                onChange={(e) => setForm({ ...form, discount_type: e.target.value })}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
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
                value={form.discount}
                onChange={(e) => setForm({ ...form, discount: e.target.value })}
                placeholder="0"
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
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
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Mulai Proyek
              </label>
              <input
                type="date"
                value={form.start_date_project}
                onChange={(e) => handleProjectDateChange('start_date_project', e.target.value)}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Selesai Proyek
              </label>
              <input
                type="date"
                value={form.end_date_project}
                min={form.start_date_project || undefined}
                onChange={(e) => handleProjectDateChange('end_date_project', e.target.value)}
                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3.5 py-2.5 sm:py-3 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 focus:border-brand-accent transition-all"
              />
            </div>
          </div>

          {/* Pembagian Termin Pembayaran (Termin 1, Termin 2, dst. + Dari Tanggal & Jatuh Tempo) */}
          <div className="pt-4 border-t border-brand-border">
            <PaymentTermsEditor
              terms={form.terms}
              onChange={(nextTerms) => setForm((prev) => ({ ...prev, terms: nextTerms }))}
              grandTotal={grandTotal}
              defaultStartDate={form.start_date_project || toDateInput(new Date())}
            />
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
                  <div className="relative w-full sm:w-56">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-text-muted"
                    />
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
                    Ditugaskan:{' '}
                    <span className="font-semibold text-brand-accent">
                      {Object.values(form.assignments).filter((a) => a.is_assigned).length}
                    </span>{' '}
                    dari {Object.keys(form.assignments).length} anggota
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
                                onChange={(e) =>
                                  handleAssignmentChange(tm.id, 'is_assigned', e.target.checked)
                                }
                                className="w-4 h-4 rounded border-brand-border text-brand-accent focus:ring-brand-accent cursor-pointer shrink-0"
                              />
                              <span
                                className={`text-xs sm:text-sm font-semibold flex items-center gap-1.5 ${
                                  isAssigned ? 'text-brand-text' : 'text-brand-text-muted'
                                }`}
                              >
                                <User
                                  size={15}
                                  className={
                                    isAssigned
                                      ? 'text-brand-accent shrink-0'
                                      : 'text-brand-text-muted shrink-0'
                                  }
                                />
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
                                onChange={(e) =>
                                  handleAssignmentChange(tm.id, 'is_lead', e.target.checked)
                                }
                                className="w-4 h-4 rounded border-brand-border text-amber-500 focus:ring-amber-500 cursor-pointer shrink-0"
                              />
                              <span className="text-xs font-semibold text-brand-text-muted">
                                Lead Tim
                              </span>
                            </label>
                          )}
                        </div>

                        {isAssigned ? (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                            <div>
                              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                                Posisi / Job <span className="text-red-500">*</span>
                              </label>
                              <select
                                value={assign.job_id || ''}
                                onChange={(e) =>
                                  handleAssignmentChange(tm.id, 'job_id', e.target.value)
                                }
                                disabled={userJobs.length === 0}
                                className="w-full bg-brand-primary border border-brand-border rounded-xl px-3 py-2.5 text-base sm:text-sm text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30 disabled:opacity-50"
                              >
                                <option value="">— Pilih Job —</option>
                                {userJobs.map((uj) => (
                                  <option key={uj.job_id} value={uj.job_id}>
                                    {uj.jobs?.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                                Urutan Pengerjaan
                              </label>
                              <select
                                value={assign.phase_order || 1}
                                onChange={(e) =>
                                  handleAssignmentChange(
                                    tm.id,
                                    'phase_order',
                                    Number(e.target.value)
                                  )
                                }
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
                                  onChange={(e) =>
                                    handleAssignmentChange(tm.id, 'start_date', e.target.value)
                                  }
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
                                  onChange={(e) =>
                                    handleAssignmentChange(tm.id, 'end_date', e.target.value)
                                  }
                                  className="w-full bg-brand-primary border border-brand-border rounded-xl px-2.5 py-2 text-xs text-brand-text focus:outline-none focus:ring-2 focus:ring-brand-accent/30"
                                />
                              </div>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-brand-text-muted italic py-1">
                            Anggota ini tidak diikutsertakan dalam pengerjaan order ini. Centang di atas jika ingin menyertakannya.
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
              <label className="block text-xs font-semibold text-brand-text-muted uppercase tracking-widest mb-1.5">
                Catatan
              </label>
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
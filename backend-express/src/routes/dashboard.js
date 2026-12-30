import { Router } from 'express';
import ExcelJS from 'exceljs';
import { prisma } from '../lib/prisma.js';

export const dashboardRouter = Router();

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const STATUS_LABEL_ID = {
  draft: 'Draft',
  pending: 'Pending',
  in_progress: 'In Progress',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

function getExportCsContext(req) {
  const userRole = String(req.header('X-User-Role') || '').trim().toUpperCase();
  const rawUserId = req.header('X-User-Id');
  const isCS = ['CS', 'CUSTOMER SERVICE', 'CUSTOMER_SERVICE'].includes(userRole);
  const userId = rawUserId && /^\d+$/.test(String(rawUserId)) ? BigInt(rawUserId) : null;
  return { isCS, userId };
}

function getBaseOrderWhere() {
  return {
    deleted_at: null,
    parent_order_id: null,
    NOT: { name: { startsWith: '[Maintenance]' } },
  };
}

function formatDateId(dateVal) {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

async function calculateTotalOutstanding() {
  const unpaidInvoices = await prisma.invoices.findMany({
    where: {
      deleted_at: null,
      status: { in: ['unpaid', 'partial', 'overdue'] },
    },
    select: { order_id: true, total_paid: true },
  });

  const orderIds = [...new Set(unpaidInvoices.map((i) => i.order_id).filter(Boolean))];
  const relatedOrders = orderIds.length
    ? await prisma.orders.findMany({
        where: { id: { in: orderIds }, deleted_at: null },
        select: { id: true, grand_total: true },
      })
    : [];

  const orderTotalMap = Object.fromEntries(
    relatedOrders.map((o) => [String(o.id), Number(o.grand_total || 0)])
  );

  return unpaidInvoices.reduce((acc, inv) => {
    const grandTotal = orderTotalMap[String(inv.order_id)] || 0;
    const paid = Number(inv.total_paid || 0);
    return acc + Math.max(grandTotal - paid, 0);
  }, 0);
}

async function buildRevenueChart30Days() {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setHours(0, 0, 0, 0);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);

  const invoices = await prisma.invoices.findMany({
    where: {
      deleted_at: null,
      status: { in: ['paid', 'partial'] },
      total_paid: { gt: 0 },
      OR: [
        { paid_at: { gte: thirtyDaysAgo } },
        { paid_at: null, updated_at: { gte: thirtyDaysAgo } },
        { paid_at: null, updated_at: null, issued_at: { gte: thirtyDaysAgo } },
      ],
    },
    select: { paid_at: true, updated_at: true, issued_at: true, total_paid: true },
  });

  const dailyMap = {};
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dailyMap[key] = 0;
  }

  invoices.forEach((inv) => {
    const refDate = inv.paid_at || inv.updated_at || inv.issued_at;
    if (!refDate) return;
    const key = new Date(refDate).toISOString().slice(0, 10);
    if (dailyMap[key] !== undefined) {
      dailyMap[key] += Number(inv.total_paid || 0);
    }
  });

  return Object.entries(dailyMap).map(([date, amount]) => ({
    date,
    amount,
  }));
}

async function handleSuperAdminDashboard(_req, res, next) {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const baseOrderWhere = getBaseOrderWhere();

    // ===== STATS =====
    const total_users = await prisma.users.count({
      where: { status: 'active', deleted_at: null },
    });

    const total_orders = await prisma.orders.count({
      where: {
        ...baseOrderWhere,
        created_at: { gte: startOfMonth },
      },
    });

    // Revenue bulan ini dari invoices yang sudah dibayar (paid / partial)
    const revenueAgg = await prisma.invoices.aggregate({
      where: {
        deleted_at: null,
        status: { in: ['paid', 'partial'] },
        total_paid: { gt: 0 },
        OR: [
          { paid_at: { gte: startOfMonth } },
          { paid_at: null, updated_at: { gte: startOfMonth } },
        ],
      },
      _sum: { total_paid: true },
    });
    const total_revenue = Number(revenueAgg._sum.total_paid || 0);

    // Outstanding: total sisa tagihan belum lunas
    const total_outstanding = await calculateTotalOutstanding();

    // ===== REVENUE CHART 30 HARI =====
    const revenue_chart = await buildRevenueChart30Days();

    // ===== ORDER STATUS CHART =====
    const orderGroups = await prisma.orders.groupBy({
      by: ['status'],
      where: baseOrderWhere,
      _count: { _all: true },
    });
    const order_status_chart = orderGroups.map((g) => ({
      status: g.status,
      count: g._count._all,
    }));

    // ===== TOP 5 CUSTOMER SERVICE =====
    const salesGroups = await prisma.orders.groupBy({
      by: ['sales_id'],
      where: { ...baseOrderWhere, sales_id: { not: null } },
      _count: { _all: true },
      _sum: { grand_total: true },
      orderBy: { _sum: { grand_total: 'desc' } },
      take: 5,
    });

    const salesIds = salesGroups.map((g) => g.sales_id).filter(Boolean);
    const salesUsers = salesIds.length
      ? await prisma.users.findMany({
          where: { id: { in: salesIds } },
          select: { id: true, name: true },
        })
      : [];
    const salesMap = Object.fromEntries(salesUsers.map((u) => [String(u.id), u.name]));

    const top_sales = salesGroups.map((g) => ({
      id: g.sales_id,
      name: salesMap[String(g.sales_id)] || 'Unknown',
      order_count: g._count._all,
      total_revenue: Number(g._sum.grand_total || 0),
    }));
    const top_customer_service = top_sales;

    // ===== TOP 5 SERVICES =====
    const serviceGroups = await prisma.order_services.groupBy({
      by: ['service_id'],
      where: { deleted_at: null, service_id: { not: null } },
      _count: { _all: true },
      _sum: { subtotal: true },
      orderBy: { _sum: { subtotal: 'desc' } },
      take: 5,
    });

    const serviceIds = serviceGroups.map((g) => g.service_id).filter(Boolean);
    const servicesList = serviceIds.length
      ? await prisma.services.findMany({
          where: { id: { in: serviceIds } },
          select: { id: true, name: true },
        })
      : [];
    const serviceMap = Object.fromEntries(servicesList.map((s) => [String(s.id), s.name]));

    const top_services = serviceGroups.map((g) => ({
      id: g.service_id,
      name: serviceMap[String(g.service_id)] || 'Unknown',
      order_count: g._count._all,
      total_revenue: Number(g._sum.subtotal || 0),
    }));

    // ===== RECENT AUDIT LOGS =====
    const auditLogs = await prisma.audit_logs.findMany({
      orderBy: { created_at: 'desc' },
      take: 10,
      select: {
        id: true,
        action: true,
        entity_type: true,
        entity_id: true,
        created_at: true,
        user_id: true,
      },
    });

    const userIds = [...new Set(auditLogs.map((l) => l.user_id).filter(Boolean))];
    const userList = userIds.length
      ? await prisma.users.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true },
        })
      : [];
    const userMap = Object.fromEntries(userList.map((u) => [String(u.id), u.name]));

    const recent_audit_logs = auditLogs.map((l) => ({
      id: l.id,
      action: l.action,
      entity_type: l.entity_type,
      entity_id: l.entity_id,
      created_at: l.created_at,
      user_name: userMap[String(l.user_id)] || 'System',
    }));

    res.json({
      success: true,
      data: {
        stats: {
          total_users,
          total_orders,
          total_revenue,
          total_outstanding,
        },
        revenue_chart,
        order_status_chart,
        top_sales,
        top_customer_service,
        top_services,
        recent_audit_logs,
      },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/v1/dashboard & GET /api/v1/dashboard/super-admin
dashboardRouter.get('/', handleSuperAdminDashboard);
dashboardRouter.get('/super-admin', handleSuperAdminDashboard);

// GET /api/v1/dashboard/admin
dashboardRouter.get('/admin', async (_req, res, next) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const baseOrderWhere = getBaseOrderWhere();

    const total_customers = await prisma.customers.count({
      where: { deleted_at: null },
    });

    const total_orders = await prisma.orders.count({
      where: {
        ...baseOrderWhere,
        created_at: { gte: startOfMonth },
      },
    });

    const revenueAgg = await prisma.invoices.aggregate({
      where: {
        deleted_at: null,
        status: { in: ['paid', 'partial'] },
        total_paid: { gt: 0 },
        OR: [
          { paid_at: { gte: startOfMonth } },
          { paid_at: null, updated_at: { gte: startOfMonth } },
        ],
      },
      _sum: { total_paid: true },
    });
    const total_revenue = Number(revenueAgg._sum.total_paid || 0);

    const total_outstanding = await calculateTotalOutstanding();
    const revenue_chart = await buildRevenueChart30Days();

    const orderGroups = await prisma.orders.groupBy({
      by: ['status'],
      where: baseOrderWhere,
      _count: { _all: true },
    });
    const order_status_chart = orderGroups.map((g) => ({
      status: g.status,
      count: g._count._all,
    }));

    const serviceGroups = await prisma.order_services.groupBy({
      by: ['service_id'],
      where: { deleted_at: null, service_id: { not: null } },
      _count: { _all: true },
      _sum: { subtotal: true },
      orderBy: { _sum: { subtotal: 'desc' } },
      take: 5,
    });

    const serviceIds = serviceGroups.map((g) => g.service_id).filter(Boolean);
    const servicesList = serviceIds.length
      ? await prisma.services.findMany({
          where: { id: { in: serviceIds } },
          select: { id: true, name: true },
        })
      : [];
    const serviceMap = Object.fromEntries(servicesList.map((s) => [String(s.id), s.name]));

    const top_services = serviceGroups.map((g) => ({
      id: g.service_id,
      name: serviceMap[String(g.service_id)] || 'Unknown',
      order_count: g._count._all,
      total_revenue: Number(g._sum.subtotal || 0),
    }));

    res.json({
      success: true,
      data: {
        stats: {
          total_customers,
          total_orders,
          total_revenue,
          total_outstanding,
        },
        revenue_chart,
        order_status_chart,
        top_services,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// GET /api/v1/dashboard/export-recap
// Export Laporan Rekapan Projek (.xlsx)
// ============================================================
dashboardRouter.get('/export-recap', async (req, res, next) => {
  try {
    const { isCS, userId } = getExportCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const mode = String(req.query.mode || 'month').toLowerCase() === 'date' ? 'date' : 'month';
    const rawStatus = String(req.query.status || 'all').trim().toLowerCase();
    const validStatuses = ['draft', 'pending', 'in_progress', 'completed', 'cancelled'];
    const statusFilter = validStatuses.includes(rawStatus) ? rawStatus : 'all';

    let rangeStart;
    let rangeEnd;
    let periodLabel = '';
    let fileSuffix = '';

    if (mode === 'date') {
      const startStr = String(req.query.start_date || '').trim();
      const endStr = String(req.query.end_date || '').trim();

      if (!startStr || !endStr) {
        return res.status(400).json({
          success: false,
          message: 'Tanggal mulai dan tanggal akhir wajib diisi.',
        });
      }

      rangeStart = new Date(`${startStr}T00:00:00.000`);
      rangeEnd = new Date(`${endStr}T23:59:59.999`);

      if (Number.isNaN(rangeStart.getTime()) || Number.isNaN(rangeEnd.getTime())) {
        return res.status(400).json({ success: false, message: 'Format tanggal tidak valid.' });
      }
      if (rangeEnd < rangeStart) {
        return res.status(400).json({
          success: false,
          message: 'Tanggal akhir tidak boleh lebih kecil dari tanggal mulai.',
        });
      }

      periodLabel = `${formatDateId(rangeStart)} s/d ${formatDateId(rangeEnd)}`;
      fileSuffix = `${startStr}_sd_${endStr}`;
    } else {
      const nowYear = new Date().getFullYear();
      const year = Number(req.query.year) || nowYear;
      const startMonth = Math.min(Math.max(Number(req.query.start_month) || 1, 1), 12);
      const endMonth = Math.min(Math.max(Number(req.query.end_month) || 12, 1), 12);

      if (endMonth < startMonth) {
        return res.status(400).json({
          success: false,
          message: 'Bulan akhir tidak boleh lebih awal dari bulan mulai.',
        });
      }

      rangeStart = new Date(year, startMonth - 1, 1, 0, 0, 0, 0);
      rangeEnd = new Date(year, endMonth, 0, 23, 59, 59, 999);

      periodLabel =
        startMonth === endMonth
          ? `${MONTH_NAMES_ID[startMonth - 1]} ${year}`
          : `${MONTH_NAMES_ID[startMonth - 1]} - ${MONTH_NAMES_ID[endMonth - 1]} ${year}`;
      fileSuffix = `${year}_B${String(startMonth).padStart(2, '0')}-B${String(endMonth).padStart(2, '0')}`;
    }

    const where = {
      ...getBaseOrderWhere(),
      created_at: { gte: rangeStart, lte: rangeEnd },
    };

    if (statusFilter !== 'all') {
      where.status = statusFilter;
    }

    if (isCS) {
      where.OR = [
        { sales_id: userId },
        { customers: { sales_id: userId } },
      ];
    }

    const orders = await prisma.orders.findMany({
      where,
      include: {
        customers: { select: { name: true } },
        teams: { select: { name: true } },
        sales_user: { select: { name: true } },
      },
      orderBy: { created_at: 'asc' },
    });

    const monthlyMap = new Map();
    const cursor = new Date(rangeStart.getFullYear(), rangeStart.getMonth(), 1);
    const limit = new Date(rangeEnd.getFullYear(), rangeEnd.getMonth(), 1);

    while (cursor <= limit) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      monthlyMap.set(key, {
        label: `${MONTH_NAMES_ID[m]} ${y}`,
        total: 0,
        pending: 0,
        in_progress: 0,
        completed: 0,
        draft: 0,
        cancelled: 0,
        total_value: 0,
        completed_value: 0,
      });
      cursor.setMonth(cursor.getMonth() + 1);
    }

    for (const o of orders) {
      const d = new Date(o.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthlyMap.get(key);
      if (!bucket) continue;

      const value = Number(o.grand_total || 0);
      bucket.total += 1;
      bucket.total_value += value;

      if (o.status === 'pending') bucket.pending += 1;
      else if (o.status === 'in_progress') bucket.in_progress += 1;
      else if (o.status === 'completed') {
        bucket.completed += 1;
        bucket.completed_value += value;
      } else if (o.status === 'draft') bucket.draft += 1;
      else if (o.status === 'cancelled') bucket.cancelled += 1;
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Tekna.id ERP';
    workbook.created = new Date();

    // --- SHEET 1: REKAPAN PER BULAN ---
    const recapSheet = workbook.addWorksheet('Rekapan Per Bulan');
    recapSheet.mergeCells('A1:I1');
    recapSheet.getCell('A1').value = 'LAPORAN REKAPAN PROJEK PER BULAN';
    recapSheet.getCell('A1').font = { bold: true, size: 14 };

    recapSheet.mergeCells('A2:I2');
    recapSheet.getCell('A2').value = `Periode: ${periodLabel} | Status: ${
      statusFilter === 'all' ? 'Semua Status' : STATUS_LABEL_ID[statusFilter] || statusFilter
    }`;
    recapSheet.getCell('A2').font = { size: 10, italic: true, color: { argb: 'FF475569' } };

    recapSheet.addRow([]);

    const recapHeaderRow = recapSheet.addRow([
      'Bulan',
      'Total Projek',
      'Pending',
      'In Progress',
      'Selesai',
      'Draft',
      'Dibatalkan',
      'Total Nilai (Rp)',
      'Nilai Selesai (Rp)',
    ]);

    recapHeaderRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
    recapHeaderRow.height = 24;

    const totals = {
      total: 0,
      pending: 0,
      in_progress: 0,
      completed: 0,
      draft: 0,
      cancelled: 0,
      total_value: 0,
      completed_value: 0,
    };

    for (const row of monthlyMap.values()) {
      totals.total += row.total;
      totals.pending += row.pending;
      totals.in_progress += row.in_progress;
      totals.completed += row.completed;
      totals.draft += row.draft;
      totals.cancelled += row.cancelled;
      totals.total_value += row.total_value;
      totals.completed_value += row.completed_value;

      const excelRow = recapSheet.addRow([
        row.label,
        row.total,
        row.pending,
        row.in_progress,
        row.completed,
        row.draft,
        row.cancelled,
        row.total_value,
        row.completed_value,
      ]);

      excelRow.eachCell((cell, colNumber) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
        if (colNumber >= 2 && colNumber <= 7) {
          cell.alignment = { horizontal: 'center' };
        }
        if (colNumber === 8 || colNumber === 9) {
          cell.numFmt = '"Rp "#,##0';
          cell.alignment = { horizontal: 'right' };
        }
      });
    }

    const totalRow = recapSheet.addRow([
      'TOTAL',
      totals.total,
      totals.pending,
      totals.in_progress,
      totals.completed,
      totals.draft,
      totals.cancelled,
      totals.total_value,
      totals.completed_value,
    ]);

    totalRow.eachCell((cell, colNumber) => {
      cell.font = { bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'medium', color: { argb: 'FF94A3B8' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
      if (colNumber >= 2 && colNumber <= 7) cell.alignment = { horizontal: 'center' };
      if (colNumber === 8 || colNumber === 9) {
        cell.numFmt = '"Rp "#,##0';
        cell.alignment = { horizontal: 'right' };
      }
    });

    recapSheet.columns = [
      { width: 22 },
      { width: 14 },
      { width: 12 },
      { width: 14 },
      { width: 12 },
      { width: 10 },
      { width: 13 },
      { width: 20 },
      { width: 20 },
    ];

    // --- SHEET 2: DETAIL PROJEK ---
    const detailSheet = workbook.addWorksheet('Detail Projek');
    detailSheet.mergeCells('A1:J1');
    detailSheet.getCell('A1').value = `DAFTAR DETAIL PROJEK (${periodLabel})`;
    detailSheet.getCell('A1').font = { bold: true, size: 13 };
    detailSheet.addRow([]);

    const detailHeader = detailSheet.addRow([
      'No',
      'Tanggal Order',
      'No Order',
      'Nama Projek',
      'Customer',
      'Tim',
      'Sales / CS',
      'Status Projek',
      'Status Pembayaran',
      'Nilai Projek (Rp)',
    ]);

    detailHeader.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });
    detailHeader.height = 24;

    orders.forEach((o, index) => {
      const r = detailSheet.addRow([
        index + 1,
        formatDateId(o.created_at),
        o.order_number || '-',
        o.name || '-',
        o.customer_name_snapshot || o.customers?.name || '-',
        o.teams?.name || '-',
        o.sales_user?.name || '-',
        STATUS_LABEL_ID[o.status] || o.status || '-',
        (o.payment_status || 'unpaid').toUpperCase(),
        Number(o.grand_total || 0),
      ]);

      r.eachCell((cell, colNumber) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
        if (colNumber === 1 || colNumber === 2 || colNumber === 8 || colNumber === 9) {
          cell.alignment = { horizontal: 'center' };
        }
        if (colNumber === 10) {
          cell.numFmt = '"Rp "#,##0';
          cell.alignment = { horizontal: 'right' };
        }
      });
    });

    detailSheet.columns = [
      { width: 6 },
      { width: 16 },
      { width: 20 },
      { width: 32 },
      { width: 24 },
      { width: 18 },
      { width: 18 },
      { width: 15 },
      { width: 18 },
      { width: 20 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    const fileName = `Rekapan-Projek-${fileSuffix}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    next(err);
  }
});
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';

import { generateOrderNumber, generateInvoiceNumber } from '../lib/orderHelpers.js';
import { createAuditLog } from '../lib/auditHelper.js';

export const ordersRouter = Router();

function getCsContext(req) {
  const userRole = String(req.header('X-User-Role') || '').trim().toUpperCase();
  const rawUserId = req.header('X-User-Id');
  const isCS = ['CS', 'CUSTOMER SERVICE', 'CUSTOMER_SERVICE'].includes(userRole);
  const userId = rawUserId && /^\d+$/.test(String(rawUserId)) ? BigInt(rawUserId) : null;
  return { isCS, userId };
}

function parseDateSafe(val) {
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function normalizeAndValidateTerms(rawTerms, grandTotal, fallbackStartDate, fallbackDueDate) {
  if (!Array.isArray(rawTerms) || rawTerms.length === 0) {
    return {
      terms: [
        {
          term_number: 1,
          name: 'Termin 1 (Lunas)',
          percentage: 100,
          amount: Number(grandTotal || 0),
          start_date: fallbackStartDate || new Date(),
          due_date: fallbackDueDate || null,
          notes: null,
        },
      ],
    };
  }

  let totalAmount = 0;
  const normalized = [];

  for (let i = 0; i < rawTerms.length; i++) {
    const t = rawTerms[i];
    const termNumber = i + 1;
    const name = String(t.name || `Termin ${termNumber}`).trim();
    const amount = Number(t.amount || 0);
    const percentage =
      t.percentage !== undefined && t.percentage !== null && t.percentage !== ''
        ? Number(t.percentage)
        : grandTotal > 0
        ? Math.round((amount / grandTotal) * 10000) / 100
        : null;

    if (amount < 0) {
      return { error: `Nominal pada ${name} tidak boleh negatif.` };
    }

    const startDate = parseDateSafe(t.start_date);
    const dueDate = parseDateSafe(t.due_date);

    if (t.start_date && !startDate) {
      return { error: `Format tanggal mulai pada ${name} tidak valid.` };
    }
    if (t.due_date && !dueDate) {
      return { error: `Format tanggal jatuh tempo pada ${name} tidak valid.` };
    }
    if (!startDate || !dueDate) {
      return { error: `Tanggal mulai dan jatuh tempo wajib diisi pada ${name}.` };
    }
    if (dueDate < startDate) {
      return { error: `Jatuh tempo pada ${name} tidak boleh lebih awal dari tanggal mulai.` };
    }

    totalAmount += amount;
    normalized.push({
      term_number: termNumber,
      name,
      percentage,
      amount,
      start_date: startDate,
      due_date: dueDate,
      notes: t.notes ? String(t.notes).trim() : null,
    });
  }

  if (Math.abs(totalAmount - Number(grandTotal || 0)) > 1) {
    return {
      error: `Total nominal semua termin (Rp ${totalAmount.toLocaleString('id-ID')}) harus sama dengan Grand Total (Rp ${Number(grandTotal || 0).toLocaleString('id-ID')}).`,
    };
  }

  return { terms: normalized };
}

function getLatestTermDueDate(terms, fallbackDueDate = null) {
  const dated = (terms || []).map((t) => t.due_date).filter(Boolean);
  if (dated.length === 0) return fallbackDueDate;
  return dated.reduce((latest, curr) => (curr > latest ? curr : latest), dated[0]);
}

async function syncInvoiceTermsTx(tx, invoiceId, normalizedTerms, existingTotalPaid = 0) {
  const existingTerms = await tx.invoice_terms.findMany({
    where: { invoice_id: invoiceId },
    orderBy: { term_number: 'asc' },
  });

  // Jika invoice lama belum punya termin tapi sudah ada pembayaran, distribusikan berurutan
  if (existingTerms.length === 0) {
    let remainingPaid = Number(existingTotalPaid || 0);
    for (const t of normalizedTerms) {
      const alloc = Math.min(remainingPaid, t.amount);
      remainingPaid = Math.max(remainingPaid - alloc, 0);
      const status =
        alloc >= t.amount && t.amount > 0 ? 'paid' : alloc > 0 ? 'partial' : 'unpaid';

      await tx.invoice_terms.create({
        data: {
          invoice_id: invoiceId,
          term_number: t.term_number,
          name: t.name,
          percentage: t.percentage,
          amount: t.amount,
          paid_amount: alloc,
          start_date: t.start_date,
          due_date: t.due_date,
          status,
          paid_at: status === 'paid' ? new Date() : null,
          notes: t.notes,
        },
      });
    }
    return;
  }

  const existingByNum = new Map(existingTerms.map((et) => [et.term_number, et]));

  // Cek apakah ada termin yang dihapus padahal sudah dibayar
  for (const et of existingTerms) {
    if (et.term_number > normalizedTerms.length && Number(et.paid_amount || 0) > 0) {
      const err = new Error(
        `${et.name} sudah memiliki pembayaran sebesar Rp ${Number(et.paid_amount).toLocaleString('id-ID')} dan tidak dapat dihapus.`
      );
      err.statusCode = 422;
      throw err;
    }
  }

  // Cek apakah nominal baru lebih kecil dari yang sudah dibayar pada termin tersebut
  for (const t of normalizedTerms) {
    const found = existingByNum.get(t.term_number);
    if (found && t.amount < Number(found.paid_amount || 0)) {
      const err = new Error(
        `Nominal ${t.name} (Rp ${t.amount.toLocaleString('id-ID')}) tidak boleh lebih kecil dari nominal yang sudah dibayar (Rp ${Number(found.paid_amount).toLocaleString('id-ID')}).`
      );
      err.statusCode = 422;
      throw err;
    }
  }

  // Hapus termin yang kelebihan (sudah dipastikan paid_amount === 0)
  const toDeleteIds = existingTerms
    .filter((et) => et.term_number > normalizedTerms.length)
    .map((et) => et.id);

  if (toDeleteIds.length > 0) {
    await tx.invoice_terms.deleteMany({ where: { id: { in: toDeleteIds } } });
  }

  // Update termin yang sudah ada / buat termin baru
  for (const t of normalizedTerms) {
    const found = existingByNum.get(t.term_number);
    if (found) {
      const paid = Number(found.paid_amount || 0);
      const status = paid >= t.amount && t.amount > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
      await tx.invoice_terms.update({
        where: { id: found.id },
        data: {
          name: t.name,
          percentage: t.percentage,
          amount: t.amount,
          start_date: t.start_date,
          due_date: t.due_date,
          status,
          paid_at: status === 'paid' ? found.paid_at || new Date() : null,
          notes: t.notes,
          updated_at: new Date(),
        },
      });
    } else {
      await tx.invoice_terms.create({
        data: {
          invoice_id: invoiceId,
          term_number: t.term_number,
          name: t.name,
          percentage: t.percentage,
          amount: t.amount,
          paid_amount: 0,
          start_date: t.start_date,
          due_date: t.due_date,
          status: 'unpaid',
          notes: t.notes,
        },
      });
    }
  }
}

// ============ OPTIONS ============
ordersRouter.get('/options/customers', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const where = { deleted_at: null };
    if (isCS) {
      where.sales_id = userId;
    }

    const data = await prisma.customers.findMany({
      where,
      select: {
        id: true,
        name: true,
        address: true,
        sales_id: true,
        sales_user: { select: { id: true, name: true, email: true } },
        customer_pics: {
          where: { deleted_at: null, is_active: true },
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/options/services', async (_req, res, next) => {
  try {
    const data = await prisma.services.findMany({
      where: { deleted_at: null, status: 'active' },
      select: { id: true, name: true, default_price: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/options/sales', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const where = {
      deleted_at: null,
      status: 'active',
      roles: { name: { in: ['CS', 'Customer Service', 'cs'] } },
    };
    if (isCS) {
      where.id = userId;
    }

    const data = await prisma.users.findMany({
      where,
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/options/teams', async (_req, res, next) => {
  try {
    const data = await prisma.teams.findMany({
      where: { deleted_at: null, status: 'active' },
      select: {
        id: true,
        name: true,
        team_members: {
          select: {
            id: true,
            users: {
              select: {
                id: true,
                name: true,
                user_jobs: { include: { jobs: { select: { id: true, name: true } } } },
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ============ GET LIST ============
ordersRouter.get('/', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const where = {
      deleted_at: null,
      parent_order_id: null,
      NOT: { name: { startsWith: '[Maintenance]' } },
    };

    const validStatuses = ['draft', 'pending', 'in_progress', 'completed', 'cancelled'];
    const statusQuery = String(req.query.status || '').trim().toLowerCase();
    if (statusQuery && validStatuses.includes(statusQuery)) {
      where.status = statusQuery;
    }

    if (isCS) {
      where.OR = [
        { sales_id: userId },
        { customers: { sales_id: userId } },
      ];
    }

    const orders = await prisma.orders.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        customers: { select: { id: true, name: true } },
        teams: { select: { id: true, name: true } },
      },
    });
    res.json({ success: true, data: orders });
  } catch (err) {
    next(err);
  }
});

// ============ GET DETAIL ============
ordersRouter.get('/:id', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const where = { id: BigInt(req.params.id), deleted_at: null };
    if (isCS) {
      where.OR = [
        { sales_id: userId },
        { customers: { sales_id: userId } },
      ];
    }

    const order = await prisma.orders.findFirst({
      where,
      include: {
        customers: true,
        customer_pics: true,
        sales_user: true,
        teams: true,
        order_services: true,
        invoices: {
          where: { deleted_at: null },
          include: {
            invoice_terms: {
              orderBy: { term_number: 'asc' },
            },
          },
        },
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
  } catch (err) {
    next(err);
  }
});

// ============ VALIDATION SCHEMA ============
const termItemSchema = z.object({
  term_number: z.coerce.number().int().min(1).optional(),
  name: z.string().min(1, 'Nama termin wajib diisi'),
  percentage: z.coerce.number().min(0).max(100).optional().nullable(),
  amount: z.coerce.number().min(0),
  start_date: z.string().optional().nullable(),
  due_date: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

const orderPayloadSchema = z.object({
  name: z.string().min(1, 'Nama order wajib diisi'),
  customer_id: z.coerce.number().int().positive(),
  pic_id: z.coerce.number().int().positive().optional().nullable(),
  sales_id: z.coerce.number().int().positive().optional().nullable(),
  team_id: z.coerce.number().int().positive().optional().nullable(),

  services: z
    .array(
      z.object({
        service_id: z.coerce.number().int().positive(),
        price_deal: z.coerce.number().min(0),
        quantity: z.coerce.number().int().min(1).default(1),
      })
    )
    .min(1, 'Minimal pilih 1 layanan'),

  discount_type: z.enum(['fixed', 'percent']).default('fixed'),
  discount: z.coerce.number().min(0).default(0),
  tax_rate: z.coerce.number().min(0).default(0),
  start_date_project: z.string().optional().nullable(),
  end_date_project: z.string().optional().nullable(),
  payment_terms_days: z.coerce.number().int().min(0).optional().nullable(),
  due_date: z.string().optional().nullable(),
  terms: z.array(termItemSchema).optional(),
  notes: z.string().optional().nullable(),
  assignments: z
    .array(
      z.object({
        team_member_id: z.coerce.number().int().positive(),
        job_id: z.coerce.number().int().positive(),
        is_lead: z.boolean().optional().default(false),
        phase_order: z.coerce.number().int().min(1).default(1),
        start_date: z.string().optional().nullable(),
        end_date: z.string().optional().nullable(),
      })
    )
    .optional(),
});

// ============ CREATE ORDER + AUTO INVOICE + TERMIN ============
ordersRouter.post('/', async (req, res, next) => {
  try {
    const { isCS, userId: csUserId } = getCsContext(req);
    if (isCS && !csUserId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    if (!req.body.services && req.body.service_id) {
      req.body.services = [
        {
          service_id: req.body.service_id,
          price_deal: req.body.price_deal ?? 0,
          quantity: req.body.quantity ?? 1,
        },
      ];
    }

    const parsed = orderPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const {
      name,
      customer_id,
      pic_id,
      sales_id,
      team_id,
      services,
      discount_type,
      discount,
      tax_rate,
      start_date_project,
      end_date_project,
      payment_terms_days,
      due_date,
      terms,
      notes,
      assignments,
    } = parsed.data;

    if (team_id && (!assignments || assignments.length === 0)) {
      return res.status(422).json({
        success: false,
        message: 'Harap pilih minimal satu anggota tim yang ditugaskan untuk proyek ini.',
      });
    }

    const customer = await prisma.customers.findFirst({
      where: { id: BigInt(customer_id), deleted_at: null },
    });
    if (!customer) return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });

    if (isCS && customer.sales_id !== csUserId) {
      return res.status(403).json({
        success: false,
        message: 'Anda hanya dapat membuat order untuk customer yang Anda tangani sendiri.',
      });
    }

    const effectiveSalesId = isCS ? csUserId : sales_id ? BigInt(sales_id) : null;
    const pic = pic_id ? await prisma.customer_pics.findFirst({ where: { id: BigInt(pic_id) } }) : null;

    let subtotal = 0;
    const servicesData = [];

    for (const s of services) {
      const service = await prisma.services.findFirst({
        where: { id: BigInt(s.service_id), deleted_at: null },
        include: { service_categories: true },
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
        subtotal: sSubtotal,
      });
    }

    const discountAmount = discount_type === 'percent' ? (subtotal * discount) / 100 : discount;
    const taxAmount = ((subtotal - discountAmount) * tax_rate) / 100;
    const grandTotal = subtotal - discountAmount + taxAmount;

    const issuedAt = new Date();
    let fallbackDueDate = null;
    if (due_date) {
      fallbackDueDate = parseDateSafe(due_date);
    } else {
      const days =
        payment_terms_days !== undefined && payment_terms_days !== null ? Number(payment_terms_days) : 14;
      if (days > 0) {
        fallbackDueDate = new Date(issuedAt.getTime() + days * 24 * 60 * 60 * 1000);
      }
    }

    const termValidation = normalizeAndValidateTerms(terms, grandTotal, issuedAt, fallbackDueDate);
    if (termValidation.error) {
      return res.status(422).json({ success: false, message: termValidation.error });
    }
    const normalizedTerms = termValidation.terms;
    const finalInvoiceDueDate = getLatestTermDueDate(normalizedTerms, fallbackDueDate);

    const order = await prisma.$transaction(async (tx) => {
      const orderNum = await generateOrderNumber(tx);

      const newOrder = await tx.orders.create({
        data: {
          order_number: orderNum,
          name,
          customer_id: BigInt(customer_id),
          pic_id: pic ? pic.id : null,
          sales_id: effectiveSalesId,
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
            },
          });

          await tx.progress_order.create({
            data: {
              assignment_id: newAssignment.id,
              title: `Pengerjaan Modul Fase ${a.phase_order || 1}`,
              status: 'pending',
              progress_percentage: 0,
            },
          });
        }
      }

      const invoiceNum = await generateInvoiceNumber(tx);

      const newInvoice = await tx.invoices.create({
        data: {
          invoice_number: invoiceNum,
          order_id: newOrder.id,
          customer_id: newOrder.customer_id,
          total_paid: 0,
          status: 'unpaid',
          issued_at: issuedAt,
          due_date: finalInvoiceDueDate,
        },
      });

      for (const t of normalizedTerms) {
        await tx.invoice_terms.create({
          data: {
            invoice_id: newInvoice.id,
            term_number: t.term_number,
            name: t.name,
            percentage: t.percentage,
            amount: t.amount,
            paid_amount: 0,
            start_date: t.start_date,
            due_date: t.due_date,
            status: 'unpaid',
            notes: t.notes,
          },
        });
      }

      await tx.order_status_history.create({
        data: {
          order_id: newOrder.id,
          from_status: null,
          to_status: 'pending',
          changed_by: effectiveSalesId,
          notes: `Order dibuat & Invoice otomatis diterbitkan (${normalizedTerms.length} termin)`,
        },
      });

      return newOrder;
    });

    const userId = req.headers['x-user-id'];
    const detailText = `Menambahkan order baru.
Order Number: ${order.order_number}
Nama Order: ${order.name}
Customer: ${customer.name}${pic ? '\nPIC: ' + pic.name : ''}
Jumlah Termin: ${normalizedTerms.length} termin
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
        terms_count: normalizedTerms.length,
        grand_total: grandTotal,
      },
      req,
    });

    res.status(201).json({ success: true, data: order, message: 'Order berhasil dibuat & Invoice otomatis terbuat' });
  } catch (err) {
    next(err);
  }
});

// ============ UPDATE / EDIT ORDER ============
ordersRouter.put('/:id', async (req, res, next) => {
  try {
    const { isCS, userId: csUserId } = getCsContext(req);
    if (isCS && !csUserId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const id = BigInt(req.params.id);
    const existing = await prisma.orders.findFirst({
      where: { id, deleted_at: null },
      include: {
        customers: { select: { id: true, sales_id: true } },
        invoices: { where: { deleted_at: null } },
        order_assignments: true,
      },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Order tidak ditemukan' });
    }

    if (isCS) {
      const ownsOrder = existing.sales_id === csUserId || existing.customers?.sales_id === csUserId;
      if (!ownsOrder) {
        return res.status(403).json({
          success: false,
          message: 'Anda tidak memiliki akses untuk mengedit order ini.',
        });
      }
    }

    if (existing.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Order yang sudah dibatalkan tidak dapat diedit' });
    }

    const parsed = orderPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(422).json({
        success: false,
        message: 'Validasi gagal',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const {
      name,
      customer_id,
      pic_id,
      sales_id,
      team_id,
      services,
      discount_type,
      discount,
      tax_rate,
      start_date_project,
      end_date_project,
      due_date,
      terms,
      notes,
      assignments,
    } = parsed.data;

    if (team_id && (!assignments || assignments.length === 0)) {
      return res.status(422).json({
        success: false,
        message: 'Harap pilih minimal satu anggota tim yang ditugaskan untuk proyek ini.',
      });
    }

    const customer = await prisma.customers.findFirst({
      where: { id: BigInt(customer_id), deleted_at: null },
    });
    if (!customer) return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });

    if (isCS && customer.sales_id !== csUserId) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak dapat memindahkan order ke customer yang bukan Anda tangani.',
      });
    }

    const effectiveSalesId = isCS ? csUserId : sales_id ? BigInt(sales_id) : null;
    const pic = pic_id ? await prisma.customer_pics.findFirst({ where: { id: BigInt(pic_id) } }) : null;

    let subtotal = 0;
    const servicesData = [];

    for (const s of services) {
      const service = await prisma.services.findFirst({
        where: { id: BigInt(s.service_id), deleted_at: null },
        include: { service_categories: true },
      });
      if (!service) {
        return res.status(404).json({ success: false, message: `Service dengan ID ${s.service_id} tidak ditemukan` });
      }

      const price = Number(s.price_deal ?? service.default_price);
      const sSubtotal = price * s.quantity;
      subtotal += sSubtotal;

      servicesData.push({
        service_id: service.id,
        service_name_snapshot: service.name,
        category_name_snapshot: service.service_categories?.name || null,
        price_deal: price,
        quantity: s.quantity,
        subtotal: sSubtotal,
      });
    }

    const discountAmount = discount_type === 'percent' ? (subtotal * discount) / 100 : discount;
    const taxAmount = ((subtotal - discountAmount) * tax_rate) / 100;
    const grandTotal = subtotal - discountAmount + taxAmount;

    const activeInvoice = existing.invoices?.[0] || null;
    const alreadyPaid = Number(activeInvoice?.total_paid || 0);
    if (activeInvoice && grandTotal < alreadyPaid) {
      return res.status(422).json({
        success: false,
        message: `Grand total baru (Rp ${grandTotal.toLocaleString('id-ID')}) tidak boleh lebih kecil dari nominal yang sudah dibayar (Rp ${alreadyPaid.toLocaleString('id-ID')}).`,
      });
    }

    let normalizedTerms = null;
    if (Array.isArray(terms) && terms.length > 0) {
      const termValidation = normalizeAndValidateTerms(
        terms,
        grandTotal,
        activeInvoice?.issued_at || new Date(),
        parseDateSafe(due_date) || activeInvoice?.due_date || null
      );
      if (termValidation.error) {
        return res.status(422).json({ success: false, message: termValidation.error });
      }
      normalizedTerms = termValidation.terms;
    }

    let nextPaymentStatus = existing.payment_status;
    let nextInvoiceStatus = activeInvoice?.status || 'unpaid';
    if (activeInvoice && activeInvoice.status !== 'cancelled') {
      if (alreadyPaid >= grandTotal && grandTotal > 0) {
        nextInvoiceStatus = 'paid';
        nextPaymentStatus = 'paid';
      } else if (alreadyPaid > 0) {
        nextInvoiceStatus = 'partial';
        nextPaymentStatus = 'partial';
      } else {
        nextInvoiceStatus = 'unpaid';
        nextPaymentStatus = 'unpaid';
      }
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const savedOrder = await tx.orders.update({
        where: { id },
        data: {
          name,
          customer_id: BigInt(customer_id),
          pic_id: pic ? pic.id : null,
          sales_id: effectiveSalesId,
          team_id: team_id ? BigInt(team_id) : null,
          customer_name_snapshot: customer.name,
          customer_address_snapshot: customer.address,
          pic_name_snapshot: pic?.name || null,
          pic_email_snapshot: pic?.email || null,
          payment_status: nextPaymentStatus,
          subtotal,
          discount_type,
          discount: discountAmount,
          tax_rate,
          tax: taxAmount,
          grand_total: grandTotal,
          start_date_project: start_date_project ? new Date(start_date_project) : null,
          end_date_project: end_date_project ? new Date(end_date_project) : null,
          notes: notes || null,
          updated_at: new Date(),
        },
      });

      await tx.order_services.deleteMany({ where: { order_id: id } });
      for (const sd of servicesData) {
        await tx.order_services.create({
          data: {
            order_id: id,
            ...sd,
            is_custom: false,
            status: 'active',
            notes: null,
          },
        });
      }

      const existingMap = new Map(existing.order_assignments.map((a) => [String(a.team_member_id), a]));
      const incomingList = team_id && assignments ? assignments : [];
      const incomingMemberIds = new Set(incomingList.map((a) => String(a.team_member_id)));

      const toDeleteIds = existing.order_assignments
        .filter((a) => !incomingMemberIds.has(String(a.team_member_id)))
        .map((a) => a.id);

      if (toDeleteIds.length > 0) {
        await tx.order_assignments.deleteMany({
          where: { id: { in: toDeleteIds } },
        });
      }

      for (const a of incomingList) {
        const key = String(a.team_member_id);
        const found = existingMap.get(key);
        if (found) {
          await tx.order_assignments.update({
            where: { id: found.id },
            data: {
              job_id: BigInt(a.job_id),
              is_lead: Boolean(a.is_lead),
              phase_order: a.phase_order || 1,
              start_date: a.start_date ? new Date(a.start_date) : null,
              end_date: a.end_date ? new Date(a.end_date) : null,
            },
          });
        } else {
          const newAssignment = await tx.order_assignments.create({
            data: {
              order_id: id,
              team_member_id: BigInt(a.team_member_id),
              job_id: BigInt(a.job_id),
              is_lead: Boolean(a.is_lead),
              phase_order: a.phase_order || 1,
              start_date: a.start_date ? new Date(a.start_date) : null,
              end_date: a.end_date ? new Date(a.end_date) : null,
              assigned_at: new Date(),
            },
          });

          await tx.progress_order.create({
            data: {
              assignment_id: newAssignment.id,
              title: `Pengerjaan Modul Fase ${a.phase_order || 1}`,
              status: 'pending',
              progress_percentage: 0,
            },
          });
        }
      }

      if (activeInvoice) {
        let invoiceDueDate = activeInvoice.due_date;
        if (normalizedTerms) {
          await syncInvoiceTermsTx(tx, activeInvoice.id, normalizedTerms, alreadyPaid);
          invoiceDueDate = getLatestTermDueDate(normalizedTerms, activeInvoice.due_date);
        } else if (due_date !== undefined) {
          invoiceDueDate = due_date ? new Date(due_date) : null;
        }

        await tx.invoices.update({
          where: { id: activeInvoice.id },
          data: {
            customer_id: BigInt(customer_id),
            status: nextInvoiceStatus,
            due_date: invoiceDueDate,
            updated_at: new Date(),
          },
        });
      }

      return savedOrder;
    });

    const userId = req.headers['x-user-id'];
    const detailText = `Mengedit order ${existing.order_number}.
Nama Order: "${existing.name}" → "${updatedOrder.name}"
Customer: ${customer.name}
Grand Total: Rp ${Number(existing.grand_total).toLocaleString('id-ID')} → Rp ${grandTotal.toLocaleString('id-ID')}`;

    await createAuditLog({
      userId,
      action: 'UPDATE',
      entityType: 'Order',
      entityId: id,
      module: 'Orders',
      details: detailText,
      data: {
        order_number: existing.order_number,
        name: updatedOrder.name,
        customer: customer.name,
        grand_total: grandTotal,
      },
      req,
    });

    res.json({ success: true, data: updatedOrder, message: 'Data order berhasil diperbarui' });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
});

// ============ UPDATE STATUS ============
ordersRouter.patch('/:id/status', async (req, res, next) => {
  try {
    const { isCS } = getCsContext(req);
    if (isCS) {
      return res.status(403).json({
        success: false,
        message: 'CS tidak memiliki wewenang mengubah status order pusat.',
      });
    }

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
      },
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
            description:
              'Proyek telah disahkan selesai (Completed) dan resmi masuk masa garansi dan pemeliharaan sistem pusat.',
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

// ============ DELETE ORDER ============
ordersRouter.delete('/:id', async (req, res, next) => {
  try {
    const { isCS, userId: csUserId } = getCsContext(req);
    if (isCS && !csUserId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const id = BigInt(req.params.id);
    const existing = await prisma.orders.findFirst({
      where: { id, deleted_at: null },
      include: { customers: { select: { sales_id: true } } },
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Order tidak ditemukan' });

    if (isCS) {
      const ownsOrder = existing.sales_id === csUserId || existing.customers?.sales_id === csUserId;
      if (!ownsOrder) {
        return res.status(403).json({
          success: false,
          message: 'Anda tidak memiliki akses untuk menghapus order ini.',
        });
      }
    }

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
  } catch (err) {
    next(err);
  }
});
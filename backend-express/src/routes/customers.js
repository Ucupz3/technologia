import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { createAuditLog } from '../lib/auditHelper.js';

export const customersRouter = Router();

const safeSerialize = (obj) =>
  JSON.parse(
    JSON.stringify(obj, (_key, value) => {
      if (typeof value === 'bigint') return value.toString();
      if (value && typeof value === 'object' && value.constructor?.name === 'Decimal') {
        return Number(value);
      }
      return value;
    })
  );

function getCsContext(req) {
  const userRole = String(req.header('X-User-Role') || '').trim().toUpperCase();
  const rawUserId = req.header('X-User-Id');
  const isCS = ['CS', 'CUSTOMER SERVICE', 'CUSTOMER_SERVICE'].includes(userRole);
  const userId = rawUserId && /^\d+$/.test(String(rawUserId)) ? BigInt(rawUserId) : null;
  return { isCS, userId };
}

// ============ OPTIONS SALES ============
customersRouter.get('/options/sales', async (req, res, next) => {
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
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
    });

    res.json({ success: true, data: safeSerialize(data) });
  } catch (err) {
    next(err);
  }
});

// ============ GET LIST CUSTOMERS ============
customersRouter.get('/', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const { search = '' } = req.query;
    const where = { deleted_at: null };

    // CS hanya melihat customer yang dia tangani sendiri
    if (isCS) {
      where.sales_id = userId;
    }

    if (search && String(search).trim()) {
      const q = String(search).trim();
      where.AND = [
        {
          OR: [
            { name: { contains: q } },
            { email: { contains: q } },
            { phone: { contains: q } },
          ],
        },
      ];
    }

    const customers = await prisma.customers.findMany({
      where,
      include: {
        sales_user: { select: { id: true, name: true, email: true } },
        customer_pics: {
          where: { deleted_at: null },
          orderBy: [{ is_primary: 'desc' }, { created_at: 'desc' }],
        },
        _count: {
          select: {
            orders: true,
            invoices: true,
            customer_pics: true,
          },
        },
      },
      orderBy: { created_at: 'desc' },
    });

    res.json({ success: true, data: safeSerialize(customers) });
  } catch (err) {
    next(err);
  }
});

// ============ GET DETAIL CUSTOMER ============
customersRouter.get('/:id', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const where = { id: BigInt(req.params.id), deleted_at: null };
    if (isCS) {
      where.sales_id = userId;
    }

    const customer = await prisma.customers.findFirst({
      where,
      include: {
        sales_user: { select: { id: true, name: true, email: true } },
        customer_pics: {
          where: { deleted_at: null },
          orderBy: [{ is_primary: 'desc' }, { created_at: 'desc' }],
        },
        orders: {
          where: { deleted_at: null },
          orderBy: { created_at: 'desc' },
        },
        invoices: {
          where: { deleted_at: null },
          orderBy: { created_at: 'desc' },
        },
      },
    });

    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
    }

    res.json({ success: true, data: safeSerialize(customer) });
  } catch (err) {
    next(err);
  }
});

// ============ CREATE CUSTOMER ============
customersRouter.post('/', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const { name, email, phone, address, notes, sales_id, pics } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(422).json({ success: false, message: 'Nama customer wajib diisi' });
    }
    if (!email || !String(email).trim()) {
      return res.status(422).json({ success: false, message: 'Email customer wajib diisi' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const duplicate = await prisma.customers.findFirst({
      where: { email: cleanEmail },
    });
    if (duplicate) {
      return res.status(409).json({ success: false, message: 'Email customer sudah terdaftar' });
    }

    // Jika yang membuat adalah CS, paksa sales_id = userId sendiri
    const effectiveSalesId = isCS
      ? userId
      : sales_id && /^\d+$/.test(String(sales_id))
      ? BigInt(sales_id)
      : null;

    const created = await prisma.$transaction(async (tx) => {
      const cust = await tx.customers.create({
        data: {
          name: String(name).trim(),
          email: cleanEmail,
          phone: phone ? String(phone).trim() : null,
          address: address ? String(address).trim() : null,
          notes: notes ? String(notes).trim() : null,
          sales_id: effectiveSalesId,
        },
      });

      if (Array.isArray(pics) && pics.length > 0) {
        for (const p of pics) {
          if (!p?.name || !String(p.name).trim()) continue;
          await tx.customer_pics.create({
            data: {
              customer_id: cust.id,
              name: String(p.name).trim(),
              position: p.position ? String(p.position).trim() : null,
              email: p.email ? String(p.email).trim() : null,
              phone: p.phone ? String(p.phone).trim() : null,
              is_primary: Boolean(p.is_primary),
              is_active: p.is_active !== undefined ? Boolean(p.is_active) : true,
              notes: p.notes ? String(p.notes).trim() : null,
            },
          });
        }
      }

      return tx.customers.findUnique({
        where: { id: cust.id },
        include: {
          sales_user: { select: { id: true, name: true, email: true } },
          customer_pics: { where: { deleted_at: null } },
        },
      });
    });

    await createAuditLog({
      action: 'CREATE',
      entityType: 'Customer',
      entityId: created.id,
      module: 'Customers',
      details: `Menambahkan customer baru: ${created.name} (${created.email})`,
      data: { name: created.name, email: created.email, sales_id: effectiveSalesId?.toString() || null },
      req,
    });

    res.status(201).json({
      success: true,
      data: safeSerialize(created),
      message: 'Customer berhasil ditambahkan',
    });
  } catch (err) {
    next(err);
  }
});

// ============ UPDATE CUSTOMER ============
customersRouter.put('/:id', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const id = BigInt(req.params.id);
    const existing = await prisma.customers.findFirst({
      where: { id, deleted_at: null },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
    }

    if (isCS && existing.sales_id !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki akses untuk mengedit customer ini',
      });
    }

    const { name, email, phone, address, notes, sales_id } = req.body || {};

    if (name !== undefined && !String(name).trim()) {
      return res.status(422).json({ success: false, message: 'Nama customer wajib diisi' });
    }

    let cleanEmail;
    if (email !== undefined) {
      cleanEmail = String(email).trim().toLowerCase();
      if (!cleanEmail) {
        return res.status(422).json({ success: false, message: 'Email customer wajib diisi' });
      }
      const dup = await prisma.customers.findFirst({
        where: { email: cleanEmail, NOT: { id } },
      });
      if (dup) {
        return res.status(409).json({ success: false, message: 'Email customer sudah digunakan' });
      }
    }

    const updateData = {
      updated_at: new Date(),
    };
    if (name !== undefined) updateData.name = String(name).trim();
    if (cleanEmail !== undefined) updateData.email = cleanEmail;
    if (phone !== undefined) updateData.phone = phone ? String(phone).trim() : null;
    if (address !== undefined) updateData.address = address ? String(address).trim() : null;
    if (notes !== undefined) updateData.notes = notes ? String(notes).trim() : null;

    // CS tidak boleh memindahkan customer ke CS lain
    if (isCS) {
      updateData.sales_id = userId;
    } else if (sales_id !== undefined) {
      updateData.sales_id =
        sales_id && /^\d+$/.test(String(sales_id)) ? BigInt(sales_id) : null;
    }

    const updated = await prisma.customers.update({
      where: { id },
      data: updateData,
      include: {
        sales_user: { select: { id: true, name: true, email: true } },
        customer_pics: { where: { deleted_at: null } },
      },
    });

    await createAuditLog({
      action: 'UPDATE',
      entityType: 'Customer',
      entityId: id,
      module: 'Customers',
      details: `Mengedit customer: "${existing.name}" → "${updated.name}"`,
      data: { name: updated.name, email: updated.email },
      req,
    });

    res.json({
      success: true,
      data: safeSerialize(updated),
      message: 'Customer berhasil diperbarui',
    });
  } catch (err) {
    next(err);
  }
});

// ============ DELETE CUSTOMER ============
customersRouter.delete('/:id', async (req, res, next) => {
  try {
    const { isCS, userId } = getCsContext(req);
    if (isCS && !userId) {
      return res.status(403).json({ success: false, message: 'Identitas CS tidak valid' });
    }

    const id = BigInt(req.params.id);
    const existing = await prisma.customers.findFirst({
      where: { id, deleted_at: null },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Customer tidak ditemukan' });
    }

    if (isCS && existing.sales_id !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki akses untuk menghapus customer ini',
      });
    }

    await prisma.customers.update({
      where: { id },
      data: { deleted_at: new Date() },
    });

    await createAuditLog({
      action: 'DELETE',
      entityType: 'Customer',
      entityId: id,
      module: 'Customers',
      details: `Menghapus customer: ${existing.name} (${existing.email})`,
      data: { name: existing.name, email: existing.email },
      req,
    });

    res.json({ success: true, message: 'Customer berhasil dihapus' });
  } catch (err) {
    next(err);
  }
});

// ============ CUSTOMER PICS SUB-ROUTES ============
async function assertCustomerAccess(req, customerId) {
  const { isCS, userId } = getCsContext(req);
  if (isCS && !userId) return { errorStatus: 403, message: 'Identitas CS tidak valid' };

  const customer = await prisma.customers.findFirst({
    where: { id: customerId, deleted_at: null },
  });
  if (!customer) return { errorStatus: 404, message: 'Customer tidak ditemukan' };
  if (isCS && customer.sales_id !== userId) {
    return { errorStatus: 403, message: 'Anda tidak memiliki akses ke customer ini' };
  }
  return { customer };
}

customersRouter.get('/:id/pics', async (req, res, next) => {
  try {
    const customerId = BigInt(req.params.id);
    const check = await assertCustomerAccess(req, customerId);
    if (check.errorStatus) {
      return res.status(check.errorStatus).json({ success: false, message: check.message });
    }

    const pics = await prisma.customer_pics.findMany({
      where: { customer_id: customerId, deleted_at: null },
      orderBy: [{ is_primary: 'desc' }, { created_at: 'desc' }],
    });

    res.json({ success: true, data: safeSerialize(pics) });
  } catch (err) {
    next(err);
  }
});

customersRouter.post('/:id/pics', async (req, res, next) => {
  try {
    const customerId = BigInt(req.params.id);
    const check = await assertCustomerAccess(req, customerId);
    if (check.errorStatus) {
      return res.status(check.errorStatus).json({ success: false, message: check.message });
    }

    const { name, position, email, phone, is_primary, is_active, notes } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(422).json({ success: false, message: 'Nama PIC wajib diisi' });
    }

    const pic = await prisma.$transaction(async (tx) => {
      if (is_primary) {
        await tx.customer_pics.updateMany({
          where: { customer_id: customerId, deleted_at: null },
          data: { is_primary: false },
        });
      }

      return tx.customer_pics.create({
        data: {
          customer_id: customerId,
          name: String(name).trim(),
          position: position ? String(position).trim() : null,
          email: email ? String(email).trim() : null,
          phone: phone ? String(phone).trim() : null,
          is_primary: Boolean(is_primary),
          is_active: is_active !== undefined ? Boolean(is_active) : true,
          notes: notes ? String(notes).trim() : null,
        },
      });
    });

    res.status(201).json({
      success: true,
      data: safeSerialize(pic),
      message: 'PIC berhasil ditambahkan',
    });
  } catch (err) {
    next(err);
  }
});

customersRouter.put('/:id/pics/:picId', async (req, res, next) => {
  try {
    const customerId = BigInt(req.params.id);
    const picId = BigInt(req.params.picId);
    const check = await assertCustomerAccess(req, customerId);
    if (check.errorStatus) {
      return res.status(check.errorStatus).json({ success: false, message: check.message });
    }

    const existingPic = await prisma.customer_pics.findFirst({
      where: { id: picId, customer_id: customerId, deleted_at: null },
    });
    if (!existingPic) {
      return res.status(404).json({ success: false, message: 'PIC tidak ditemukan' });
    }

    const { name, position, email, phone, is_primary, is_active, notes } = req.body || {};

    const updated = await prisma.$transaction(async (tx) => {
      if (is_primary) {
        await tx.customer_pics.updateMany({
          where: { customer_id: customerId, deleted_at: null, NOT: { id: picId } },
          data: { is_primary: false },
        });
      }

      return tx.customer_pics.update({
        where: { id: picId },
        data: {
          ...(name !== undefined ? { name: String(name).trim() } : {}),
          ...(position !== undefined ? { position: position ? String(position).trim() : null } : {}),
          ...(email !== undefined ? { email: email ? String(email).trim() : null } : {}),
          ...(phone !== undefined ? { phone: phone ? String(phone).trim() : null } : {}),
          ...(is_primary !== undefined ? { is_primary: Boolean(is_primary) } : {}),
          ...(is_active !== undefined ? { is_active: Boolean(is_active) } : {}),
          ...(notes !== undefined ? { notes: notes ? String(notes).trim() : null } : {}),
          updated_at: new Date(),
        },
      });
    });

    res.json({
      success: true,
      data: safeSerialize(updated),
      message: 'PIC berhasil diperbarui',
    });
  } catch (err) {
    next(err);
  }
});

customersRouter.delete('/:id/pics/:picId', async (req, res, next) => {
  try {
    const customerId = BigInt(req.params.id);
    const picId = BigInt(req.params.picId);
    const check = await assertCustomerAccess(req, customerId);
    if (check.errorStatus) {
      return res.status(check.errorStatus).json({ success: false, message: check.message });
    }

    const existingPic = await prisma.customer_pics.findFirst({
      where: { id: picId, customer_id: customerId, deleted_at: null },
    });
    if (!existingPic) {
      return res.status(404).json({ success: false, message: 'PIC tidak ditemukan' });
    }

    await prisma.customer_pics.update({
      where: { id: picId },
      data: { deleted_at: new Date() },
    });

    res.json({ success: true, message: 'PIC berhasil dihapus' });
  } catch (err) {
    next(err);
  }
});
const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const roles = require('../middleware/roles');
const wrap = require('../lib/async');
const { validateRut, normalizeRut } = require('../lib/rut');

const router = express.Router();
const ROLES = ['CLIENT', 'WAREHOUSE', 'DRIVER', 'ADMIN'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SELECT = { id: true, email: true, name: true, role: true, phone: true, company: true, createdAt: true };

router.get('/', auth, roles(['ADMIN']), wrap(async (req, res) => {
  const where = ROLES.includes(req.query.role) ? { role: req.query.role } : undefined;
  res.json(await prisma.user.findMany({ where, select: SELECT, orderBy: { createdAt: 'desc' } }));
}));

// Solo ADMIN puede crear usuarios con cualquier rol (bodega, chofer, otros admin)
router.post('/', auth, roles(['ADMIN']), wrap(async (req, res) => {
  const { password, role, rut, phone, company } = req.body || {};
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Email inválido' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: 'La contraseña debe tener entre 8 y 72 caracteres' });
  }
  if (name.length < 2) return res.status(400).json({ error: 'Nombre inválido' });
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Rol inválido' });
  if (rut && !validateRut(rut)) return res.status(400).json({ error: 'RUT inválido' });

  try {
    const user = await prisma.user.create({
      data: {
        email, name, role,
        password: await bcrypt.hash(password, 10),
        rut: rut ? normalizeRut(rut) : null,
        phone: phone || null,
        company: company || null
      },
      select: SELECT
    });
    res.status(201).json(user);
  } catch (e) {
    if (e.code === 'P2002') return res.status(409).json({ error: 'Email o RUT ya registrado' });
    throw e;
  }
}));

module.exports = router;

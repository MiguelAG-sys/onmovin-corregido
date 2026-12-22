const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const authMiddleware = require('../middleware/auth');
const wrap = require('../lib/async');
const { validateRut, normalizeRut } = require('../lib/rut');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sign = (user) => jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
const clean = (v) => (typeof v === 'string' ? v.trim() : '');

// Registro público: SIEMPRE crea usuarios CLIENT. Los demás roles los crea un ADMIN (POST /api/users)
router.post('/register', wrap(async (req, res) => {
  const { password, rut, phone, company } = req.body || {};
  const email = clean(req.body?.email).toLowerCase();
  const name = clean(req.body?.name);

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Email inválido' });
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: 'La contraseña debe tener entre 8 y 72 caracteres' });
  }
  if (name.length < 2 || name.length > 100) return res.status(400).json({ error: 'Nombre inválido' });
  const rutRaw = clean(rut);
  if (rutRaw && !validateRut(rutRaw)) return res.status(400).json({ error: 'RUT inválido' });

  const hashed = await bcrypt.hash(password, 10);
  let user;
  try {
    user = await prisma.user.create({
      data: {
        email,
        password: hashed,
        name,
        rut: rutRaw ? normalizeRut(rutRaw) : null,
        phone: clean(phone) || null,
        company: clean(company) || null,
        role: 'CLIENT'
      }
    });
  } catch (e) {
    if (e.code === 'P2002') return res.status(409).json({ error: 'Email o RUT ya registrado' });
    throw e;
  }
  res.status(201).json({ token: sign(user), user: { id: user.id, email: user.email, name: user.name, role: user.role } });
}));

router.post('/login', wrap(async (req, res) => {
  const email = clean(req.body?.email).toLowerCase();
  const password = req.body?.password;
  const user = email && typeof password === 'string' ? await prisma.user.findUnique({ where: { email } }) : null;
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }
  res.json({ token: sign(user), user: { id: user.id, email: user.email, name: user.name, role: user.role } });
}));

router.get('/me', authMiddleware, wrap(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    select: { id: true, email: true, name: true, role: true, phone: true, company: true }
  });
  if (!user) return res.status(401).json({ error: 'Usuario no existe' });
  res.json(user);
}));

module.exports = router;

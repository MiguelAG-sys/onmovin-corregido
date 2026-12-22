const express = require('express');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const roles = require('../middleware/roles');
const wrap = require('../lib/async');

const router = express.Router();
const ROUTE_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED'];

// Crear ruta (admin / bodega)
router.post('/', auth, roles(['ADMIN', 'WAREHOUSE']), wrap(async (req, res) => {
  const { name, date, packageIds, driverId } = req.body || {};
  if (!name || typeof name !== 'string') return res.status(400).json({ error: 'Nombre de ruta requerido' });
  const when = new Date(date);
  if (Number.isNaN(when.getTime())) return res.status(400).json({ error: 'Fecha inválida' });
  if (!Array.isArray(packageIds) || packageIds.length === 0) {
    return res.status(400).json({ error: 'Debes indicar al menos un paquete' });
  }
  if (driverId) {
    const driver = await prisma.user.findUnique({ where: { id: driverId } });
    if (!driver || driver.role !== 'DRIVER') return res.status(400).json({ error: 'driverId no corresponde a un chofer' });
  }
  const route = await prisma.route.create({
    data: {
      name: name.trim(),
      date: when,
      driverId: driverId || null,
      packages: { connect: packageIds.map((id) => ({ id })) }
    },
    include: { packages: true, driver: { select: { name: true } } }
  });
  res.status(201).json(route);
}));

// Todas las rutas (admin / bodega)
router.get('/', auth, roles(['ADMIN', 'WAREHOUSE']), wrap(async (req, res) => {
  const routes = await prisma.route.findMany({
    orderBy: { date: 'desc' },
    take: 100,
    include: { driver: { select: { name: true } }, _count: { select: { packages: true } } }
  });
  res.json(routes);
}));

// Mis rutas (chofer): sin descripción ni RUT
router.get('/my', auth, roles(['DRIVER']), wrap(async (req, res) => {
  const routes = await prisma.route.findMany({
    where: { driverId: req.user.id, status: { not: 'COMPLETED' } },
    orderBy: { date: 'asc' },
    include: {
      packages: {
        select: {
          id: true, trackingNumber: true, recipientName: true, recipientPhone: true,
          recipientAddress: true, status: true, type: true
        }
      }
    }
  });
  res.json(routes);
}));

// Actualizar ruta: el chofer solo cambia el estado de SU ruta; el admin puede más campos
router.patch('/:id', auth, roles(['DRIVER', 'ADMIN']), wrap(async (req, res) => {
  const route = await prisma.route.findUnique({ where: { id: req.params.id } });
  if (!route) return res.status(404).json({ error: 'Ruta no encontrada' });
  if (req.user.role === 'DRIVER' && route.driverId !== req.user.id) {
    return res.status(403).json({ error: 'Esta ruta no es tuya' });
  }

  const data = {};
  if (req.body?.status !== undefined) {
    if (!ROUTE_STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Estado de ruta inválido' });
    data.status = req.body.status;
  }
  if (req.user.role === 'ADMIN') {
    if (typeof req.body?.name === 'string' && req.body.name.trim()) data.name = req.body.name.trim();
    if (typeof req.body?.optimized === 'boolean') data.optimized = req.body.optimized;
    if (req.body?.driverId !== undefined) {
      if (req.body.driverId === null) data.driverId = null;
      else {
        const driver = await prisma.user.findUnique({ where: { id: req.body.driverId } });
        if (!driver || driver.role !== 'DRIVER') return res.status(400).json({ error: 'driverId no corresponde a un chofer' });
        data.driverId = driver.id;
      }
    }
  }
  if (Object.keys(data).length === 0) return res.status(400).json({ error: 'Nada que actualizar' });

  res.json(await prisma.route.update({ where: { id: route.id }, data }));
}));

module.exports = router;

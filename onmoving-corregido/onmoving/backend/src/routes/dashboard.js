const express = require('express');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const roles = require('../middleware/roles');
const wrap = require('../lib/async');

const router = express.Router();

router.get('/', auth, roles(['ADMIN']), wrap(async (req, res) => {
  const [total, pending, inTransit, delivered, failed] = await Promise.all([
    prisma.package.count(),
    prisma.package.count({ where: { status: 'PENDING' } }),
    prisma.package.count({ where: { status: 'OUT_FOR_DELIVERY' } }),
    prisma.package.count({ where: { status: 'DELIVERED' } }),
    prisma.package.count({ where: { status: 'FAILED' } })
  ]);
  const recent = await prisma.package.findMany({
    take: 10,
    orderBy: { updatedAt: 'desc' },
    select: { trackingNumber: true, status: true, recipientName: true, updatedAt: true }
  });
  res.json({ total, pending, inTransit, delivered, failed, recent });
}));

module.exports = router;

// Cliente único de Prisma para toda la app (evita abrir un pool por cada archivo de rutas)
const { PrismaClient } = require('@prisma/client');

module.exports = new PrismaClient();

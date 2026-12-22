// Envuelve handlers async para que cualquier error llegue al manejador global
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

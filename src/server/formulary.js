'use strict';
// S4.07c (E4.7): formulary routes. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET  /api/coding/formulary?state=            current version of each product            (coding.formulary.read: admin, doctor, nurse)
//   GET  /api/coding/formulary/:id               one product                                (coding.formulary.read)
//   POST /api/coding/formulary                   { product }  a new product, proposed, no code   (coding.review: doctor)
//   POST /api/coding/formulary/:id/review        { action: approve|edit|reject, code?, expectedVersion }   (coding.review: doctor)
// To propose a code, the screen uses GET /api/terminology/medications?q= (RxNorm). The server looks the code up again when it is saved
// and writes the display and the release itself. The reviewer's name is the signed-in user, never taken from the caller, so nobody can
// review in another person's name. Permission is checked first (403 before the body is judged); every call leaves one audit row.
// S4.07b: the permission matrix is in src/auth/permissions.js (option C).
const { authorizeCoding } = require('../auth/guard');
const F = require('../store/formulary');
const { ValidationError, NotFoundError } = require('../store/resources');

const bodyOf = (req) => (req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {});

function formularyRoutes(pool) {
  return (api) => {
    api.get('/coding/formulary', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.formulary.read');
      const state = req.query.state;
      if (state !== undefined && typeof state !== 'string') throw new ValidationError('state must be one of ' + F.STATES.join(', '));
      res.json({ products: await F.list(pool, { state }) });
    });

    api.get('/coding/formulary/:id', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.formulary.read');
      const p = await F.get(pool, req.params.id);
      if (!p) throw new NotFoundError('no such formulary product');
      res.json({ product: p });
    });

    api.post('/coding/formulary', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.review');
      res.status(201).json({ product: await F.add(pool, bodyOf(req)) });
    });

    api.post('/coding/formulary/:id/review', async (req, res) => {
      await authorizeCoding(pool, req.user, 'coding.review');
      const body = bodyOf(req);
      if ('reviewer' in body) throw new ValidationError('the reviewer is the signed-in user; do not send a name');
      res.json({ product: await F.review(pool, req.params.id, { ...body, reviewer: req.user.username }) });
    });
  };
}

module.exports = { formularyRoutes };

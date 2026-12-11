'use strict';
// S8.12a (E7.1): FHIR export of one patient's whole chart. PROTOTYPE. Synthetic data only. Not for clinical use.
//   GET /api/patients/:id/fhir-export   doctor only (`chart.export`, one audit row per call, refusals too)
// The body is a `collection` Bundle of every clinical record type the EMR stores about that patient (permissions.js CLINICAL: Patient first, then the
// other types in a fixed order, each by id), latest version of each record, records entered in error left out. It is IDENTIFIED (real ids, names): it
// is a medical record, so it is a download with `Cache-Control: no-store`, never sent anywhere by the EMR. Practitioner and Organization are not
// about one patient and are not included. Every type is permission checked first; a refusal returns nothing. Nothing is stored or changed.
const { authorizeChartExport } = require('../auth/guard');
const { buildPatientBundle } = require('../vcf/bundle');
const { TYPES } = require('../auth/permissions');

const CHART_TYPES = Object.freeze(TYPES.filter((t) => t !== 'Practitioner' && t !== 'Organization'));

const fhirExportRoutes = (pool) => (api) => {
  api.get('/patients/:id/fhir-export', async (req, res) => {
    const patientId = req.params.id;
    await authorizeChartExport(pool, req.user, patientId);       // role first, so a refused role gets nothing and learns nothing
    const bundle = await buildPatientBundle(pool, req.user, patientId, CHART_TYPES);
    res.set('Content-Type', 'application/fhir+json; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="chart-${patientId}.json"`);
    res.set('Cache-Control', 'no-store');
    res.send(JSON.stringify(bundle, null, 2));
  });
};

module.exports = { fhirExportRoutes, CHART_TYPES };

'use strict';
// S12.16: the size limit of one file on the Import tab, in bytes. Only POST /api/import/stage may carry a body this large; every other
// route keeps the 1 MB JSON limit. public/import.js holds the same number for its screen check (test/import-limit.test.js keeps them equal).
const IMPORT_MAX_BYTES = 10 * 1000 * 1000;
const IMPORT_TOO_LARGE = 'The file is larger than 10 MB, the import limit.';
const API_TOO_LARGE = 'The request is larger than 1 MB.';
module.exports = { IMPORT_MAX_BYTES, IMPORT_TOO_LARGE, API_TOO_LARGE };

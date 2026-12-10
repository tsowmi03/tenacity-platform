"use strict";

// RES-162. The tests run with RESOURCE_LOG_STRICT=1, where a field the log
// does not keep throws. A test of the redaction itself passes such a field on
// purpose, and runs here, as production does, with the field left out.
async function lenientLog(fn) {
  const was = process.env.RESOURCE_LOG_STRICT;
  process.env.RESOURCE_LOG_STRICT = "0";
  try { return await fn(); } finally {
    if (was === undefined) delete process.env.RESOURCE_LOG_STRICT;
    else process.env.RESOURCE_LOG_STRICT = was;
  }
}

module.exports = { lenientLog };

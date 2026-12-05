import { listDocuments, limitQuery, orderBy, timestampToIso, where } from "./firestoreReads";

function normalizeAuditLog(id, data = {}) {
  return {
    id,
    ...data,
    createdAtIso: timestampToIso(data.createdAt),
  };
}

export function listRecentAuditLogs(max = 50) {
  return listDocuments("adminAuditLogs", {
    constraints: [orderBy("createdAt", "desc"), limitQuery(max)],
    normalize: normalizeAuditLog,
  });
}

/** The entries recorded before a moment, newest first: the next page of the log. */
export function listAuditLogsBefore(before, max = 200) {
  return listDocuments("adminAuditLogs", {
    constraints: [where("createdAt", "<", before), orderBy("createdAt", "desc"), limitQuery(max)],
    normalize: normalizeAuditLog,
  });
}

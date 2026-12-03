import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../AuthProvider";
import {
  LEAD_NOTE_MAX,
  LEAD_STATUSES,
  leadSourceLabel,
  leadStatusLabel,
  leadStatusTone,
  listLeads,
  updateLead,
} from "../backend/leadsApi";
import Badge from "../components/Badge";
import Button from "../components/Button";
import EmptyState from "../components/EmptyState";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import Table from "../components/Table";
import { useToast } from "../components/ToastProvider";

const PAGE_SIZE = 20;

function formatDate(iso) {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/**
 * Leads (AWP-29): every enquiry from the website, saved before its email is
 * sent, with a status that follows the family from first contact to enrolment.
 */
export default function LeadsPage() {
  const toast = useToast();
  const { user, isAdmin } = useAuth();

  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadKey, setLoadKey] = useState(0);

  const [tab, setTab] = useState("new");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [detail, setDetail] = useState(null);
  const [draftStatus, setDraftStatus] = useState("new");
  const [draftNote, setDraftNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setError("");
      if (!user) {
        setError("You must be signed in to view leads.");
        return;
      }
      if (!isAdmin) {
        setError('Access denied: requires admin role ("role: admin").');
        return;
      }

      setBusy(true);
      try {
        const data = await listLeads();
        if (!cancelled) setRows(data);
      } catch (e) {
        console.error(e);
        if (!cancelled) setError(e?.message || "Failed to load leads.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, loadKey]);

  useEffect(() => {
    setPage(1);
  }, [tab, search]);

  const counts = useMemo(() => {
    const tally = { all: rows.length };
    LEAD_STATUSES.forEach((status) => {
      tally[status.code] = 0;
    });
    rows.forEach((row) => {
      tally[row.status] += 1;
    });
    return tally;
  }, [rows]);

  // A lead whose email never arrived has not been seen by anyone unless the
  // portal says so.
  const unsentNew = useMemo(
    () =>
      rows.filter((row) => row.emailStatus === "failed" && row.status === "new")
        .length,
    [rows]
  );

  const visibleRows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (tab !== "all" && row.status !== tab) return false;
      if (!term) return true;
      return [row.name, row.email, row.phone, row.reason, row.message, row.note].some(
        (field) => String(field || "").toLowerCase().includes(term)
      );
    });
  }, [rows, tab, search]);

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageRows = visibleRows.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  function openDetail(row) {
    setDetail(row);
    setDraftStatus(row.status);
    setDraftNote(row.note);
  }

  async function handleSave() {
    if (!detail) return;
    setSaving(true);
    try {
      await updateLead(detail.id, { status: draftStatus, note: draftNote });
      toast.success("Lead updated.");
      setDetail(null);
      setLoadKey((key) => key + 1);
    } catch (e) {
      console.error(e);
      toast.error(e?.message || "Could not update this lead.");
    } finally {
      setSaving(false);
    }
  }

  const unchanged =
    detail && draftStatus === detail.status && draftNote.trim() === detail.note.trim();

  const columns = [
    {
      key: "name",
      header: "Name",
      render: (row) => (
        <div className="row-meta">
          <span className="primary">{row.name || "(No name)"}</span>
          <span className="secondary">{row.phone || row.email}</span>
        </div>
      ),
    },
    {
      key: "reason",
      header: "Asked about",
      render: (row) => (
        <div className="row-meta">
          <span>{row.reason || "-"}</span>
          <span className="secondary">{leadSourceLabel(row.source)}</span>
        </div>
      ),
    },
    {
      key: "received",
      header: "Received",
      render: (row) => formatDate(row.createdAtIso),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className="row gap-2" style={{ flexWrap: "wrap" }}>
          <Badge tone={leadStatusTone(row.status)}>{leadStatusLabel(row.status)}</Badge>
          {row.emailStatus === "failed" ? (
            <Badge tone="danger">Email not sent</Badge>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle="Every enquiry from the website, saved before its email is sent. Move each one along as you call, book a trial and enrol."
        crumbs={[{ label: "Overview", href: "/" }, { label: "Leads" }]}
      />

      {error ? (
        <div className="banner banner-danger">
          <div>
            <div className="banner-title">Could not load leads</div>
            <div>{error}</div>
          </div>
        </div>
      ) : null}

      {!error && unsentNew > 0 ? (
        <div className="banner banner-danger">
          <div>
            <div className="banner-title">
              {unsentNew} new {unsentNew === 1 ? "lead was" : "leads were"} not emailed
            </div>
            <div>
              The website could not send the enquiry email, so{" "}
              {unsentNew === 1 ? "this lead is" : "these leads are"} only here.
              Call {unsentNew === 1 ? "the family" : "each family"}, then check
              the website&apos;s email settings.
            </div>
          </div>
        </div>
      ) : null}

      {!error ? (
        <>
          <div className="grid grid-3">
            <StatCard icon="list" label="Enquiries" value={counts.all} foot="All time" />
            <StatCard
              icon="clock"
              label="Trials booked"
              value={counts.trial_booked}
              foot="Waiting on a trial lesson"
            />
            <StatCard
              icon="check-circle"
              label="Enrolled"
              value={counts.enrolled}
              foot={
                counts.all
                  ? `${Math.round((counts.enrolled / counts.all) * 100)}% of enquiries`
                  : "No enquiries yet"
              }
            />
          </div>

          <div className="tabs">
            {[...LEAD_STATUSES, { code: "all", label: "All" }].map((status) => (
              <button
                className={`tab ${tab === status.code ? "active" : ""}`}
                disabled={busy}
                key={status.code}
                onClick={() => setTab(status.code)}
                type="button"
              >
                {status.label}
                <span className="count">{counts[status.code] || 0}</span>
              </button>
            ))}
          </div>

          <div className="filter-bar">
            <div className="field-search grow">
              <Icon className="search-icon" name="search" size={16} />
              <input
                aria-label="Search leads"
                className="input"
                placeholder="Search by name, phone, email or message"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div>
                <h3>Leads</h3>
                <div className="card-sub">
                  {visibleRows.length} matching lead
                  {visibleRows.length === 1 ? "" : "s"}
                </div>
              </div>
              <Badge tone="brand" dot>
                Live data
              </Badge>
            </div>

            <div className="card-body flush">
              {busy ? <div className="route-inline-state">Loading leads...</div> : null}

              {!busy ? (
                visibleRows.length === 0 ? (
                  <EmptyState icon="list" title="No leads here">
                    {rows.length === 0
                      ? "Enquiries from the website will appear here as they arrive."
                      : "No leads match this status or search."}
                  </EmptyState>
                ) : (
                  <>
                    <Table
                      columns={columns}
                      getRowKey={(row) => row.id}
                      onRowClick={openDetail}
                      rows={pageRows}
                    />
                    {totalPages > 1 ? (
                      <div className="row gap-2 pagination">
                        <Button
                          disabled={currentPage <= 1}
                          onClick={() => setPage(currentPage - 1)}
                          variant="secondary"
                        >
                          Previous
                        </Button>
                        <span className="cell-muted">
                          Page {currentPage} of {totalPages}
                        </span>
                        <Button
                          disabled={currentPage >= totalPages}
                          onClick={() => setPage(currentPage + 1)}
                          variant="secondary"
                        >
                          Next
                        </Button>
                      </div>
                    ) : null}
                  </>
                )
              ) : null}
            </div>
          </div>
        </>
      ) : null}

      {detail ? (
        <Modal
          open
          busy={saving}
          title={detail.name || "Lead"}
          subtitle={`${leadSourceLabel(detail.source)} - received ${formatDate(
            detail.createdAtIso
          )}`}
          onClose={() => {
            if (!saving) setDetail(null);
          }}
          footer={null}
        >
          {detail.emailStatus === "failed" ? (
            <div className="banner banner-danger" style={{ marginBottom: 16 }}>
              <div>
                The email for this lead was not sent. It has only been seen here.
              </div>
            </div>
          ) : null}

          <dl className="dlist compact">
            <dt>Phone</dt>
            <dd>{detail.phone ? <a href={`tel:${detail.phone}`}>{detail.phone}</a> : "-"}</dd>
            <dt>Email</dt>
            <dd>
              {detail.email ? <a href={`mailto:${detail.email}`}>{detail.email}</a> : "-"}
            </dd>
            <dt>Asked about</dt>
            <dd>{detail.reason || "-"}</dd>
            {detail.preferredDays.length ? (
              <>
                <dt>Days that suit</dt>
                <dd>{detail.preferredDays.join(", ")}</dd>
              </>
            ) : null}
          </dl>

          {detail.message ? (
            <div style={{ marginTop: 16 }}>
              <div className="label mb-2">
                {detail.source === "no_suitable_time"
                  ? "Times that suit"
                  : "Message from the family"}
              </div>
              <div className="card-sub" style={{ whiteSpace: "pre-wrap" }}>
                {detail.message}
              </div>
            </div>
          ) : null}

          <div style={{ marginTop: 20 }}>
            <label className="label mb-2" htmlFor="lead-status">
              Status
            </label>
            <select
              className="select"
              disabled={saving}
              id="lead-status"
              onChange={(e) => setDraftStatus(e.target.value)}
              value={draftStatus}
            >
              {LEAD_STATUSES.map((status) => (
                <option key={status.code} value={status.code}>
                  {status.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginTop: 16 }}>
            <label className="label mb-2" htmlFor="lead-note">
              Note
            </label>
            <textarea
              className="textarea"
              disabled={saving}
              id="lead-note"
              maxLength={LEAD_NOTE_MAX}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="For example: called Tuesday, trial booked for Thursday 5pm."
              rows={4}
              value={draftNote}
            />
          </div>

          <div
            className="row gap-2"
            style={{ justifyContent: "flex-end", marginTop: 24 }}
          >
            <Button disabled={saving} onClick={() => setDetail(null)} variant="secondary">
              Close
            </Button>
            <Button disabled={unchanged} loading={saving} onClick={handleSave}>
              Save
            </Button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

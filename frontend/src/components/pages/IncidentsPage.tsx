import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMapContext } from '@/context/MapContext';
import { useAuthContext } from '@/context/AuthContext';
import { api } from '@/services/api';
import type { Incident, IncidentSummary, LookupResult, MaterialType, IncidentStatus } from '../../../../shared/api-types';

const PAGE_SIZE = 20;

const STATUS_OPTIONS: { value: IncidentStatus | ''; label: string }[] = [
  { value: '', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'closed', label: 'Closed' },
];

const MATERIAL_OPTIONS: { value: MaterialType | ''; label: string }[] = [
  { value: '', label: 'All materials' },
  { value: 'oil_fuel', label: 'Petroleum / Oil' },
  { value: 'chemical_hazmat', label: 'Chemical / Industrial' },
  { value: 'sewage', label: 'Sewage / Wastewater' },
  { value: 'unknown_other', label: 'Unknown / Other' },
];

const MATERIAL_LABELS: Record<string, string> = {
  oil_fuel: 'Petroleum / Oil',
  chemical_hazmat: 'Chemical',
  sewage: 'Sewage',
  unknown_other: 'Unknown',
};

const STATUS_CLASS: Record<string, string> = {
  open: 'status-open',
  under_review: 'status-pending',
  closed: 'status-closed',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function IncidentsPage() {
  const { dispatch } = useMapContext();
  const { authState } = useAuthContext();
  const navigate = useNavigate();
  const canEdit = authState.userRole === 'responder' || authState.userRole === 'admin';

  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters — applied only when user clicks Filter (via fetchKey)
  const [status, setStatus] = useState('');
  const [material, setMaterial] = useState('');
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');
  const [page, setPage] = useState(0);
  const [fetchKey, setFetchKey] = useState(0);

  // Refs to read current filter values inside the effect without depending on them
  const filtersRef = { status, material, since, until };

  // Status update
  const [updating, setUpdating] = useState<string | null>(null);
  const [closeModalId, setCloseModalId] = useState<string | null>(null);
  const [closureReport, setClosureReport] = useState('');
  const [closureError, setClosureError] = useState<string | null>(null);

  useEffect(() => {
    const { status: s, material: m, since: sinceVal, until: untilVal } = filtersRef;
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.getWithHeaders<IncidentSummary[]>(`/incidents?${new URLSearchParams({
      ...(s && { status: s }),
      ...(m && { material: m }),
      ...(sinceVal && { since: new Date(sinceVal).toISOString() }),
      ...(untilVal && { until: new Date(untilVal + 'T23:59:59').toISOString() }),
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
    }).toString()}`)
      .then(({ data, headers }) => {
        if (!cancelled) {
          setIncidents(data);
          const count = headers.get('X-Total-Count');
          if (count) setTotalCount(parseInt(count, 10));
        }
      })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load incidents.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, fetchKey]);

  function handleFilter() {
    setPage(0);
    setFetchKey((k) => k + 1);
  }

  function handleClear() {
    setStatus('');
    setMaterial('');
    setSince('');
    setUntil('');
    setPage(0);
    setFetchKey((k) => k + 1);
  }

  async function handleMarkReview(id: string) {
    setUpdating(id);
    try {
      const updated = await api.patch<IncidentSummary>(`/incidents/${id}`, { status: 'under_review' });
      setIncidents((prev) => prev.map((inc) => inc.id === id ? updated : inc));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setUpdating(null);
    }
  }

  async function handleClose() {
    if (!closeModalId) return;
    setClosureError(null);
    setUpdating(closeModalId);
    try {
      const updated = await api.patch<IncidentSummary>(`/incidents/${closeModalId}`, {
        status: 'closed',
        closure_report: closureReport,
      });
      setIncidents((prev) => prev.map((inc) => inc.id === closeModalId ? updated : inc));
      setCloseModalId(null);
      setClosureReport('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to close incident.';
      if (msg.includes('422')) {
        setClosureError('A closure report is required.');
      } else {
        setClosureError(msg);
      }
    } finally {
      setUpdating(null);
    }
  }

  async function handleLookup(id: string) {
    setUpdating(id);
    try {
      const inc = await api.get<Incident>(`/incidents/${id}`);
      const lookupResult = await api.post<LookupResult>('/lookup', {
        location: inc.location,
        material: inc.material,
        quantity_gallons: inc.quantity_gallons,
        buffer_radius_m: inc.buffer_radius_m,
      });
      dispatch({ type: 'SET_PIN', payload: { lat: inc.location.lat, lon: inc.location.lon, address: inc.location.address } });
      if (inc.buffer_radius_m) dispatch({ type: 'SET_BUFFER', payload: inc.buffer_radius_m });
      dispatch({
        type: 'SET_SPILL_DETAILS',
        payload: {
          material: inc.material,
          materialDetail: inc.material_detail,
          quantity: inc.quantity,
          quantityUnit: inc.quantity_unit,
          quantityGallons: inc.quantity_gallons,
          waterBody: inc.water_body,
          timeObserved: inc.time_observed,
          reporterName: inc.reporter_name,
          notes: inc.notes,
        },
      });
      dispatch({ type: 'SET_LOOKUP_RESULT', payload: lookupResult });
      navigate('/results');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run lookup.');
    } finally {
      setUpdating(null);
    }
  }

  return (
    <main className="main">
      <div className="breadcrumb">
        <Link to="/">Home</Link> <span className="sep">/</span>
        <Link to="/">Public Works</Link> <span className="sep">/</span>
        <Link to="/">Spill Response</Link> <span className="sep">/</span>
        <span>Incident History</span>
      </div>

      <div className="page-header">
        <div>
          <h2 className="page-title">Incident History</h2>
          <p className="page-subtitle">
            {loading ? 'Loading...' : `${incidents.length} of ${totalCount} incident${totalCount !== 1 ? 's' : ''}`}
          </p>
        </div>
        <Link to="/" className="btn btn-primary">&#9888; Report New Spill</Link>
      </div>

      {/* FILTER BAR */}
      <div className="filter-bar">
        <div className="filter-group">
          <label className="filter-label">Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label className="filter-label">Material</label>
          <select value={material} onChange={(e) => setMaterial(e.target.value)}>
            {MATERIAL_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="filter-group">
          <label className="filter-label">From</label>
          <input type="date" value={since} onChange={(e) => setSince(e.target.value)} />
        </div>
        <div className="filter-group">
          <label className="filter-label">To</label>
          <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        </div>
        <div className="filter-actions">
          <button className="btn btn-secondary btn-sm" onClick={handleClear}>Clear</button>
          <button className="btn btn-primary btn-sm" onClick={handleFilter}>Filter</button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger">
          <span className="alert-icon">&#9888;</span>
          <div>{error}</div>
        </div>
      )}

      {/* DATA TABLE */}
      <table className="data-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Water Body</th>
            <th>Material</th>
            <th>Quantity</th>
            <th>Status</th>
            <th>Reporter</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {!loading && incidents.length === 0 && (
            <tr><td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>No incidents found.</td></tr>
          )}
          {loading && (
            <tr><td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>Loading...</td></tr>
          )}
          {incidents.map((inc) => (
            <tr key={inc.id}>
              <td>{formatDate(inc.time_observed)}</td>
              <td className="location-cell">{inc.water_body || '-'}</td>
              <td className="material-cell">{MATERIAL_LABELS[inc.material] || inc.material}</td>
              <td>{inc.quantity_gallons != null ? `${inc.quantity_gallons} gal` : '-'}</td>
              <td>
                <span className={`status-badge ${STATUS_CLASS[inc.status] || ''}`}>
                  {inc.status === 'under_review' ? 'Under Review' : inc.status.charAt(0).toUpperCase() + inc.status.slice(1)}
                </span>
              </td>
              <td>
                <div>{inc.reporter_name}</div>
                {inc.reporter_phone && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    <a href={`tel:${inc.reporter_phone.replace(/\D/g, '')}`}>{inc.reporter_phone}</a>
                  </div>
                )}
              </td>
              <td className="actions-cell">
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={updating === inc.id}
                  onClick={() => handleLookup(inc.id)}
                >
                  {updating === inc.id ? '...' : 'Lookup'}
                </button>
                {canEdit && inc.status === 'open' && (
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={updating === inc.id}
                    onClick={() => handleMarkReview(inc.id)}
                  >
                    Review
                  </button>
                )}
                {canEdit && (inc.status === 'open' || inc.status === 'under_review') && (
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={updating === inc.id}
                    onClick={() => { setCloseModalId(inc.id); setClosureReport(''); setClosureError(null); }}
                  >
                    Close
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* PAGINATION */}
      <div className="table-footer">
        <span>
          Page {page + 1} of {Math.max(1, Math.ceil(totalCount / PAGE_SIZE))}
          {totalCount > 0 && ` (${totalCount} total)`}
        </span>
        <div className="pagination">
          <button
            className="btn btn-secondary btn-sm"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            &laquo; Prev
          </button>
          <button
            className="btn btn-secondary btn-sm"
            disabled={(page + 1) * PAGE_SIZE >= totalCount}
            onClick={() => setPage((p) => p + 1)}
          >
            Next &raquo;
          </button>
        </div>
      </div>

      {/* CLOSE MODAL */}
      {closeModalId && (
        <div className="modal-overlay" onClick={() => setCloseModalId(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Close Incident</h3>
            <p style={{ color: 'var(--text-muted)', margin: '8px 0 16px' }}>
              A closure report is required to close this incident.
            </p>
            {closureError && (
              <div className="alert alert-danger" style={{ marginBottom: '12px' }}>
                <span className="alert-icon">&#9888;</span>
                <div>{closureError}</div>
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Closure Report <span className="required">*</span></label>
              <textarea
                rows={5}
                placeholder="Summary of response actions taken, findings, remediation status, and any follow-up required..."
                value={closureReport}
                onChange={(e) => setClosureReport(e.target.value)}
              />
            </div>
            <div className="form-actions">
              <button
                className="btn btn-primary"
                disabled={!closureReport.trim() || updating === closeModalId}
                onClick={handleClose}
              >
                {updating === closeModalId ? 'Closing...' : 'Close Incident'}
              </button>
              <button className="btn btn-secondary" onClick={() => setCloseModalId(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

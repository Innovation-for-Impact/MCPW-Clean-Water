import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/services/api';
import type { IncidentSummary, MaterialType, IncidentStatus } from '../../../../shared/api-types';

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
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [status, setStatus] = useState('');
  const [material, setMaterial] = useState('');
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');
  const [page, setPage] = useState(0);

  const fetchIncidents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (material) params.set('material', material);
      if (since) params.set('since', new Date(since).toISOString());
      if (until) params.set('until', new Date(until + 'T23:59:59').toISOString());
      params.set('limit', String(PAGE_SIZE));
      params.set('offset', String(page * PAGE_SIZE));
      const qs = params.toString();
      const data = await api.get<IncidentSummary[]>(`/incidents?${qs}`);
      setIncidents(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load incidents.');
    } finally {
      setLoading(false);
    }
  }, [status, material, since, until, page]);

  useEffect(() => { fetchIncidents(); }, [fetchIncidents]);

  function handleFilter() {
    if (page === 0) {
      fetchIncidents();
    } else {
      setPage(0); // useEffect will fetch when page changes
    }
  }

  function handleClear() {
    setStatus('');
    setMaterial('');
    setSince('');
    setUntil('');
    if (page !== 0) {
      setPage(0);
    } else {
      fetchIncidents();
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
            {loading ? 'Loading...' : `${incidents.length} incident${incidents.length !== 1 ? 's' : ''} shown`}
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
          </tr>
        </thead>
        <tbody>
          {!loading && incidents.length === 0 && (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>No incidents found.</td></tr>
          )}
          {loading && (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>Loading...</td></tr>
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
              <td>{inc.reporter_name}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* PAGINATION */}
      <div className="table-footer">
        <span>
          Page {page + 1}
          {incidents.length === PAGE_SIZE && ' (more available)'}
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
            disabled={incidents.length < PAGE_SIZE}
            onClick={() => setPage((p) => p + 1)}
          >
            Next &raquo;
          </button>
        </div>
      </div>
    </main>
  );
}

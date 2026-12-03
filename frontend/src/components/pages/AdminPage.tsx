import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/services/api';
import type { IncidentSummary, ContactResponse } from '../../../../shared/api-types';

interface HealthStatus {
  status: string;
  db: string;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function AdminPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [incidents, setIncidents] = useState<IncidentSummary[]>([]);
  const [contacts, setContacts] = useState<ContactResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    async function load() {
      setLoading(true);
      const results = await Promise.allSettled([
        api.get<HealthStatus>('/health'),
        api.get<IncidentSummary[]>('/incidents?limit=5'),
        api.get<ContactResponse[]>('/contacts?limit=500'),
      ]);

      if (results[0].status === 'fulfilled') {
        setHealth(results[0].value);
      } else {
        setHealthError(true);
      }
      if (results[1].status === 'fulfilled') {
        setIncidents(results[1].value);
      }
      if (results[2].status === 'fulfilled') {
        setContacts(results[2].value);
      }
      setNow(Date.now());
      setLoading(false);
    }
    load();
  }, []);

  const totalContacts = contacts.length;
  const verifiedContacts = contacts.filter((c) => {
    if (!c.last_verified) return false;
    const daysAgo = (now - new Date(c.last_verified).getTime()) / (1000 * 60 * 60 * 24);
    return daysAgo < 180; // verified within 6 months
  }).length;
  const verifyPct = totalContacts > 0 ? Math.round((verifiedContacts / totalContacts) * 100) : 0;
  const staleContacts = contacts.filter((c) => {
    if (!c.last_verified) return true;
    const daysAgo = (now - new Date(c.last_verified).getTime()) / (1000 * 60 * 60 * 24);
    return daysAgo >= 180;
  });

  const openCount = incidents.filter((i) => i.status === 'open').length;

  const dbOk = health?.db === 'connected';
  const apiOk = health?.status === 'ok';

  return (
    <main className="main">
      <div className="breadcrumb">
        <Link to="/">Home</Link> <span className="sep">/</span>
        <Link to="/">Public Works</Link> <span className="sep">/</span>
        <Link to="/">Spill Response</Link> <span className="sep">/</span>
        <span>Admin Dashboard</span>
      </div>

      <h2 className="page-title">Admin Dashboard</h2>
      <p className="page-subtitle">
        {loading ? 'Loading...' : `System overview \u00B7 ${new Date(now).toLocaleString()}`}
      </p>

      {/* STATS */}
      <div className="stats-row">
        <div className="stat-item">
          <div className="stat-value">{loading ? '-' : incidents.length > 0 ? incidents.length + '+' : '0'}</div>
          <div className="stat-label">Recent Incidents</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{loading ? '-' : openCount}</div>
          <div className="stat-label">Open Incidents</div>
        </div>
        <div className="stat-item">
          <div className="stat-value">{loading ? '-' : staleContacts.length}</div>
          <div className="stat-label">Contacts Need Verification</div>
        </div>
      </div>

      {/* TWO-COL: RECENT INCIDENTS + VERIFICATION */}
      <div className="two-col">
        <div>
          <div className="section-header">
            <span className="section-title">Recent Incidents</span>
            <Link to="/incidents" className="btn btn-secondary btn-sm">View All</Link>
          </div>
          <table className="compact-table">
            <thead>
              <tr><th>Date</th><th>Location</th><th>Status</th></tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Loading...</td></tr>
              )}
              {!loading && incidents.length === 0 && (
                <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No incidents recorded yet.</td></tr>
              )}
              {incidents.map((inc) => (
                <tr key={inc.id}>
                  <td>{formatDate(inc.time_observed)}</td>
                  <td style={{ fontWeight: 600, color: 'var(--navy)' }}>{inc.water_body || inc.material}</td>
                  <td>
                    <span className={`status-badge ${inc.status === 'open' ? 'status-open' : inc.status === 'under_review' ? 'status-pending' : 'status-closed'}`}>
                      {inc.status === 'under_review' ? 'Review' : inc.status.charAt(0).toUpperCase() + inc.status.slice(1)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <div className="section-header">
            <span className="section-title">Contact Verification Status</span>
          </div>

          {totalContacts > 0 && (
            <div className="progress-section">
              <div className="progress-header">
                <span className="progress-label">{verifiedContacts} of {totalContacts} contacts verified</span>
                <span className="progress-value">{verifyPct}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${verifyPct}%` }} />
              </div>
            </div>
          )}

          {staleContacts.length === 0 && !loading && (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', padding: '8px 0' }}>All contacts are up to date.</p>
          )}
          {staleContacts.slice(0, 8).map((c) => (
            <div key={c.id} className="verify-item">
              <div>
                <div className="verify-name">{c.agency}</div>
                <div className="verify-org">{c.jurisdiction_scope || c.jurisdiction_id}</div>
              </div>
              <span className={`verify-badge ${c.last_verified ? 'verify-stale' : 'verify-missing'}`}>
                {c.last_verified ? 'Stale' : 'Never Verified'}
              </span>
            </div>
          ))}
          {staleContacts.length > 8 && (
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '8px' }}>
              +{staleContacts.length - 8} more need verification
            </p>
          )}
        </div>
      </div>

      {/* SYSTEM HEALTH */}
      <div className="section-header">
        <span className="section-title">System Health</span>
      </div>
      <div className="health-row">
        <div className="health-item">
          <span className={`health-dot ${healthError ? 'health-dot-red' : apiOk ? 'health-dot-green' : 'health-dot-amber'}`} />
          <div>
            <div className="health-label">API Server</div>
            <div className="health-detail">
              {healthError ? 'Unreachable' : apiOk ? 'Healthy' : 'Checking...'}
            </div>
          </div>
        </div>
        <div className="health-item">
          <span className={`health-dot ${healthError ? 'health-dot-red' : dbOk ? 'health-dot-green' : 'health-dot-amber'}`} />
          <div>
            <div className="health-label">Database</div>
            <div className="health-detail">
              {healthError ? 'Unknown' : dbOk ? 'Connected' : 'Checking...'}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/services/api';
import type { RuleResponse, ContactResponse } from '../../../../shared/api-types';

const JURISDICTION_LABELS: Record<string, string> = {
  county: 'County-wide',
  municipality: 'Municipality',
  subwatershed: 'Subwatershed',
  shoreline: 'Shoreline',
};

const MATERIAL_LABELS: Record<string, string> = {
  oil_fuel: 'Petroleum / Oil',
  chemical_hazmat: 'Chemical / Hazmat',
  sewage: 'Sewage',
  unknown_other: 'Unknown',
};

const DEADLINE_CLASS: Record<string, string> = {
  Immediate: 'deadline-immediate',
};

function getDeadlineClass(deadline: string | null | undefined): string {
  if (!deadline) return 'deadline-immediate';
  if (deadline in DEADLINE_CLASS) return DEADLINE_CLASS[deadline];
  if (deadline.includes('24')) return 'deadline-24h';
  if (deadline.includes('As needed') || deadline.includes('As directed')) return 'deadline-asneeded';
  return 'deadline-30d';
}

export default function RulesPage() {
  const [rules, setRules] = useState<RuleResponse[]>([]);
  const [contacts, setContacts] = useState<Map<number, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterJurisdiction, setFilterJurisdiction] = useState('');
  const [filterMaterial, setFilterMaterial] = useState('');

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get<RuleResponse[]>('/rules?limit=500'),
      api.get<ContactResponse[]>('/contacts?limit=500'),
    ])
      .then(([rulesData, contactsData]) => {
        setRules(rulesData);
        const map = new Map<number, string>();
        for (const c of contactsData) {
          map.set(c.id, c.agency);
        }
        setContacts(map);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load rules.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = rules.filter((r) => {
    if (filterJurisdiction && r.jurisdiction_type !== filterJurisdiction) return false;
    if (filterMaterial && r.material !== filterMaterial) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => a.priority - b.priority);

  const jurisdictionTypes = [...new Set(rules.map((r) => r.jurisdiction_type))];
  const materialTypes = [...new Set(rules.map((r) => r.material).filter(Boolean))];

  return (
    <main className="main">
      <div className="breadcrumb">
        <Link to="/">Home</Link> <span className="sep">/</span>
        <Link to="/">Spill Response</Link> <span className="sep">/</span>
        <span>Notification Rules</span>
      </div>

      <h2 className="page-title">Notification Rules</h2>
      <p className="page-subtitle">
        {loading ? 'Loading...' : `${sorted.length} rule${sorted.length !== 1 ? 's' : ''} shown`}
        {!loading && sorted.length !== rules.length && ` of ${rules.length} total`}
      </p>

      <div className="callout">
        <span className="callout-icon">&#9432;</span>
        <span>
          Rules determine which contacts are notified when a spill is reported.
          They match based on jurisdiction type, material, and spill size.
          Rules are evaluated automatically during the lookup process.
          Sources: MCPWO Spill Response Protocol (2018), Red Run Drain Spill Response (Sept 2026).
        </span>
      </div>

      {/* FILTER BAR */}
      <div className="filter-bar">
        <div className="filter-group">
          <label className="filter-label">Jurisdiction</label>
          <select value={filterJurisdiction} onChange={(e) => setFilterJurisdiction(e.target.value)}>
            <option value="">All jurisdictions</option>
            {jurisdictionTypes.map((j) => (
              <option key={j} value={j}>{JURISDICTION_LABELS[j] || j}</option>
            ))}
          </select>
        </div>
        <div className="filter-group">
          <label className="filter-label">Material</label>
          <select value={filterMaterial} onChange={(e) => setFilterMaterial(e.target.value)}>
            <option value="">All materials</option>
            {materialTypes.map((m) => (
              <option key={m} value={m!}>{MATERIAL_LABELS[m!] || m}</option>
            ))}
          </select>
        </div>
        <div className="filter-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => { setFilterJurisdiction(''); setFilterMaterial(''); }}>Clear</button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger">
          <span className="alert-icon">&#9888;</span>
          <div>{error}</div>
        </div>
      )}

      <table className="data-table">
        <thead>
          <tr>
            <th>Jurisdiction</th>
            <th>Material</th>
            <th>Threshold</th>
            <th>Contact</th>
            <th>Deadline</th>
            <th>Legal Citation</th>
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>Loading...</td></tr>
          )}
          {!loading && sorted.length === 0 && (
            <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>No rules found.</td></tr>
          )}
          {sorted.map((rule) => (
            <tr key={rule.id}>
              <td>
                <span className={`layer-badge badge-${rule.jurisdiction_type === 'municipality' ? 'muni' : rule.jurisdiction_type === 'subwatershed' ? 'ws' : rule.jurisdiction_type}`}>
                  {JURISDICTION_LABELS[rule.jurisdiction_type] || rule.jurisdiction_type}
                </span>
              </td>
              <td>{rule.material ? MATERIAL_LABELS[rule.material] || rule.material : 'Any'}</td>
              <td>{rule.size_threshold != null ? `${rule.size_threshold} gal` : '—'}</td>
              <td>{contacts.get(rule.contact_id) || `Contact #${rule.contact_id}`}</td>
              <td>
                <span className={`deadline-badge ${getDeadlineClass(rule.deadline)}`}>
                  {rule.deadline || 'Immediate'}
                </span>
              </td>
              <td className="citation-cell">{rule.legal_citation || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

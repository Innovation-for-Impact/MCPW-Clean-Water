import { Link, Navigate } from 'react-router-dom';
import MapPanel from '@/components/MapPanel';
import SpillPin from '@/components/SpillPin';
import ImpactBuffer from '@/components/ImpactBuffer';
import SearchWidget from '@/components/SearchWidget';
import JurisdictionHighlight from '@/components/JurisdictionHighlight';
import ContactCard from '@/components/ContactCard';
import { useMapContext } from '@/context/MapContext';
import { formatCoordinate } from '@/utils/coordinates';
import type { SpillDetails } from '@/context/types';

const MATERIAL_LABELS: Record<string, string> = {
  oil_fuel: 'Petroleum / Oil',
  chemical_hazmat: 'Chemical / Industrial',
  sewage: 'Sewage / Wastewater',
  unknown_other: 'Unknown / Other',
};

const WATER_BODY_LABELS: Record<string, string> = {
  lake_st_clair: 'Lake St. Clair',
  clinton_river: 'Clinton River',
  tributary: 'Tributary',
  county_drain: 'County Drain',
  storm_sewer: 'Storm Sewer',
  unknown: 'Unknown',
};

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function SpillDetailsSummary({ details }: { details: SpillDetails }) {
  return (
    <div className="summary-bar" style={{ marginTop: '12px' }}>
      <div className="summary-item">
        <div className="summary-label">Material</div>
        <div className="summary-value">
          {MATERIAL_LABELS[details.material] || details.material}
          {details.materialDetail && ` — ${details.materialDetail}`}
        </div>
      </div>
      {details.quantity != null && details.quantity > 0 && (
        <div className="summary-item">
          <div className="summary-label">Quantity</div>
          <div className="summary-value">
            {details.quantity} {details.quantityUnit || 'gal'}
            {details.quantityGallons != null && details.quantityUnit !== 'gal' && ` (${Math.round(details.quantityGallons)} gal)`}
          </div>
        </div>
      )}
      {details.waterBody && details.waterBody !== 'unknown' && (
        <div className="summary-item">
          <div className="summary-label">Water Body</div>
          <div className="summary-value">{WATER_BODY_LABELS[details.waterBody] || details.waterBody}</div>
        </div>
      )}
      {details.timeObserved && (
        <div className="summary-item">
          <div className="summary-label">Time Observed</div>
          <div className="summary-value">{formatDateTime(details.timeObserved)}</div>
        </div>
      )}
      {details.reporterName && (
        <div className="summary-item">
          <div className="summary-label">Reporter</div>
          <div className="summary-value">{details.reporterName}</div>
        </div>
      )}
    </div>
  );
}

const LAYER_BADGE: Record<string, { className: string; label: string }> = {
  municipality: { className: 'badge-muni', label: 'Municipality' },
  subwatershed: { className: 'badge-ws', label: 'Subwatershed' },
  county: { className: 'badge-county', label: 'County' },
  shoreline: { className: 'badge-shore', label: 'Shoreline' },
};

export default function SpillResultsPage() {
  const { state } = useMapContext();
  const result = state.lookupResult;
  const spillDetails = state.spillDetails;

  // Redirect to intake if no result
  if (!result) return <Navigate to="/" replace />;

  const pin = state.pin;
  const locationLabel = pin?.address || (pin ? `${formatCoordinate(pin.lat)}, ${formatCoordinate(pin.lon)}` : '');

  return (
    <main className="main">
      <div className="breadcrumb">
        <Link to="/">Home</Link> <span className="sep">/</span>
        <Link to="/">Public Works</Link> <span className="sep">/</span>
        <Link to="/">Spill Response</Link> <span className="sep">/</span>
        <Link to="/">Report</Link> <span className="sep">/</span>
        <span>Results</span>
      </div>

      <h2 className="page-title">Spill Lookup Results</h2>
      <p className="page-subtitle">
        {result.jurisdictions.length} jurisdiction{result.jurisdictions.length !== 1 ? 's' : ''} found
        {result.downstream_path.length > 0 && ` \u00B7 ${result.downstream_path.length} downstream segment${result.downstream_path.length !== 1 ? 's' : ''}`}
      </p>

      {locationLabel && (
        <div className="summary-bar">
          <div className="summary-item">
            <div className="summary-label">Location</div>
            <div className="summary-value">{locationLabel}</div>
          </div>
          <div className="summary-item">
            <div className="summary-label">Buffer Radius</div>
            <div className="summary-value">{state.bufferRadiusM >= 1000 ? `${state.bufferRadiusM / 1000} km` : `${state.bufferRadiusM} m`}</div>
          </div>
          <div className="summary-item">
            <div className="summary-label">Contacts</div>
            <div className="summary-value">
              {result.response_contacts.length} response, {result.regulatory_contacts.length} regulatory
            </div>
          </div>
        </div>
      )}

      {spillDetails && <SpillDetailsSummary details={spillDetails} />}

      <MapPanel />
      <SpillPin />
      <ImpactBuffer />
      <SearchWidget />
      <JurisdictionHighlight />

      <div className="two-col">
        <div>
          <div className="section-title-bar">
            Jurisdictions Found <span className="section-count">{result.jurisdictions.length} layers</span>
          </div>
          {result.jurisdictions.map((j) => {
            const badge = LAYER_BADGE[j.layer] || { className: '', label: j.layer };
            return (
              <div key={j.jurisdiction_id} className="jurisdiction-item">
                <span className={`layer-badge ${badge.className}`}>{badge.label}</span>
                <span>{j.name}</span>
              </div>
            );
          })}
          {result.jurisdictions.length === 0 && (
            <p className="text-muted">No jurisdictions intersect this location.</p>
          )}
        </div>

        <div>
          <div className="section-title-bar">
            Downstream Path <span className="section-count">{result.downstream_path.length} segments</span>
          </div>
          {result.downstream_path.map((name, i) => (
            <div key={i}>
              {i > 0 && <div className="downstream-connector">&#8595;</div>}
              <div className="downstream-item">
                <span className="downstream-num">{i + 1}</span>
                <div>
                  <div className="downstream-name">{name}</div>
                </div>
              </div>
            </div>
          ))}
          {result.downstream_path.length === 0 && (
            <p className="text-muted">No downstream path found from this location.</p>
          )}
        </div>
      </div>

      {/* Required Contacts */}
      <div className="panels">
        <div>
          <div className="panel-header panel-header-response">
            <span className="panel-title panel-title-response">&#9888; Response - Act Now</span>
            <span className="panel-count">{result.response_contacts.length} contact{result.response_contacts.length !== 1 ? 's' : ''}</span>
          </div>
          {result.response_contacts.map((c) => (
            <ContactCard key={`resp-${c.agency}-${c.jurisdiction_id}`} contact={c} urgent />
          ))}
          {result.response_contacts.length === 0 && (
            <p className="text-muted" style={{ padding: '16px 0' }}>No response contacts for this location.</p>
          )}
        </div>

        <div>
          <div className="panel-header panel-header-regulatory">
            <span className="panel-title panel-title-regulatory">&#9432; Regulatory - Notify</span>
            <span className="panel-count">{result.regulatory_contacts.length} contact{result.regulatory_contacts.length !== 1 ? 's' : ''}</span>
          </div>
          {result.regulatory_contacts.map((c) => (
            <ContactCard key={`reg-${c.agency}-${c.jurisdiction_id}`} contact={c} />
          ))}
          {result.regulatory_contacts.length === 0 && (
            <p className="text-muted" style={{ padding: '16px 0' }}>No regulatory contacts for this location.</p>
          )}
        </div>
      </div>

      <div className="actions-bar">
        <Link to="/" className="btn btn-secondary">Report Another Spill</Link>
      </div>
    </main>
  );
}

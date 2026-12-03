import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useMapContext } from '@/context/MapContext';
import { formatCoordinate } from '@/utils/coordinates';
import { api } from '@/services/api';
import type { Contact, ContactResponse } from '../../../../shared/api-types';

function ContactCard({ contact, urgent }: { contact: Contact; urgent?: boolean }) {
  const deadlineClass = !contact.reporting_deadline
    ? 'deadline-immediate'
    : contact.reporting_deadline.includes('24')
      ? 'deadline-24h'
      : 'deadline-30d';
  const deadlineLabel = !contact.reporting_deadline ? 'Immediate' : contact.reporting_deadline;

  return (
    <div className={`contact-row ${urgent ? 'contact-row-response' : 'contact-row-regulatory'}`}>
      <div className="contact-top">
        <div>
          <div className="contact-name">{contact.agency}</div>
          {contact.jurisdiction_scope && <div className="contact-org">{contact.jurisdiction_scope}</div>}
        </div>
        <span className={`deadline-badge ${deadlineClass}`}>{deadlineLabel}</span>
      </div>
      {contact.notes && <div className="contact-title">{contact.notes}</div>}
      <div className="contact-actions">
        <a href={`tel:${contact.phone.replace(/\D/g, '')}`} className="contact-link contact-link-phone">
          <span className="contact-link-icon">&#9742;</span> {contact.phone}
        </a>
        {contact.after_hours_phone && (
          <a href={`tel:${contact.after_hours_phone.replace(/\D/g, '')}`} className="contact-link contact-link-phone">
            <span className="contact-link-icon">&#9742;</span> {contact.after_hours_phone} (after hrs)
          </a>
        )}
        {contact.email && (
          <a href={`mailto:${contact.email}`} className="contact-link contact-link-email">
            <span className="contact-link-icon">&#9993;</span> {contact.email}
          </a>
        )}
      </div>
      {contact.hours && <div className="contact-hours">{contact.hours}</div>}
    </div>
  );
}

// Adapts ContactResponse (from GET /contacts) to Contact shape
function toContact(c: ContactResponse): Contact {
  return {
    agency: c.agency,
    role: c.role === 'response' ? 'response' : 'regulatory',
    jurisdiction_id: c.jurisdiction_id,
    jurisdiction_scope: c.jurisdiction_scope ?? null,
    phone: c.phone,
    after_hours_phone: c.after_hours_phone ?? null,
    email: c.email ?? null,
    hours: c.hours ?? null,
    reporting_deadline: c.reporting_deadline ?? null,
    source_url: c.source_url,
    last_verified: c.last_verified,
    notes: c.notes ?? null,
  };
}

export default function ContactsPage() {
  const { state } = useMapContext();
  const result = state.lookupResult;

  // Standalone mode: fetch all contacts from API
  const [allContacts, setAllContacts] = useState<ContactResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLookupMode = !!result;

  useEffect(() => {
    if (isLookupMode) return;
    setLoading(true);
    api.get<ContactResponse[]>('/contacts?limit=500')
      .then(setAllContacts)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load contacts.'))
      .finally(() => setLoading(false));
  }, [isLookupMode]);

  // In lookup mode, use contacts from the result
  // In standalone mode, split fetched contacts by role
  const responseContacts = isLookupMode
    ? result.response_contacts
    : allContacts.filter((c) => c.role === 'response').map(toContact);
  const regulatoryContacts = isLookupMode
    ? result.regulatory_contacts
    : allContacts.filter((c) => c.role === 'regulatory').map(toContact);
  const totalContacts = responseContacts.length + regulatoryContacts.length;

  const pin = state.pin;
  const locationLabel = pin?.address || (pin ? `${formatCoordinate(pin.lat)}, ${formatCoordinate(pin.lon)}` : '');

  return (
    <main className="main">
      <div className="breadcrumb">
        <Link to="/">Home</Link> <span className="sep">/</span>
        <Link to="/">Spill Response</Link> <span className="sep">/</span>
        {isLookupMode ? (
          <>
            <Link to="/">Report</Link> <span className="sep">/</span>
            <Link to="/results">Results</Link> <span className="sep">/</span>
          </>
        ) : null}
        <span>Contacts</span>
      </div>

      <h2 className="page-title">
        {isLookupMode ? 'Required Contacts' : 'Contact Directory'}
      </h2>
      <p className="page-subtitle">
        {loading ? 'Loading...' : (
          isLookupMode
            ? `${totalContacts} contact${totalContacts !== 1 ? 's' : ''} for ${result.jurisdictions.length} jurisdiction${result.jurisdictions.length !== 1 ? 's' : ''}`
            : `${totalContacts} contact${totalContacts !== 1 ? 's' : ''} in directory`
        )}
      </p>

      {error && (
        <div className="alert alert-danger">
          <span className="alert-icon">&#9888;</span>
          <div>{error}</div>
        </div>
      )}

      {isLookupMode && locationLabel && (
        <div className="incident-bar">
          <div className="incident-detail">
            <span className="incident-detail-label">Location</span>{' '}
            <span className="incident-detail-value">{locationLabel}</span>
          </div>
          <div className="incident-detail">
            <span className="incident-detail-label">Jurisdictions</span>{' '}
            <span className="incident-detail-value">{result.jurisdictions.length}</span>
          </div>
          <div className="incident-detail">
            <span className="incident-detail-label">Total Contacts</span>{' '}
            <span className="incident-detail-value">{totalContacts}</span>
          </div>
        </div>
      )}

      <div className="panels">
        {/* RESPONSE PANEL */}
        <div>
          <div className="panel-header panel-header-response">
            <span className="panel-title panel-title-response">&#9888; Response - Act Now</span>
            <span className="panel-count">{responseContacts.length} contact{responseContacts.length !== 1 ? 's' : ''}</span>
          </div>
          {responseContacts.map((c) => (
            <ContactCard key={`resp-${c.agency}-${c.jurisdiction_id}`} contact={c} urgent />
          ))}
          {!loading && responseContacts.length === 0 && (
            <p className="text-muted" style={{ padding: '16px 0' }}>No response contacts{isLookupMode ? ' for this location' : ''}.</p>
          )}
        </div>

        {/* REGULATORY PANEL */}
        <div>
          <div className="panel-header panel-header-regulatory">
            <span className="panel-title panel-title-regulatory">&#9432; Regulatory - Notify</span>
            <span className="panel-count">{regulatoryContacts.length} contact{regulatoryContacts.length !== 1 ? 's' : ''}</span>
          </div>
          {regulatoryContacts.map((c) => (
            <ContactCard key={`reg-${c.agency}-${c.jurisdiction_id}`} contact={c} />
          ))}
          {!loading && regulatoryContacts.length === 0 && (
            <p className="text-muted" style={{ padding: '16px 0' }}>No regulatory contacts{isLookupMode ? ' for this location' : ''}.</p>
          )}
        </div>
      </div>

      <div className="actions-bar">
        {isLookupMode && <Link to="/results" className="btn btn-secondary">&#8592; Back to Results</Link>}
        <Link to="/" className="btn btn-secondary">{isLookupMode ? 'Report Another Spill' : 'Report a Spill'}</Link>
      </div>
    </main>
  );
}

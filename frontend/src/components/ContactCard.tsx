import type { Contact } from '../../../shared/api-types';

function getDeadlineClass(dl: string | null | undefined): string {
  if (!dl || dl.toLowerCase().includes('immediate')) return 'deadline-immediate';
  if (dl.includes('24')) return 'deadline-24h';
  if (dl.includes('As needed') || dl.includes('As directed')) return 'deadline-asneeded';
  return 'deadline-30d';
}

export default function ContactCard({ contact, urgent }: { contact: Contact; urgent?: boolean }) {
  const dl = contact.reporting_deadline;
  const deadlineClass = getDeadlineClass(dl);
  const deadlineLabel = dl || 'Immediate';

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

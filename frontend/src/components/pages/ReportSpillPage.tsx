import MapPanel from '@/components/MapPanel';
import SpillPin from '@/components/SpillPin';
import ImpactBuffer from '@/components/ImpactBuffer';
import SearchWidget from '@/components/SearchWidget';
import JurisdictionHighlight from '@/components/JurisdictionHighlight';
import { useSpillForm } from '@/hooks/useSpillForm';
import type { MaterialType, QuantityUnit, WaterBodyType } from '../../../../shared/api-types';

const MATERIAL_OPTIONS: { value: MaterialType; label: string }[] = [
  { value: 'oil_fuel', label: 'Petroleum / Oil' },
  { value: 'chemical_hazmat', label: 'Chemical / Industrial' },
  { value: 'sewage', label: 'Sewage / Wastewater' },
  { value: 'unknown_other', label: 'Unknown / Other' },
];

const WATER_BODY_OPTIONS: { value: WaterBodyType; label: string }[] = [
  { value: 'lake_st_clair', label: 'Lake St. Clair' },
  { value: 'clinton_river', label: 'Clinton River' },
  { value: 'tributary', label: 'Tributary' },
  { value: 'county_drain', label: 'County Drain' },
  { value: 'storm_sewer', label: 'Storm Sewer' },
  { value: 'unknown', label: 'Unknown' },
];

const UNIT_OPTIONS: QuantityUnit[] = ['gal', 'bbl', 'L', 'lb'];

export default function ReportSpillPage() {
  const form = useSpillForm();

  return (
    <main className="main">
      <div className="breadcrumb">
        <a href="#">Home</a> <span className="sep">/</span>
        <a href="#">Public Works</a> <span className="sep">/</span>
        <a href="#">Spill Response</a> <span className="sep">/</span>
        <span>Report</span>
      </div>

      <h2 className="page-title">Report a Spill</h2>
      <p className="page-subtitle">
        Enter spill details below. Required fields are marked with an asterisk.
        The system will identify affected jurisdictions and required contacts.
      </p>

      {form.formError && (
        <div className="alert alert-danger">
          <span className="alert-icon">&#9888;</span>
          <div>{form.formError}</div>
        </div>
      )}

      {form.cercla?.required && (
        <div className="alert alert-warning">
          <span className="alert-icon">&#9888;</span>
          <div>
            <strong>Federal reporting may be required.</strong>{' '}
            {form.cercla.note}
          </div>
        </div>
      )}

      <div className="section-header">
        <span className="section-title">Spill Details</span>
        <span className="section-badge">Required</span>
      </div>

      <form onSubmit={form.handleSubmit}>
        <fieldset disabled={form.submitting}>
          <div className="form-group">
            <label className="form-label">Location <span className="required">*</span></label>
            <div className="location-row">
              <input
                type="text"
                placeholder="e.g. 15 Mile Rd and Van Dyke Ave, Sterling Heights"
                value={form.addressInput}
                onChange={(e) => form.setAddressInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); form.handleGeocode(); } }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={form.handleGeocode}
                disabled={form.geocoding || !form.addressInput.trim()}
              >
                {form.geocoding ? 'Locating...' : 'Locate'}
              </button>
            </div>
            {form.errors.location && <p className="form-error">{form.errors.location}</p>}
            <p className="form-hint">Type an address and press Enter, or click the map below to drop a pin.</p>
          </div>
        </fieldset>

        <MapPanel />
        <SpillPin />
        <ImpactBuffer />
        <SearchWidget />
        <JurisdictionHighlight />

        <fieldset disabled={form.submitting}>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Material <span className="required">*</span></label>
              <select value={form.material} onChange={(e) => form.setMaterial(e.target.value as MaterialType | '')}>
                <option value="" disabled>Select material type...</option>
                {MATERIAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              {form.errors.material && <p className="form-error">{form.errors.material}</p>}
            </div>
            <div className="form-group">
              <label className="form-label">Estimated Quantity</label>
              <div className="input-group">
                <input
                  type="number"
                  placeholder="Amount"
                  min="0"
                  step="any"
                  value={form.quantity}
                  onChange={(e) => form.setQuantity(e.target.value)}
                />
                <select value={form.quantityUnit} onChange={(e) => form.setQuantityUnit(e.target.value as QuantityUnit)}>
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
              <p className="form-hint">Best estimate - used for buffer radius and federal reporting threshold.</p>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Material Detail</label>
              <input
                type="text"
                placeholder="e.g. diesel, gasoline, chlorine"
                value={form.materialDetail}
                onChange={(e) => form.setMaterialDetail(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Receiving Water Body</label>
              <select value={form.waterBody} onChange={(e) => form.setWaterBody(e.target.value as WaterBodyType | '')}>
                <option value="">Select if known...</option>
                {WATER_BODY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Time Observed</label>
              <input
                type="datetime-local"
                value={form.timeObserved}
                onChange={(e) => form.setTimeObserved(e.target.value)}
              />
              <p className="form-hint">When the spill was first discovered. Defaults to now if left blank.</p>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              placeholder="Additional details: when it was discovered, source, flow direction, weather conditions, responders on scene..."
              value={form.notes}
              onChange={(e) => form.setNotes(e.target.value)}
            />
          </div>

          <div className="section-header">
            <span className="section-title">Reporter Information</span>
            <span className="section-badge">Required</span>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Reporter Name <span className="required">*</span></label>
              <input
                type="text"
                placeholder="Full name"
                value={form.reporterName}
                onChange={(e) => form.setReporterName(e.target.value)}
              />
              {form.errors.reporterName && <p className="form-error">{form.errors.reporterName}</p>}
            </div>
            <div className="form-group">
              <label className="form-label">Reporter Phone <span className="required">*</span></label>
              <input
                type="tel"
                placeholder="(586) 469-5325"
                value={form.reporterPhone}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
                  if (digits.length <= 3) form.setReporterPhone(digits);
                  else if (digits.length <= 6) form.setReporterPhone(`(${digits.slice(0, 3)}) ${digits.slice(3)}`);
                  else form.setReporterPhone(`(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`);
                }}
              />
              {form.errors.reporterPhone && <p className="form-error">{form.errors.reporterPhone}</p>}
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary btn-lg" disabled={form.submitting}>
              {form.submitLabel}
            </button>
            <button type="button" className="btn btn-secondary" onClick={form.handleReset} disabled={form.submitting}>
              Clear Form
            </button>
          </div>
        </fieldset>
      </form>

      <div className="section-divider">OR - PASTE A FULL REPORT</div>

      <div className="section-header">
        <span className="section-title">Auto-Fill from Text</span>
        <span className="section-badge">Optional</span>
      </div>

      <div className="callout">
        <span className="callout-icon">&#9432;</span>
        <span>
          Paste a free-text spill report or dispatch notes below. The parser will extract
          location, material, quantity, and other fields automatically. You can review and
          edit before submitting.
        </span>
      </div>

      {form.parseSuccess && (
        <div className="alert alert-success">
          <span className="alert-icon">&#10003;</span>
          <div>Fields auto-filled from parsed text. Review the form above and submit when ready.</div>
        </div>
      )}

      <div className="form-group">
        <label className="form-label">Raw Spill Report Text</label>
        <textarea
          rows={6}
          placeholder="Example: About 150 gallons of diesel fuel spilling into Red Run Drain near 15 Mile Rd and Van Dyke Ave, Sterling Heights; oil sheen visible on water surface. Discovered about 2 hours ago. Source appears to be leaking tanker truck at adjacent lot. DPW on scene."
          value={form.rawText}
          onChange={(e) => { form.setRawText(e.target.value); form.setParseSuccess(false); }}
          disabled={form.parsing}
        />
      </div>

      <div className="form-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={form.handleParse}
          disabled={form.parsing || !form.rawText.trim()}
        >
          {form.parsing ? 'Parsing...' : '\u2699 Parse & Auto-Fill Fields'}
        </button>
      </div>
    </main>
  );
}

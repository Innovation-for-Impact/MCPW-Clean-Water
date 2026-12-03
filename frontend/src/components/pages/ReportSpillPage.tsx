import { useState, useEffect, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import MapPanel from '@/components/MapPanel';
import SpillPin from '@/components/SpillPin';
import ImpactBuffer from '@/components/ImpactBuffer';
import SearchWidget from '@/components/SearchWidget';
import JurisdictionHighlight from '@/components/JurisdictionHighlight';
import { useMapContext } from '@/context/MapContext';
import { formatCoordinate } from '@/utils/coordinates';
import { computeBufferRadius } from '@/utils/bufferTable';
import { convertToGallons } from '@/utils/units';
import { checkCercla } from '@/utils/cercla';
import { api } from '@/services/api';
import type {
  MaterialType,
  QuantityUnit,
  WaterBodyType,
  ParseResponse,
  Incident,
  LookupResult,
} from '../../../../shared/api-types';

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

interface FormErrors {
  location?: string;
  material?: string;
  reporterName?: string;
  reporterPhone?: string;
}

export default function ReportSpillPage() {
  const { state, dispatch } = useMapContext();
  const navigate = useNavigate();

  // Form fields
  const [material, setMaterial] = useState<MaterialType | ''>('');
  const [materialDetail, setMaterialDetail] = useState('');
  const [quantity, setQuantity] = useState<string>('');
  const [quantityUnit, setQuantityUnit] = useState<QuantityUnit>('gal');
  const [waterBody, setWaterBody] = useState<WaterBodyType | ''>('');
  const [timeObserved, setTimeObserved] = useState('');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [rawText, setRawText] = useState('');

  // UI state
  const [errors, setErrors] = useState<FormErrors>({});
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'saving' | 'lookup'>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const [parseSuccess, setParseSuccess] = useState(false);

  // Derived values
  const quantityNum = quantity ? parseFloat(quantity) : null;
  const quantityGallons = quantityNum && quantityNum > 0 ? convertToGallons(quantityNum, quantityUnit) : null;
  const cercla = material ? checkCercla(material, quantityGallons) : null;

  // Task 3: Update buffer radius when quantity changes
  useEffect(() => {
    const radius = computeBufferRadius(quantityGallons);
    dispatch({ type: 'SET_BUFFER', payload: radius });
  }, [quantityGallons, dispatch]);

  const locationDisplay = state.pin
    ? `${formatCoordinate(state.pin.lat)}, ${formatCoordinate(state.pin.lon)}${state.pin.address ? ` (${state.pin.address})` : ''}`
    : '';

  function validate(): FormErrors {
    const errs: FormErrors = {};
    if (!state.pin) errs.location = 'Drop a pin on the map or enter coordinates.';
    if (!material) errs.material = 'Select a material type.';
    if (!reporterName.trim()) errs.reporterName = 'Reporter name is required.';
    if (!reporterPhone.trim()) errs.reporterPhone = 'Reporter phone is required.';
    return errs;
  }

  // Task 2: Parse & Auto-Fill
  async function handleParse() {
    if (!rawText.trim()) return;
    setParsing(true);
    setFormError(null);
    setParseSuccess(false);
    try {
      const result = await api.post<ParseResponse>('/incidents/parse', { text: rawText });
      if (result.material) setMaterial(result.material as MaterialType);
      if (result.material_detail) setMaterialDetail(result.material_detail);
      if (result.quantity != null) setQuantity(String(result.quantity));
      if (result.quantity_unit) setQuantityUnit(result.quantity_unit as QuantityUnit);
      if (result.water_body) setWaterBody(result.water_body as WaterBodyType);
      if (result.time_observed) setTimeObserved(result.time_observed.slice(0, 16)); // datetime-local format
      if (result.location && 'lat' in result.location && 'lon' in result.location) {
        dispatch({
          type: 'SET_PIN',
          payload: {
            lat: result.location.lat as number,
            lon: result.location.lon as number,
            address: result.address_hint || null,
          },
        });
      }
      setParseSuccess(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to parse text.');
    } finally {
      setParsing(false);
    }
  }

  // Tasks 5 + 6: Submit incident then run lookup
  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    setSubmitPhase('saving');
    try {
      const payload = {
        location: {
          lat: state.pin!.lat,
          lon: state.pin!.lon,
          address: state.pin!.address || null,
        },
        water_body: waterBody || 'unknown',
        material: material as MaterialType,
        material_detail: materialDetail || null,
        quantity: quantityNum,
        quantity_unit: quantityUnit,
        quantity_gallons: quantityGallons,
        time_observed: timeObserved || new Date().toISOString(),
        reporter_name: reporterName.trim(),
        reporter_phone: reporterPhone.trim(),
        notes: notes || null,
        buffer_radius_m: computeBufferRadius(quantityGallons),
      };

      await api.post<Incident>('/incidents', payload);

      // Task 6: Run lookup and navigate to results
      setSubmitPhase('lookup');
      const lookupResult = await api.post<LookupResult>('/lookup', {
        location: payload.location,
        material: payload.material,
        quantity_gallons: payload.quantity_gallons,
        buffer_radius_m: payload.buffer_radius_m,
      });

      dispatch({ type: 'SET_LOOKUP_RESULT', payload: lookupResult });
      navigate('/results');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Submission failed.';
      if (msg.includes('429')) {
        setFormError('Too many requests. Please wait a moment and try again.');
      } else if (msg.includes('401') || msg.includes('403')) {
        setFormError('You do not have permission to submit incidents. Responder role or higher required.');
      } else {
        setFormError(msg);
      }
    } finally {
      setSubmitting(false);
      setSubmitPhase('idle');
    }
  }

  function handleReset() {
    setMaterial('');
    setMaterialDetail('');
    setQuantity('');
    setQuantityUnit('gal');
    setWaterBody('');
    setTimeObserved('');
    setReporterName('');
    setReporterPhone('');
    setNotes('');
    setRawText('');
    setErrors({});
    setFormError(null);
    setParseSuccess(false);
    dispatch({ type: 'CLEAR_PIN' });
    dispatch({ type: 'CLEAR_LOOKUP_RESULT' });
  }

  const submitLabel = submitPhase === 'saving'
    ? 'Submitting...'
    : submitPhase === 'lookup'
      ? 'Looking up contacts...'
      : 'Submit Spill Report \u2192';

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

      {formError && (
        <div className="alert alert-danger">
          <span className="alert-icon">&#9888;</span>
          <div>{formError}</div>
        </div>
      )}

      {/* Task 7: CERCLA alert */}
      {cercla?.required && (
        <div className="alert alert-warning">
          <span className="alert-icon">&#9888;</span>
          <div>
            <strong>Federal reporting may be required.</strong>{' '}
            {cercla.note}
          </div>
        </div>
      )}

      <div className="section-header">
        <span className="section-title">Spill Details</span>
        <span className="section-badge">Required</span>
      </div>

      <form onSubmit={handleSubmit}>
        <fieldset disabled={submitting}>
          <div className="form-group">
            <label className="form-label">Location <span className="required">*</span></label>
            <div className="location-row">
              <input
                type="text"
                placeholder="Street address, intersection, or coordinates"
                value={locationDisplay}
                readOnly
              />
              <button type="button" className="btn btn-secondary btn-sm">
                &#9673; Click Map
              </button>
            </div>
            {errors.location && <p className="form-error">{errors.location}</p>}
            <p className="form-hint">Click the map below to drop a pin, or use the search bar on the map.</p>
          </div>

          <MapPanel />
          <SpillPin />
          <ImpactBuffer />
          <SearchWidget />
          <JurisdictionHighlight />

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Material <span className="required">*</span></label>
              <select value={material} onChange={(e) => setMaterial(e.target.value as MaterialType | '')}>
                <option value="" disabled>Select material type...</option>
                {MATERIAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              {errors.material && <p className="form-error">{errors.material}</p>}
            </div>
            <div className="form-group">
              <label className="form-label">Estimated Quantity</label>
              <div className="input-group">
                <input
                  type="number"
                  placeholder="Amount"
                  min="0"
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
                <select value={quantityUnit} onChange={(e) => setQuantityUnit(e.target.value as QuantityUnit)}>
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
                value={materialDetail}
                onChange={(e) => setMaterialDetail(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Receiving Water Body</label>
              <select value={waterBody} onChange={(e) => setWaterBody(e.target.value as WaterBodyType | '')}>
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
                value={timeObserved}
                onChange={(e) => setTimeObserved(e.target.value)}
              />
              <p className="form-hint">When the spill was first discovered. Defaults to now if left blank.</p>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              placeholder="Additional details: when it was discovered, source, flow direction, weather conditions, responders on scene..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
              />
              {errors.reporterName && <p className="form-error">{errors.reporterName}</p>}
            </div>
            <div className="form-group">
              <label className="form-label">Reporter Phone <span className="required">*</span></label>
              <input
                type="tel"
                placeholder="(555) 123-4567"
                value={reporterPhone}
                onChange={(e) => setReporterPhone(e.target.value)}
              />
              {errors.reporterPhone && <p className="form-error">{errors.reporterPhone}</p>}
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitLabel}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleReset} disabled={submitting}>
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

      {parseSuccess && (
        <div className="alert alert-success">
          <span className="alert-icon">&#10003;</span>
          <div>Fields auto-filled from parsed text. Review the form above and submit when ready.</div>
        </div>
      )}

      <div className="form-group">
        <label className="form-label">Raw Spill Report Text</label>
        <textarea
          rows={6}
          placeholder="Example: Received call at 14:30 regarding petroleum sheen on Red Run Drain near 12 Mile Rd and Gratiot Ave, Mt Clemens. Estimated 200 gallons of diesel fuel from overturned tanker. Material entering storm drain. DPW on scene."
          value={rawText}
          onChange={(e) => { setRawText(e.target.value); setParseSuccess(false); }}
          disabled={parsing}
        />
      </div>

      <div className="form-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleParse}
          disabled={parsing || !rawText.trim()}
        >
          {parsing ? 'Parsing...' : '\u2699 Parse & Auto-Fill Fields'}
        </button>
      </div>
    </main>
  );
}

import { useState, useEffect, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMapContext } from '@/context/MapContext';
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
} from '../../../shared/api-types';

interface FormErrors {
  location?: string;
  material?: string;
  reporterName?: string;
  reporterPhone?: string;
}

export function useSpillForm() {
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
  const [addressInput, setAddressInput] = useState('');
  const [geocoding, setGeocoding] = useState(false);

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

  useEffect(() => {
    const radius = computeBufferRadius(quantityGallons);
    dispatch({ type: 'SET_BUFFER', payload: radius });
  }, [quantityGallons, dispatch]);

  useEffect(() => {
    if (state.pin) {
      const display = state.pin.address
        ? `${state.pin.address} (${state.pin.lat.toFixed(6)}, ${state.pin.lon.toFixed(6)})`
        : `${state.pin.lat.toFixed(6)}, ${state.pin.lon.toFixed(6)}`;
      setAddressInput(display);
    }
  }, [state.pin]);

  async function handleGeocode() {
    const text = addressInput.trim();
    if (!text) return;
    setGeocoding(true);
    setFormError(null);
    try {
      const result = await api.post<ParseResponse>('/incidents/parse', { text });
      if (result.location && 'lat' in result.location && 'lon' in result.location) {
        dispatch({
          type: 'SET_PIN',
          payload: {
            lat: result.location.lat as number,
            lon: result.location.lon as number,
            address: result.address_hint || text,
          },
        });
      } else {
        setFormError('Could not geocode that address. Try a street address or intersection in Macomb County.');
      }
    } catch {
      setFormError('Geocoding failed. Try clicking the map instead.');
    } finally {
      setGeocoding(false);
    }
  }

  function validate(): FormErrors {
    const errs: FormErrors = {};
    if (!state.pin) errs.location = 'Drop a pin on the map or enter coordinates.';
    if (!material) errs.material = 'Select a material type.';
    if (!reporterName.trim()) errs.reporterName = 'Reporter name is required.';
    const phoneDigits = reporterPhone.replace(/\D/g, '');
    if (phoneDigits.length !== 10) errs.reporterPhone = 'Enter a 10-digit phone number.';
    return errs;
  }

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
      if (result.reporter_name) setReporterName(result.reporter_name);
      if (result.reporter_phone) setReporterPhone(result.reporter_phone);
      setNotes(rawText.trim());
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

      setSubmitPhase('lookup');
      const lookupResult = await api.post<LookupResult>('/lookup', {
        location: payload.location,
        material: payload.material,
        quantity_gallons: payload.quantity_gallons,
        buffer_radius_m: payload.buffer_radius_m,
      });

      dispatch({
        type: 'SET_SPILL_DETAILS',
        payload: {
          material: material as string,
          materialDetail: materialDetail || null,
          quantity: quantityNum,
          quantityUnit,
          quantityGallons,
          waterBody: waterBody || 'unknown',
          timeObserved: timeObserved || new Date().toISOString(),
          reporterName: reporterName.trim(),
          notes: notes || null,
        },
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
    setAddressInput('');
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

  return {
    // Field values & setters
    material, setMaterial,
    materialDetail, setMaterialDetail,
    quantity, setQuantity,
    quantityUnit, setQuantityUnit,
    waterBody, setWaterBody,
    timeObserved, setTimeObserved,
    reporterName, setReporterName,
    reporterPhone, setReporterPhone,
    notes, setNotes,
    rawText, setRawText,
    addressInput, setAddressInput,
    // UI state
    errors, formError, cercla,
    parsing, submitting, geocoding, parseSuccess, setParseSuccess,
    submitLabel,
    // Handlers
    handleGeocode, handleParse, handleSubmit, handleReset,
  };
}

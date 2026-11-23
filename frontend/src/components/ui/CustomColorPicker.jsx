import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Pipette, Check, RefreshCw } from 'lucide-react';
import {
  rgbToHex,
  hexToRgb,
  rgbToHsv,
  hsvToHex,
  hsvToRgb,
  isValidHex,
  normalizeHex,
  getContrastColor,
  getLuminance,
} from '../../utils/colorUtils.js';
import './CustomColorPicker.scss';

export default function CustomColorPicker({
  value = '#7c3aed',
  onChange,
  onReset,
  defaultColor = '#7c3aed',
}) {
  // Normalize incoming color
  const initialHex = normalizeHex(value);
  const initialRgb = hexToRgb(initialHex);
  const initialHsv = rgbToHsv(initialRgb.r, initialRgb.g, initialRgb.b);

  // Picker state
  const [hue, setHue] = useState(initialHsv.h); // 0-360
  const [sat, setSat] = useState(initialHsv.s); // 0-1
  const [val, setVal] = useState(initialHsv.v); // 0-1

  // Input fields state
  const [hexInput, setHexInput] = useState(initialHex.toUpperCase());
  const [rgbInput, setRgbInput] = useState({
    r: initialRgb.r,
    g: initialRgb.g,
    b: initialRgb.b,
  });

  const [isEyeDropperSupported, setIsEyeDropperSupported] = useState(false);
  const [isPicking, setIsPicking] = useState(false);

  const satValRef = useRef(null);
  const hueSliderRef = useRef(null);
  const isDraggingSatVal = useRef(false);
  const isDraggingHue = useRef(false);

  // Check browser EyeDropper API support
  useEffect(() => {
    setIsEyeDropperSupported(typeof window !== 'undefined' && 'EyeDropper' in window);
  }, []);

  // Sync internal state when external `value` prop changes
  useEffect(() => {
    if (!value || isDraggingSatVal.current || isDraggingHue.current) return;
    const norm = normalizeHex(value);
    const rgb = hexToRgb(norm);
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);

    setHue(hsv.h);
    setSat(hsv.s);
    setVal(hsv.v);
    setHexInput(norm.toUpperCase());
    setRgbInput({ r: rgb.r, g: rgb.g, b: rgb.b });
  }, [value]);

  // Notify parent of color updates
  const emitColorChange = useCallback(
    (newHex) => {
      if (onChange) {
        onChange(newHex);
      }
    },
    [onChange]
  );

  // ─── 2D Saturation & Brightness Area Handler ─────────────────────────────
  const updateSatValFromCoords = useCallback(
    (clientX, clientY) => {
      const el = satValRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();

      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

      const newSat = Math.max(0, Math.min(1, x / rect.width));
      const newVal = Math.max(0, Math.min(1, 1 - y / rect.height));

      setSat(newSat);
      setVal(newVal);

      const newHex = hsvToHex(hue, newSat, newVal);
      const newRgb = hsvToRgb(hue, newSat, newVal);

      setHexInput(newHex.toUpperCase());
      setRgbInput(newRgb);
      emitColorChange(newHex);
    },
    [hue, emitColorChange]
  );

  const handleSatValPointerDown = (e) => {
    e.preventDefault();
    isDraggingSatVal.current = true;
    updateSatValFromCoords(e.clientX, e.clientY);

    const onPointerMove = (moveEvent) => {
      if (isDraggingSatVal.current) {
        updateSatValFromCoords(moveEvent.clientX, moveEvent.clientY);
      }
    };

    const onPointerUp = () => {
      isDraggingSatVal.current = false;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // ─── Hue Rainbow Slider Handler ──────────────────────────────────────────
  const updateHueFromCoords = useCallback(
    (clientX) => {
      const el = hueSliderRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();

      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const newHue = Math.max(0, Math.min(360, Math.round((x / rect.width) * 360)));

      setHue(newHue);

      const newHex = hsvToHex(newHue, sat, val);
      const newRgb = hsvToRgb(newHue, sat, val);

      setHexInput(newHex.toUpperCase());
      setRgbInput(newRgb);
      emitColorChange(newHex);
    },
    [sat, val, emitColorChange]
  );

  const handleHuePointerDown = (e) => {
    e.preventDefault();
    isDraggingHue.current = true;
    updateHueFromCoords(e.clientX);

    const onPointerMove = (moveEvent) => {
      if (isDraggingHue.current) {
        updateHueFromCoords(moveEvent.clientX);
      }
    };

    const onPointerUp = () => {
      isDraggingHue.current = false;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  };

  // ─── HEX Input Handler ───────────────────────────────────────────────────
  const handleHexChange = (e) => {
    const raw = e.target.value;
    setHexInput(raw);

    const clean = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
    if (isValidHex(clean)) {
      const norm = normalizeHex(clean);
      const rgb = hexToRgb(norm);
      const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);

      setHue(hsv.h);
      setSat(hsv.s);
      setVal(hsv.v);
      setRgbInput({ r: rgb.r, g: rgb.g, b: rgb.b });
      emitColorChange(norm);
    }
  };

  const handleHexBlur = () => {
    const currentHex = hsvToHex(hue, sat, val);
    setHexInput(currentHex.toUpperCase());
  };

  // ─── RGB Inputs Handler ──────────────────────────────────────────────────
  const handleRgbChange = (channel, valStr) => {
    const num = Math.max(0, Math.min(255, parseInt(valStr, 10) || 0));
    const nextRgb = { ...rgbInput, [channel]: num };
    setRgbInput(nextRgb);

    const newHex = rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b);
    const hsv = rgbToHsv(nextRgb.r, nextRgb.g, nextRgb.b);

    setHue(hsv.h);
    setSat(hsv.s);
    setVal(hsv.v);
    setHexInput(newHex.toUpperCase());
    emitColorChange(newHex);
  };

  // ─── Native EyeDropper API ───────────────────────────────────────────────
  const handleEyeDropper = async () => {
    if (!isEyeDropperSupported) return;
    try {
      setIsPicking(true);
      const eyeDropper = new window.EyeDropper();
      const result = await eyeDropper.open();
      if (result && result.sRGBHex) {
        const pickedHex = normalizeHex(result.sRGBHex);
        const rgb = hexToRgb(pickedHex);
        const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);

        setHue(hsv.h);
        setSat(hsv.s);
        setVal(hsv.v);
        setHexInput(pickedHex.toUpperCase());
        setRgbInput(rgb);
        emitColorChange(pickedHex);
      }
    } catch {
      // User cancelled pipette (e.g. pressed Escape)
    } finally {
      setIsPicking(false);
    }
  };

  const currentHex = hsvToHex(hue, sat, val);
  const contrastTextColor = getContrastColor(currentHex);
  const lum = getLuminance(rgbInput.r, rgbInput.g, rgbInput.b);
  const isLight = lum > 0.45;

  return (
    <div className="custom-color-picker">
      {/* ── 1. 2D Saturation & Brightness Area ── */}
      <div
        ref={satValRef}
        className="color-picker__matrix"
        style={{
          backgroundColor: `hsl(${hue}, 100%, 50%)`,
        }}
        onPointerDown={handleSatValPointerDown}
        role="slider"
        aria-label="Saturation and Brightness Picker"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div className="color-picker__matrix-white" />
        <div className="color-picker__matrix-black" />
        {/* Pointer Thumb */}
        <div
          className="color-picker__matrix-thumb"
          style={{
            left: `${sat * 100}%`,
            top: `${(1 - val) * 100}%`,
            backgroundColor: currentHex,
          }}
        />
      </div>

      {/* ── 2. Hue Slider & Pipette Control Row ── */}
      <div className="color-picker__controls-row">
        {/* EyeDropper Button */}
        <button
          type="button"
          className={`color-picker__eyedropper-btn ${!isEyeDropperSupported ? 'is-disabled' : ''} ${isPicking ? 'is-picking' : ''}`}
          onClick={handleEyeDropper}
          disabled={!isEyeDropperSupported || isPicking}
          title={isEyeDropperSupported ? 'Pick color from screen (Eyedropper)' : 'Eyedropper API not supported in this browser'}
          aria-label="Pick color from screen"
        >
          <Pipette size={16} />
        </button>

        {/* Hue Spectrum Track */}
        <div
          ref={hueSliderRef}
          className="color-picker__hue-track"
          onPointerDown={handleHuePointerDown}
          role="slider"
          aria-label="Color Hue Spectrum Slider"
          aria-valuenow={hue}
          aria-valuemin="0"
          aria-valuemax="360"
        >
          <div
            className="color-picker__hue-thumb"
            style={{
              left: `${(hue / 360) * 100}%`,
              backgroundColor: `hsl(${hue}, 100%, 50%)`,
            }}
          />
        </div>

        {/* Current Color Indicator Swatch */}
        <div
          className="color-picker__color-badge"
          style={{ backgroundColor: currentHex }}
          title={`Active Theme Color: ${currentHex}`}
        />
      </div>

      {/* ── 3. Exact Color Value Inputs (HEX & RGB Synchronized) ── */}
      <div className="color-picker__inputs-grid">
        {/* HEX Input */}
        <div className="color-picker__input-field color-picker__input-field--hex">
          <label htmlFor="picker-hex">HEX</label>
          <div className="color-picker__input-wrap">
            <span className="color-picker__input-prefix">#</span>
            <input
              id="picker-hex"
              type="text"
              value={hexInput.replace('#', '')}
              onChange={handleHexChange}
              onBlur={handleHexBlur}
              maxLength={6}
              spellCheck={false}
              placeholder="7C3AED"
            />
          </div>
        </div>

        {/* RGB Inputs */}
        <div className="color-picker__input-field">
          <label htmlFor="picker-r">R</label>
          <input
            id="picker-r"
            type="number"
            min="0"
            max="255"
            value={rgbInput.r}
            onChange={(e) => handleRgbChange('r', e.target.value)}
          />
        </div>

        <div className="color-picker__input-field">
          <label htmlFor="picker-g">G</label>
          <input
            id="picker-g"
            type="number"
            min="0"
            max="255"
            value={rgbInput.g}
            onChange={(e) => handleRgbChange('g', e.target.value)}
          />
        </div>

        <div className="color-picker__input-field">
          <label htmlFor="picker-b">B</label>
          <input
            id="picker-b"
            type="number"
            min="0"
            max="255"
            value={rgbInput.b}
            onChange={(e) => handleRgbChange('b', e.target.value)}
          />
        </div>
      </div>

      {/* ── 4. Contrast-Aware Preview Card ── */}
      <div className="color-picker__preview-card">
        <div
          className="color-picker__preview-swatch"
          style={{
            backgroundColor: currentHex,
            color: contrastTextColor,
          }}
        >
          <span className="color-picker__preview-text">
            <strong>{currentHex.toUpperCase()}</strong>
          </span>
          <span className="color-picker__preview-badge">
            <Check size={12} strokeWidth={2.8} />
            {isLight ? 'Dark Text Optimal' : 'White Text Optimal'}
          </span>
        </div>

        {onReset && (
          <button
            type="button"
            className="color-picker__reset-btn"
            onClick={onReset}
            title={`Reset to default purple (${defaultColor.toUpperCase()})`}
          >
            <RefreshCw size={13} />
            <span>Reset Purple</span>
          </button>
        )}
      </div>
    </div>
  );
}

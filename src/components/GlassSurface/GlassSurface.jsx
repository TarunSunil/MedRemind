/*
 * React Bits GlassSurface, sourced from:
 * https://github.com/DavidHDev/react-bits/blob/main/src/content/Components/GlassSurface/GlassSurface.jsx
 * The upstream component is distributed under MIT + Commons Clause terms.
 * This local adaptation keeps its SVG refraction and frosted fallback paths; mirror and WebGL renderers were removed.
 * Keep this attribution with the integrated component; do not redistribute it standalone.
 */
'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import './GlassSurface.css';

const supportsSvgBackdrop = (() => {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return false;
  if (/Firefox\//.test(navigator.userAgent)) return false;
  if (/AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) return false;
  const probe = document.createElement('div');
  probe.style.backdropFilter = 'url(#glass-filter)';
  return probe.style.backdropFilter !== '';
})();

function displacementMap(width, height, radius, edge, blur, brightness, opacity, mixBlendMode, ids) {
  const inset = Math.min(width, height) * (edge * 0.5);
  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${ids.red}" x1="100%" y1="0%" x2="0%" y2="0%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="red"/></linearGradient><linearGradient id="${ids.blue}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#0000"/><stop offset="100%" stop-color="blue"/></linearGradient><filter id="${ids.blur}" filterUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${blur}"/></filter></defs><rect width="100%" height="100%" fill="black"/><rect width="100%" height="100%" rx="${radius}" fill="url(#${ids.red})"/><rect width="100%" height="100%" rx="${radius}" fill="url(#${ids.blue})" style="mix-blend-mode:${mixBlendMode}"/><rect x="${inset}" y="${inset}" width="${width - inset * 2}" height="${height - inset * 2}" rx="${radius}" fill="hsl(0 0% ${brightness}% / ${opacity})" filter="url(#${ids.blur})"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const GlassSurface = ({
  children,
  width = 200,
  height = 80,
  borderRadius = 20,
  borderWidth = 0.07,
  brightness = 50,
  opacity = 0.93,
  blur = 11,
  displace = 0,
  backgroundOpacity = 0,
  saturation = 1,
  distortionScale = -180,
  redOffset = 0,
  greenOffset = 10,
  blueOffset = 20,
  mixBlendMode = 'difference',
  refraction = true,
  className = '',
  style = {}
}) => {
  const id = useId().replace(/:/g, '-');
  const filterId = `glass-filter-${id}`;
  const ids = useMemo(() => ({ red: `red-grad-${id}`, blue: `blue-grad-${id}`, blur: `soft-${id}` }), [id]);
  const elementRef = useRef(null);
  const imageRef = useRef(null);
  const redRef = useRef(null);
  const greenRef = useRef(null);
  const blueRef = useRef(null);
  const gaussianRef = useRef(null);
  const [box, setBox] = useState({ width: typeof width === 'number' ? width : 400, height: typeof height === 'number' ? height : 200 });
  const refractive = supportsSvgBackdrop && refraction;
  const map = useMemo(
    () => displacementMap(box.width, box.height, borderRadius, borderWidth, blur, brightness, opacity, mixBlendMode, ids),
    [box, borderRadius, borderWidth, blur, brightness, opacity, mixBlendMode, ids],
  );

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;
    const measure = () => {
      const width = Math.max(1, Math.round(element.offsetWidth || 1));
      const height = Math.max(1, Math.round(element.offsetHeight || 1));
      setBox(current => current.width === width && current.height === height ? current : { width, height });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    imageRef.current?.setAttribute('href', map);
    redRef.current?.setAttribute('scale', String(distortionScale + redOffset));
    greenRef.current?.setAttribute('scale', String(distortionScale + greenOffset));
    blueRef.current?.setAttribute('scale', String(distortionScale + blueOffset));
    gaussianRef.current?.setAttribute('stdDeviation', String(Math.max(0.5, displace)));
  }, [map, distortionScale, redOffset, greenOffset, blueOffset, displace]);

  const containerStyle = {
    ...style,
    width: typeof width === 'number' ? `${width}px` : width,
    height: typeof height === 'number' ? `${height}px` : height,
    borderRadius: `${borderRadius}px`,
    '--glass-frost': backgroundOpacity,
    '--glass-saturation': saturation,
    '--filter-id': `url(#${filterId})`,
  };

  return (
    <div ref={elementRef} className={`glass-surface glass-surface--${refractive ? 'svg' : 'fallback'} ${className}`} style={containerStyle}>
      {refractive && (
        <svg className="glass-surface__filter" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <filter id={filterId} colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
              <feImage ref={imageRef} href={map} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map" />
              <feDisplacementMap ref={redRef} in="SourceGraphic" in2="map" scale={distortionScale + redOffset} xChannelSelector="R" yChannelSelector="G" result="dispRed" />
              <feColorMatrix in="dispRed" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="red" />
              <feDisplacementMap ref={greenRef} in="SourceGraphic" in2="map" scale={distortionScale + greenOffset} xChannelSelector="R" yChannelSelector="G" result="dispGreen" />
              <feColorMatrix in="dispGreen" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="green" />
              <feDisplacementMap ref={blueRef} in="SourceGraphic" in2="map" scale={distortionScale + blueOffset} xChannelSelector="R" yChannelSelector="G" result="dispBlue" />
              <feColorMatrix in="dispBlue" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 0 1 0" result="blue" />
              <feBlend in="red" in2="green" mode="screen" result="rg" />
              <feBlend in="rg" in2="blue" mode="screen" result="output" />
              <feGaussianBlur ref={gaussianRef} in="output" stdDeviation={Math.max(0.5, displace)} />
            </filter>
          </defs>
        </svg>
      )}
      <div className="glass-surface__content">{children}</div>
      <span className="glass-surface__sheen" aria-hidden="true" />
      <span className="glass-surface__rim" aria-hidden="true" />
    </div>
  );
};

export default GlassSurface;

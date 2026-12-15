// Types for the locally trimmed React Bits GlassSurface adaptation.
import type { CSSProperties, ReactNode } from 'react';

export interface GlassSurfaceProps {
  children?: ReactNode;
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  borderWidth?: number;
  brightness?: number;
  opacity?: number;
  blur?: number;
  displace?: number;
  backgroundOpacity?: number;
  saturation?: number;
  distortionScale?: number;
  redOffset?: number;
  greenOffset?: number;
  blueOffset?: number;
  mixBlendMode?: string;
  refraction?: boolean;
  className?: string;
  style?: CSSProperties;
}
declare const GlassSurface: (props: GlassSurfaceProps) => JSX.Element;
export default GlassSurface;

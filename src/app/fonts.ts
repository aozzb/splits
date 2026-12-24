import { IBM_Plex_Mono, Instrument_Sans, Instrument_Serif, Source_Serif_4 } from "next/font/google";

export const serif = Instrument_Serif({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--font-instrument-serif",
  // Next's fallback font has its own "₹", which would be used before the one below.
  adjustFontFallback: false,
});

// Only for "₹", which Instrument Serif lacks. Browsers download it only when it is needed.
export const rupee = Source_Serif_4({
  subsets: ["latin-ext"],
  variable: "--font-source-serif",
  preload: false,
  adjustFontFallback: false,
});

export const sans = Instrument_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-instrument-sans",
});

export const mono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin", "latin-ext"],
  variable: "--font-plex-mono",
});

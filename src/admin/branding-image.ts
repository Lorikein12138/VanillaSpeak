import { crc32, inflateSync } from "node:zlib";
import { BRANDING_MAX_BYTES, BRANDING_MAX_DIMENSION } from "../shared/branding.js";
import { AdminInputError } from "./admin-errors.js";

export type BrandingImage = { mime: "image/png" | "image/jpeg"; bytes: Buffer };

const MAX_BRANDING_BASE64_LENGTH = Math.ceil(BRANDING_MAX_BYTES / 3) * 4;
export const MAX_STORED_BRANDING_LENGTH = MAX_BRANDING_BASE64_LENGTH + 100;

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function invalid(): never {
  throw new AdminInputError("INVALID_BRANDING_IMAGE", "Invalid PNG or JPEG branding image");
}

function validDimensions(width: number, height: number): boolean {
  return width > 0 && height > 0 && width <= BRANDING_MAX_DIMENSION && height <= BRANDING_MAX_DIMENSION;
}

const ADAM7_PASSES = [
  [0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4],
  [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2],
] as const;

function validatePngScanlines(
  compressed: Buffer, width: number, height: number, bitsPerPixel: number, interlace: number,
): void {
  const passes = interlace === 1 ? ADAM7_PASSES : [[0, 0, 1, 1]] as const;
  const rows: { count: number; bytes: number }[] = [];
  let expected = 0;
  for (const [x, y, stepX, stepY] of passes) {
    const passWidth = Math.ceil((width - x) / stepX);
    const passHeight = Math.ceil((height - y) / stepY);
    if (passWidth <= 0 || passHeight <= 0) continue;
    const rowBytes = 1 + Math.ceil(passWidth * bitsPerPixel / 8);
    rows.push({ count: passHeight, bytes: rowBytes });
    expected += passHeight * rowBytes;
  }
  let data: Buffer;
  try {
    // The dimensions and legal color/depth combinations bound even the
    // largest valid interlaced image. Check consumed input as zlib otherwise
    // permits bytes following a complete stream. The Node typings for "info"
    // do not describe its object return value.
    const result = inflateSync(compressed, { maxOutputLength: expected, info: true }) as unknown as {
      buffer: Buffer; engine: { bytesWritten: number };
    };
    if (result.engine.bytesWritten !== compressed.length || result.buffer.length !== expected) invalid();
    data = result.buffer;
  } catch {
    return invalid();
  }
  let offset = 0;
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      if (data[offset]! > 4) invalid();
      offset += row.bytes;
    }
  }
}

function validatePng(bytes: Buffer): void {
  let offset = PNG_SIGNATURE.length;
  let width = 0;
  let height = 0;
  let interlace = 0;
  let colorType = -1;
  let bitDepth = 0;
  let palette = false;
  let imageData = 0;
  const compressedChunks: Buffer[] = [];
  let sawData = false;
  let afterData = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString("latin1", offset + 4, offset + 8);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > bytes.length || !/^[A-Za-z]{2}[A-Z][A-Za-z]$/.test(type)) invalid();
    if (crc32(bytes.subarray(offset + 4, end)) !== bytes.readUInt32BE(end)) invalid();
    if (offset === PNG_SIGNATURE.length && type !== "IHDR") invalid();
    switch (type) {
      case "IHDR": {
        if (offset !== PNG_SIGNATURE.length || length !== 13) invalid();
        width = bytes.readUInt32BE(start);
        height = bytes.readUInt32BE(start + 4);
        if (!validDimensions(width, height)) invalid();
        interlace = bytes[start + 12]!;
        bitDepth = bytes[start + 8]!;
        colorType = bytes[start + 9]!;
        const allowedDepths: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
        if (!allowedDepths[colorType]?.includes(bitDepth) || bytes[start + 10] !== 0
          || bytes[start + 11] !== 0 || bytes[start + 12]! > 1) invalid();
        break;
      }
      case "PLTE":
        if (palette || sawData || length === 0 || length % 3 || length > 768 || colorType === 0 || colorType === 4
          || (colorType === 3 && length / 3 > 2 ** bitDepth)) invalid();
        palette = true;
        break;
      case "IDAT":
        if (afterData || (colorType === 3 && !palette)) invalid();
        sawData = true;
        if (length > 0) compressedChunks.push(bytes.subarray(start, end));
        imageData += length;
        break;
      case "IEND": {
        if (length !== 0 || !imageData || end + 4 !== bytes.length) invalid();
        const channels = colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 6 ? 4 : 1;
        validatePngScanlines(Buffer.concat(compressedChunks, imageData), width, height, channels * bitDepth, interlace);
        return;
      }
      default:
        // Unknown critical chunks cannot describe a supported raster image.
        if (type[0] === type[0]!.toUpperCase()) invalid();
    }
    if (type !== "IDAT" && sawData) afterData = true;
    offset = end + 4;
  }
  invalid();
}

const SOF_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function validateJpeg(bytes: Buffer): void {
  let offset = 2;
  let frameComponents: Map<number, number> | null = null;
  let frameMarker = 0;
  const quantizationTables = new Set<number>();
  const huffmanTables = new Set<number>();
  const initializedComponents = new Set<number>();
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) invalid();
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9) {
      if (!frameComponents || initializedComponents.size !== frameComponents.size || offset !== bytes.length) invalid();
      return;
    }
    // SOI and restart markers are only valid at the start and inside entropy-coded scans.
    if (marker === undefined || marker < 0xc0 || (marker >= 0xd0 && marker <= 0xd8) || offset + 2 > bytes.length) invalid();
    const length = bytes.readUInt16BE(offset);
    const start = offset + 2;
    const end = offset + length;
    if (length < 2 || end > bytes.length) invalid();
    if (marker === 0xdb) {
      let table = start;
      if (table === end) invalid();
      while (table < end) {
        const info = bytes[table++]!;
        const precision = info >> 4;
        const id = info & 15;
        if (precision > 1 || id > 3 || table + 64 * (precision + 1) > end) invalid();
        for (let i = 0; i < 64; i++) {
          const coefficient = precision === 0 ? bytes[table]! : bytes.readUInt16BE(table);
          if (coefficient === 0) invalid();
          table += precision + 1;
        }
        quantizationTables.add(id);
      }
    }
    if (marker === 0xc4) {
      let table = start;
      if (table === end) invalid();
      while (table < end) {
        const info = bytes[table++]!;
        if ((info >> 4) > 1 || (info & 15) > 3 || table + 16 > end) invalid();
        let symbols = 0;
        let remaining = 1;
        for (let i = 0; i < 16; i++) {
          const count = bytes[table++]!;
          remaining = 2 * remaining - count;
          if (remaining <= 0) invalid();
          symbols += count;
        }
        if (!symbols || symbols > 256 || table + symbols > end) invalid();
        table += symbols;
        huffmanTables.add(info);
      }
    }
    if (SOF_MARKERS.has(marker)) {
      if (frameComponents || length < 11) invalid();
      const count = bytes[start + 5]!;
      if (!count || length !== 8 + 3 * count || !validDimensions(bytes.readUInt16BE(start + 3), bytes.readUInt16BE(start + 1))) invalid();
      const precision = bytes[start]!;
      if (precision < 2 || precision > 16 || (marker === 0xc0 && precision !== 8)) invalid();
      frameMarker = marker;
      frameComponents = new Map<number, number>();
      for (let i = 0; i < count; i++) {
        const component = start + 6 + 3 * i;
        const id = bytes[component]!;
        const sampling = bytes[component + 1]!;
        if (frameComponents.has(id) || (sampling >> 4) < 1 || (sampling >> 4) > 4
          || (sampling & 15) < 1 || (sampling & 15) > 4 || bytes[component + 2]! > 3) invalid();
        frameComponents.set(id, bytes[component + 2]!);
      }
    }
    offset = end;
    if (marker !== 0xda) continue;
    if (!frameComponents || length < 8) invalid();
    const count = bytes[start]!;
    const scanComponents = new Set<number>();
    if (!count || count > 4 || length !== 6 + 2 * count) invalid();
    const spectralStart = bytes[end - 3]!;
    const spectralEnd = bytes[end - 2]!;
    const approximation = bytes[end - 1]!;
    const lossless = (frameMarker & 3) === 3;
    const progressive = (frameMarker & 3) === 2;
    const arithmetic = frameMarker >= 0xc9;
    if (lossless) {
      if (spectralStart < 1 || spectralStart > 7 || spectralEnd !== 0 || approximation >> 4) invalid();
    } else if (progressive) {
      if (spectralStart > spectralEnd || spectralEnd > 63 || (spectralStart === 0 && spectralEnd !== 0)
        || (spectralStart > 0 && count !== 1) || (approximation >> 4) > 13 || (approximation & 15) > 13
        || ((approximation >> 4) !== 0 && (approximation >> 4) !== (approximation & 15) + 1)) invalid();
    } else if (spectralStart !== 0 || spectralEnd !== 63 || approximation !== 0) invalid();
    for (let i = 0; i < count; i++) {
      const id = bytes[start + 1 + i * 2]!;
      const tables = bytes[start + 2 + i * 2]!;
      if (!frameComponents.has(id) || scanComponents.has(id) || (tables >> 4) > 3 || (tables & 15) > 3) invalid();
      if (!lossless && !quantizationTables.has(frameComponents.get(id)!)) invalid();
      if (!arithmetic) {
        const needsDc = lossless || !progressive || (spectralStart === 0 && (approximation >> 4) === 0);
        const needsAc = !lossless && (!progressive || spectralStart > 0);
        if ((needsDc && !huffmanTables.has(tables >> 4)) || (needsAc && !huffmanTables.has(0x10 | (tables & 15)))) invalid();
      }
      const initialScan = !progressive || (spectralStart === 0 && (approximation >> 4) === 0);
      if (initialScan) {
        if (initializedComponents.has(id)) invalid();
        initializedComponents.add(id);
      } else if (!initializedComponents.has(id)) {
        invalid();
      }
      scanComponents.add(id);
    }
    // Scan data is byte-stuffed; a non-stuffed marker starts the next segment.
    let hasData = false;
    while (offset < bytes.length) {
      if (bytes[offset] !== 0xff) { hasData = true; offset++; continue; }
      const markerStart = offset;
      while (bytes[offset] === 0xff) offset++;
      const next = bytes[offset];
      if (next === 0) { hasData = true; offset++; continue; }
      if (next !== undefined && next >= 0xd0 && next <= 0xd7) { offset++; continue; }
      offset = markerStart;
      break;
    }
    if (!hasData) invalid();

  }
  invalid();
}

export function validateBrandingImage(bytes: Buffer): BrandingImage {
  if (bytes.length > BRANDING_MAX_BYTES) throw new AdminInputError("BRANDING_IMAGE_TOO_LARGE", "Branding image exceeds 2 MiB");
  if (bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    validatePng(bytes);
    return { mime: "image/png", bytes };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    validateJpeg(bytes);
    return { mime: "image/jpeg", bytes };
  }
  return invalid();
}

export function parseStoredBrandingImage(raw: string | null): BrandingImage | null {
  // Bound the base64 encoding before allocating decoded bytes.
  if (!raw || raw.length > MAX_STORED_BRANDING_LENGTH) return null;
  try {
    const { mime, base64 } = JSON.parse(raw) as { mime: unknown; base64: unknown };
    if (typeof base64 !== "string" || base64.length > MAX_BRANDING_BASE64_LENGTH) return null;
    const bytes = Buffer.from(base64, "base64");
    if (bytes.toString("base64") !== base64) return null;
    const image = validateBrandingImage(bytes);
    return image.mime === mime ? image : null;
  } catch {
    return null;
  }
}

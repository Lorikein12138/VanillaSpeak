import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { crc32, deflateSync } from "node:zlib";
import { validateBrandingImage } from "./branding-image.js";
import { parseBrandingView } from "../shared/branding.js";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC", "base64");

function pngWidth(width: number): Buffer {
  const image = Buffer.from(png);
  image.writeUInt32BE(width, 16);
  image.writeUInt32BE(crc32(image.subarray(12, 29)), 29);
  return image;
}

test("branding validator recognizes genuine PNG and JPEG by contents", () => {
  const jpeg = readFileSync("web/public/webspeak-icon.jpg");
  assert.deepEqual(validateBrandingImage(png), { mime: "image/png", bytes: png });
  assert.deepEqual(validateBrandingImage(jpeg), { mime: "image/jpeg", bytes: jpeg });
});

test("branding validator rejects malformed and oversized images", () => {
  const jpeg = readFileSync("web/public/webspeak-icon.jpg");
  const sof = jpeg.indexOf(Buffer.from([0xff, 0xc0]));
  assert.ok(sof >= 0);
  const width = (value: number) => {
    const image = Buffer.from(jpeg);
    image.writeUInt16BE(value, sof + 7);
    return image;
  };
  const brokenCrc = Buffer.from(png);
  brokenCrc[29] ^= 1;
  for (const image of [
    Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"),
    Buffer.from("GIF89a"), Buffer.alloc(0), Buffer.alloc(2_097_153),
    png.subarray(0, 8), png.subarray(0, png.length - 1),
    Buffer.concat([png.subarray(0, 33), png.subarray(-12)]),
    Buffer.concat([png, Buffer.from("<html>")]), brokenCrc, pngWidth(0), pngWidth(2049),
    jpeg.subarray(0, 2), jpeg.subarray(0, jpeg.length - 1),
    Buffer.concat([jpeg, Buffer.from("<html>")]), width(0), width(2049),
    Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 10, 8, 0, 1, 0, 1, 1, 0xff, 0xd9]),
    Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 1, 0, 1, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x01, 0xff, 0xd9]),
  ]) {
    assert.throws(() => validateBrandingImage(image), { name: "AdminInputError" });
  }
});

test("branding response parser accepts only fixed slot URLs consistent with customized state", () => {
  const defaults = {logo: {url: "/webspeak-icon.jpg", customized: false}, favicon: {url: "/webspeak-icon.jpg", customized: false}};
  const custom = {url: "/brand/logo?v=" + "a".repeat(64), customized: true};
  assert.deepEqual(parseBrandingView({ ...defaults, logo: custom }), { ...defaults, logo: custom });
  for (const logo of [
    {url: "https://example.org/icon.png", customized: true},
    {url: "/brand/favicon?v=" + "a".repeat(64), customized: true},
    {url: "/webspeak-icon.jpg", customized: true},
    {...custom, customized: false}, {...custom, url: custom.url + "&extra=1"},
  ]) assert.throws(() => parseBrandingView({ ...defaults, logo }));
});

function pngChunk(type: string, payload: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), payload]);
  const length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(payload.length);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

function pngWithData(width: number, height: number, interlace: number, data: Buffer[], depth = 8, colorType = 2): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = depth;
  header[9] = colorType;
  header[12] = interlace;
  return Buffer.concat([png.subarray(0, 8), pngChunk("IHDR", header), ...data.map(bytes => pngChunk("IDAT", bytes)), pngChunk("IEND", Buffer.alloc(0))]);
}

test("PNG accepts complete split IDAT streams, packed pixels and Adam7 scanlines", () => {
  const normal = deflateSync(Buffer.from([0, 255, 0, 0]));
  const interlaced = deflateSync(Buffer.alloc(86)); // 5x5 RGB8: seven Adam7 passes total 86 bytes.
  for (const image of [
    pngWithData(1, 1, 0, [normal.subarray(0, 3), Buffer.alloc(0), normal.subarray(3)]),
    pngWithData(3, 1, 0, [deflateSync(Buffer.from([0, 0b10100000]))], 1, 0),
    pngWithData(1, 1, 0, [deflateSync(Buffer.alloc(9))], 16, 6),
    pngWithData(5, 5, 1, [interlaced]),
    pngWithData(1, 1, 1, [normal]),
  ]) assert.equal(validateBrandingImage(image).mime, "image/png");
});

test("PNG rejects malformed or truncated compressed IDAT despite valid chunk CRCs", () => {
  const valid = deflateSync(Buffer.from([0, 255, 0, 0]));
  const badChecksum = Buffer.from(valid);
  badChecksum[badChecksum.length - 1] ^= 1;
  for (const [label, data] of [
    ["invalid zlib", Buffer.from([1, 2, 3])],
    ["truncated stream", valid.subarray(0, -1)],
    ["checksum mismatch", badChecksum],
    ["trailing stream bytes", Buffer.concat([valid, Buffer.from([0])])],
    ["concatenated stream", Buffer.concat([valid, valid])],
  ] as const) {
    assert.throws(() => validateBrandingImage(pngWithData(1, 1, 0, [data])), {name: "AdminInputError"}, label);
  }
});

test("PNG enforces dimension-derived output size and valid filter bytes in regular and Adam7 rows", () => {
  for (const [label, image] of [
    ["missing row bytes", pngWithData(1, 1, 0, [deflateSync(Buffer.alloc(3))])],
    ["surplus row bytes", pngWithData(1, 1, 0, [deflateSync(Buffer.alloc(5))])],
    ["invalid filter", pngWithData(1, 1, 0, [deflateSync(Buffer.from([5, 0, 0, 0]))])],
    ["large expansion", pngWithData(1, 1, 0, [deflateSync(Buffer.alloc(1_000_000))])],
    ["missing Adam7 row", pngWithData(5, 5, 1, [deflateSync(Buffer.alloc(85))])],
    ["surplus Adam7 row", pngWithData(5, 5, 1, [deflateSync(Buffer.alloc(87))])],
    ["invalid last Adam7 filter", pngWithData(5, 5, 1, [deflateSync(Buffer.concat([Buffer.alloc(70), Buffer.from([5]), Buffer.alloc(15)]))])],
  ] as const) assert.throws(() => validateBrandingImage(image), {name: "AdminInputError"}, label);
});

function jpegSegment(marker: number, payload: number[]): Buffer {
  const header = Buffer.from([0xff, marker, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, Buffer.from(payload)]);
}

function tinyJpeg(progressive: boolean, scans: Buffer[]): Buffer {
  // 1x1 three-component frame. Tables encode DC zero and AC end-of-block
  // as one-bit zero, so the scan data can be specified independently.
  const codeLengths = [1, ...Array(15).fill(0)];
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    jpegSegment(0xdb, [0, ...Array(64).fill(1)]),
    jpegSegment(0xc4, [0, ...codeLengths, 0, 0x10, ...codeLengths, 0]),
    jpegSegment(progressive ? 0xc2 : 0xc0, [8, 0, 1, 0, 1, 3, 1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0]),
    ...scans,
    Buffer.from([0xff, 0xd9]),
  ]);
}

function jpegScan(components: number[], spectralStart: number, spectralEnd: number, approximation: number, entropy: number): Buffer {
  return Buffer.concat([jpegSegment(0xda, [components.length, ...components.flatMap(id => [id, 0]), spectralStart, spectralEnd, approximation]), Buffer.from([entropy])]);
}

test("JPEG accepts complete interleaved and separated sequential scans and progressive DC scans", () => {
  const baseline = (ids: number[], entropy: number) => jpegScan(ids, 0, 63, 0, entropy);
  const dc = (ids: number[], entropy: number) => jpegScan(ids, 0, 0, 0, entropy);
  const ac = [1, 2, 3].map(id => jpegScan([id], 1, 63, 0, 0x7f));
  for (const image of [
    tinyJpeg(false, [baseline([1, 2, 3], 3)]),
    tinyJpeg(false, [baseline([1], 0x3f), baseline([2], 0x3f), baseline([3], 0x3f)]),
    tinyJpeg(true, [dc([1, 2, 3], 0x1f), ...ac]),
    tinyJpeg(true, [dc([1], 0x7f), dc([2], 0x7f), dc([3], 0x7f), ...ac]),
  ]) assert.equal(validateBrandingImage(image).mime, "image/jpeg");
});

test("JPEG rejects sequential EOI before all frame components have scans", () => {
  const partial = tinyJpeg(false, [jpegScan([1], 0, 63, 0, 0x3f), jpegScan([2], 0, 63, 0, 0x3f)]);
  assert.throws(() => validateBrandingImage(partial), {name: "AdminInputError"});
});

test("JPEG rejects progressive EOI without initial DC scans for every frame component", () => {
  const partial = tinyJpeg(true, [jpegScan([1, 2], 0, 0, 0, 0x3f), jpegScan([3], 1, 63, 0, 0x7f)]);
  assert.throws(() => validateBrandingImage(partial), {name: "AdminInputError"});
  // A DC refinement is not an initial DC scan.
  const refined = tinyJpeg(true, [jpegScan([1, 2], 0, 0, 1, 0x3f), jpegScan([3], 0, 0, 0x10, 0x7f)]);
  assert.throws(() => validateBrandingImage(refined), {name: "AdminInputError"});
});

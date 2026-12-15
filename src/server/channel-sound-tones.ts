import type { Request, Response } from "express";
import { isChannelSoundLanguage, isChannelSoundSlot, type ChannelSoundLanguage, type ChannelSoundSlot } from "../shared/channel-sounds.js";

const sampleRate = 16_000;
const noteSamples = 1_600;
const gapSamples = 480;

function makeTone(frequencies: number[]): Buffer {
  const sampleCount = noteSamples * frequencies.length + gapSamples * (frequencies.length - 1);
  const dataLength = sampleCount * 2;
  const wav = Buffer.alloc(44 + dataLength);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataLength, 40);

  for (const [note, frequency] of frequencies.entries()) {
    const offset = note * (noteSamples + gapSamples);
    for (let sample = 0; sample < noteSamples; sample += 1) {
      const envelope = Math.min(sample / 160, (noteSamples - sample - 1) / 480, 1);
      const wave = Math.sin(2 * Math.PI * frequency * sample / sampleRate);
      wav.writeInt16LE(Math.round(wave * envelope * 5_000), 44 + (offset + sample) * 2);
    }
  }
  return wav;
}

// Keep the upstream configuration values so existing instance settings can be read.
const channelSoundTones: Record<ChannelSoundLanguage, Record<ChannelSoundSlot, Buffer>> = {
  zh: {
    "channel-enter": makeTone([520, 700]),
    "channel-exit": makeTone([700, 520]),
    "channel-disconnect": makeTone([700, 440, 330]),
  },
  en: {
    "channel-enter": makeTone([660, 880]),
    "channel-exit": makeTone([880, 660]),
    "channel-disconnect": makeTone([880, 550, 392]),
  },
};

export const DEFAULT_CHANNEL_SOUND_ROUTE = "/api/channel-sounds/default/v1/:pattern/:file";

export function serveDefaultChannelSound(request: Request<{ pattern: string; file: string }>, response: Response): void {
  const { pattern, file } = request.params;
  const slot = file.endsWith(".wav") ? file.slice(0, -4) : "";
  if (!isChannelSoundLanguage(pattern) || !isChannelSoundSlot(slot)) {
    response.status(404).json({ ok: false, code: "SOUND_SLOT_INVALID" });
    return;
  }
  response.setHeader("Content-Type", "audio/wav");
  response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  sendAudioBytes(request, response, channelSoundTones[pattern][slot]);
}

/** Small audio files are served whole unless the player asks for one byte range. */
export function sendAudioBytes(request: Request, response: Response, bytes: Buffer): void {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Accept-Ranges", "bytes");
  const range = request.header("range")?.trim();
  if (!range) {
    response.setHeader("Content-Length", String(bytes.length));
    response.send(bytes);
    return;
  }
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) {
    response.status(416).setHeader("Content-Range", `bytes */${bytes.length}`).end();
    return;
  }
  let start: number;
  let end: number;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0) {
      response.status(416).setHeader("Content-Range", `bytes */${bytes.length}`).end();
      return;
    }
    start = Math.max(0, bytes.length - suffix);
    end = bytes.length - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : bytes.length - 1;
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= bytes.length || end < start) {
    response.status(416).setHeader("Content-Range", `bytes */${bytes.length}`).end();
    return;
  }
  end = Math.min(end, bytes.length - 1);
  response.status(206);
  response.setHeader("Content-Range", `bytes ${start}-${end}/${bytes.length}`);
  response.setHeader("Content-Length", String(end - start + 1));
  response.end(bytes.subarray(start, end + 1));
}

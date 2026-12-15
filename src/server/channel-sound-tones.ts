import type { ChannelSoundLanguage, ChannelSoundSlot } from "../shared/channel-sounds.js";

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
export const channelSoundTones: Record<ChannelSoundLanguage, Record<ChannelSoundSlot, Buffer>> = {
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

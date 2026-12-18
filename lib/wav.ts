function writeString(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

const TARGET_RATE = 8000;
const CHUNK_SECONDS = 1200;

export async function splitAudio(file: File): Promise<File[]> {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  const context = new Ctx();

  try {
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    const baseName = file.name.replace(/\.[^.]+$/, "");
    const partCount = Math.max(1, Math.ceil(decoded.duration / CHUNK_SECONDS));
    const parts: File[] = [];

    for (let i = 0; i < partCount; i++) {
      const start = i * CHUNK_SECONDS;
      const duration = Math.min(CHUNK_SECONDS, decoded.duration - start);
      const length = Math.max(1, Math.ceil(duration * TARGET_RATE));

      const offline = new OfflineAudioContext(1, length, TARGET_RATE);
      const source = offline.createBufferSource();
      source.buffer = decoded;
      source.connect(offline.destination);
      source.start(0, start, duration);

      const rendered = await offline.startRendering();
      const wav = encodeWav(rendered.getChannelData(0), TARGET_RATE);
      parts.push(new File([wav], `${baseName}-part${i + 1}.wav`, { type: "audio/wav" }));
    }

    return parts;
  } finally {
    context.close();
  }
}
import sharp from "sharp";

const maxImageSize = 8 * 1024 * 1024;
const maxInputPixels = 40_000_000;

export function detectRequestImageType(bytes: Uint8Array) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }
  if (
    bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
    && bytes[4] === 0x0d
    && bytes[5] === 0x0a
    && bytes[6] === 0x1a
    && bytes[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }
  if (
    bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp" };
  }
  return null;
}

export async function validateAndNormalizeRequestImage(
  bytes: Uint8Array,
  declaredMimeType: string
) {
  const detected = detectRequestImageType(bytes);
  if (!detected || detected.mimeType !== declaredMimeType) return null;

  try {
    const imageOptions = { failOn: "error" as const, limitInputPixels: maxInputPixels };
    const format = detected.mimeType === "image/jpeg"
      ? "jpeg"
      : detected.mimeType === "image/png"
        ? "png"
        : "webp";
    const metadata = await sharp(bytes, imageOptions).metadata();
    if (metadata.format !== format) return null;

    const normalized = await sharp(bytes, imageOptions)
      .rotate()
      .toFormat(format)
      .toBuffer();

    if (normalized.length < 1 || normalized.length > maxImageSize) return null;

    return {
      mimeType: detected.mimeType,
      extension: detected.extension,
      bytes: normalized
    };
  } catch {
    return null;
  }
}

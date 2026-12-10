import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { validateAndNormalizeRequestImage } from "@/lib/storage/image";

describe("request image validation", () => {
  it("decodes and normalizes a valid PNG", async () => {
    const png = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 3,
        background: { r: 20, g: 120, b: 200 }
      }
    }).png().toBuffer();

    const image = await validateAndNormalizeRequestImage(png, "image/png");

    expect(image?.mimeType).toBe("image/png");
    expect(image?.extension).toBe("png");
    expect(await sharp(image?.bytes).metadata().then((metadata) => metadata.format)).toBe("png");
  });

  it("rejects a MIME that does not match the detected image format", async () => {
    const png = await sharp({
      create: {
        width: 1,
        height: 1,
        channels: 3,
        background: { r: 0, g: 0, b: 0 }
      }
    }).png().toBuffer();

    await expect(validateAndNormalizeRequestImage(png, "image/jpeg")).resolves.toBeNull();
  });

  it("rejects truncated or malformed image data", async () => {
    await expect(
      validateAndNormalizeRequestImage(
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        "image/png"
      )
    ).resolves.toBeNull();
  });
});

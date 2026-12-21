import { createHash } from "node:crypto";
import type { ImageLayer } from "../fixture-image-layer-policy.mjs";

export function archiveFixture(layers: ImageLayer[], ids: string[]) {
  function descriptor(text: string) {
    return {
      size: Buffer.byteLength(text),
      digest: `sha256:${createHash("sha256").update(text).digest("hex")}`,
    };
  }
  const config = JSON.stringify({ rootfs: { type: "layers", diff_ids: ids } });
  const manifest = JSON.stringify({
    config: descriptor(config),
    layers: layers.map(({ digest, size }) => ({ digest, size })),
  });
  const index = JSON.stringify({ manifests: [descriptor(manifest)] });
  return { layout: '{"imageLayoutVersion":"1.0.0"}' as const, index, manifest, config };
}

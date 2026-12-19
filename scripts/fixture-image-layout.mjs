import { createHash } from "node:crypto";
import { fixtureImageBaseInputs } from "./fixture-image-base.mjs";
import { fixtureImageLayerPlan } from "./fixture-image-layer-policy.mjs";

/** @param {object} value */
function encode(value) {
  const json = JSON.stringify(value);
  if (Buffer.byteLength(json) > 8192) throw new Error("layout_metadata_limit");
  return json;
}

/** @param {string} mediaType @param {string} json */
function descriptor(mediaType, json) {
  return {
    mediaType,
    digest: `sha256:${createHash("sha256").update(json).digest("hex")}`,
    size: Buffer.byteLength(json),
  };
}

/**
 * Return immutable JSON strings for review only. No layer measurement or
 * archive authority follows from these declared descriptors.
 * @param {unknown} base
 */
export function fixtureImageLayoutMetadata(base) {
  const inputs = fixtureImageBaseInputs(base);
  const plan = fixtureImageLayerPlan(base);
  if (!inputs || !plan) return undefined;

  // Complete metadata pins bind the platform, gzip type and ordered diff IDs.
  const source = /** @type {{rootfs: {diff_ids: string[]}}} */ (
    JSON.parse(inputs.configBytes.toString("utf8"))
  );
  const config = encode({
    architecture: "amd64",
    os: "linux",
    config: {
      User: "10001:10001",
      Env: ["PATH=/usr/local/bin:/usr/bin:/bin"],
      Healthcheck: { Test: ["NONE"] },
    },
    rootfs: { type: "layers", diff_ids: source.rootfs.diff_ids },
  });
  const manifestType = "application/vnd.oci.image.manifest.v1+json";
  const manifest = encode({
    schemaVersion: 2,
    mediaType: manifestType,
    config: descriptor("application/vnd.oci.image.config.v1+json", config),
    layers: plan.map(({ digest, size }) => ({
      mediaType: "application/vnd.oci.image.layer.v1.tar+gzip",
      digest,
      size,
    })),
  });
  const index = encode({
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.index.v1+json",
    manifests: [descriptor(manifestType, manifest)],
  });
  return Object.freeze({
    layout: encode({ imageLayoutVersion: "1.0.0" }),
    index,
    manifest,
    config,
  });
}

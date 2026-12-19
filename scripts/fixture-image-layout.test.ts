import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { verifyFixtureImageBase } from "./fixture-image-base.mjs";
import { fixtureImageLayoutMetadata } from "./fixture-image-layout.mjs";
import { imageBaseMetadataFixture } from "./fixtures/image-base-metadata.mjs";

function prepare() {
  const { manifestBytes, configBytes } = imageBaseMetadataFixture();
  return { manifestBytes, configBytes, base: verifyFixtureImageBase(manifestBytes, configBytes) };
}

function reference(json: string, kind: string) {
  return {
    digest: `sha256:${createHash("sha256").update(json).digest("hex")}`,
    size: Buffer.byteLength(json),
    mediaType: `application/vnd.oci.image.${kind}.v1+json`,
  };
}

it("binds one untagged manifest and strips all inherited runtime settings", () => {
  const { base, configBytes, manifestBytes } = prepare();
  const result = fixtureImageLayoutMetadata(base);
  if (!result) throw new Error("missing layout");
  expect(Object.keys(result)).toEqual(["layout", "index", "manifest", "config"]);
  expect(result.layout).toBe('{"imageLayoutVersion":"1.0.0"}');
  expect(JSON.parse(result.index)).toStrictEqual({
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.index.v1+json",
    manifests: [reference(result.manifest, "manifest")],
  });
  const layers = JSON.parse(manifestBytes.toString()).layers;
  expect(layers).toHaveLength(8);
  expect(JSON.parse(result.manifest)).toStrictEqual({
    schemaVersion: 2,
    mediaType: "application/vnd.oci.image.manifest.v1+json",
    config: reference(result.config, "config"),
    layers,
  });
  expect(JSON.parse(result.config)).toStrictEqual({
    architecture: "amd64",
    os: "linux",
    config: {
      User: "10001:10001",
      Env: ["PATH=/usr/local/bin:/usr/bin:/bin"],
      Healthcheck: { Test: ["NONE"] },
    },
    rootfs: JSON.parse(configBytes.toString()).rootfs,
  });
  for (const json of Object.values(result))
    expect(Buffer.byteLength(json)).toBeLessThanOrEqual(8192);
  expect(Object.isFrozen(result)).toBe(true);
  manifestBytes.fill(0);
  configBytes.fill(0);
  expect(fixtureImageLayoutMetadata(base)).toStrictEqual(result);
  expect(fixtureImageLayoutMetadata(prepare().base)).toStrictEqual(result);
});

it("rejects forged, serialized, corrupted and foreign evidence without inspecting properties", async () => {
  const { base, manifestBytes, configBytes } = prepare();
  const trap = vi.fn(() => {
    throw new Error("unexpected access");
  });
  vi.resetModules();
  const foreign = await import("./fixture-image-base.mjs");
  const other = foreign.verifyFixtureImageBase(manifestBytes, configBytes);
  configBytes[0] = 0;
  for (const input of [
    null,
    undefined,
    { ...base },
    JSON.parse(JSON.stringify(base)),
    new Proxy(base, { get: trap }),
    other,
    verifyFixtureImageBase(manifestBytes, configBytes),
  ]) {
    expect(fixtureImageLayoutMetadata(input)).toBeUndefined();
  }
  expect(trap).not.toHaveBeenCalled();
});

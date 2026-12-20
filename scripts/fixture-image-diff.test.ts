import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { createInflateRaw, gzipSync } from "node:zlib";
import { expect, it, vi } from "vitest";
import { verifyFixtureImageBase } from "./fixture-image-base.mjs";
import { fixtureDiffIds, measureFixtureDiff } from "./fixture-image-diff.mjs";
import { imageBaseMetadataFixture } from "./fixtures/image-base-metadata.mjs";

vi.mock("node:zlib", async (original) => {
  const actual = await original<typeof import("node:zlib")>();
  return { ...actual, createInflateRaw: vi.fn(actual.createInflateRaw) };
});

const plain = Buffer.alloc(160_000, 42);
const gzip = gzipSync(plain, { level: 0 });
const id = `sha256:${createHash("sha256").update(plain).digest("hex")}`;
const signal = new AbortController().signal;
const prior = 2 ** 31 - plain.length;

it("requires the private metadata match and preserves configuration order", () => {
  const { manifestBytes, configBytes } = imageBaseMetadataFixture();
  const base = verifyFixtureImageBase(manifestBytes, configBytes);
  expect(fixtureDiffIds(base)).toEqual(JSON.parse(configBytes.toString()).rootfs.diff_ids);
  expect(fixtureDiffIds({ ...base })).toBeUndefined();
});

it("streams multiple input and output chunks right up to the aggregate limit", async () => {
  await expect(measureFixtureDiff(gzip, id, prior, signal)).resolves.toBe(plain.length);
  await expect(measureFixtureDiff(gzip, id, prior + 1, signal)).rejects.toThrow(
    "diff_output_limit",
  );
  await expect(measureFixtureDiff(gzipSync(plain), id, 0, signal)).resolves.toBe(plain.length);
});
it.each([0, 2, 3, 10, -8, -4])("rejects corruption at offset %i", async (index) => {
  const bytes = Buffer.from(gzip);
  const at = index < 0 ? bytes.length + index : index;
  bytes[at] = (bytes[at] ?? 0) ^ 255;
  await expect(measureFixtureDiff(bytes, id, 0, signal)).rejects.toThrow(
    index < 0
      ? "diff_trailer_invalid"
      : index === 10
        ? "diff_decoder_failed"
        : "diff_header_invalid",
  );
});
it.each([
  ["short", gzip.subarray(0, 18)],
  ["truncated", gzip.subarray(0, -10)],
  ["empty", gzipSync("")],
  ["second member", Buffer.concat([gzip, gzipSync("")])],
  [
    "padding before trailer",
    Buffer.concat([gzip.subarray(0, -8), Buffer.alloc(1), gzip.subarray(-8)]),
  ],
  ["repeated trailer", Buffer.concat([gzip, gzip.subarray(-8)])],
] as const)("rejects %s", async (_, bytes) => {
  await expect(measureFixtureDiff(bytes, id, 0, signal)).rejects.toThrow(
    /diff_(header_invalid|decoder_failed|body_length|trailer_invalid)/,
  );
});
it("rejects pre-cancellation and closes an interrupted inflate", async () => {
  const controller = new AbortController();
  const pending = measureFixtureDiff(gzip, id, 0, controller.signal);
  controller.abort();
  await expect(pending).rejects.toThrow("cancelled");
  await expect(measureFixtureDiff(gzip, id, 0, controller.signal)).rejects.toThrow("cancelled");
});
it("retains the first error and gives missing closure precedence", async () => {
  const stream = Object.assign(new EventEmitter(), { write: () => false, destroy: vi.fn() });
  vi.mocked(createInflateRaw).mockReturnValueOnce(
    stream as unknown as ReturnType<typeof createInflateRaw>,
  );
  vi.useFakeTimers();
  try {
    const controller = new AbortController();
    const stop = vi.fn(() => controller.abort());
    const pending = measureFixtureDiff(gzip, id, 0, controller.signal, stop);
    stream.emit("error", new Error("private"));
    expect(stop).toHaveBeenCalledWith("diff_decoder_failed");
    expect(stream.destroy).toHaveBeenCalledTimes(1);
    const check = expect(pending).rejects.toThrow("closure_unconfirmed");
    await vi.advanceTimersByTimeAsync(5000);
    await check;
    stream.emit("close");
  } finally {
    vi.useRealTimers();
  }
});

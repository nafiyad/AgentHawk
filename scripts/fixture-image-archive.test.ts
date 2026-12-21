import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { readArchive, writeArchive } from "./fixture-image-archive.mjs";
import { archiveFixture } from "./fixtures/image-archive.js";

const blobs = Array.from({ length: 8 }, (_, i) => Buffer.alloc(i === 0 ? 65537 : 512 + i, i));
const sha = (bytes: Buffer) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const layers = blobs.map((b) => ({
  digest: sha(b),
  size: b.length,
  file: `${sha(b).slice(7)}.blob`,
}));
const ids = blobs.map(sha);
const layout = archiveFixture(layers, ids);
async function serialize() {
  const chunks: Buffer[] = [];
  const report = await writeArchive(
    {
      write: async (b, o, n, p) => {
        expect(n).toBeLessThanOrEqual(65536);
        const partial = Math.min(n, 8191);
        chunks.push(Buffer.from(b.subarray(o, o + partial)));
        expect(p).toBe(chunks.slice(0, -1).reduce((a, c) => a + c.length, 0));
        return { bytesWritten: partial };
      },
    },
    layout,
    layers,
    blobs,
  );
  const bytes = Buffer.concat(chunks);
  expect(report).toEqual({ digest: sha(bytes), size: bytes.length });
  return bytes;
}
function verify(bytes: Buffer, expected = ids) {
  return readArchive(
    { read: async (b, o, n, p) => ({ bytesRead: bytes.copy(b, o, p, p + Math.min(n, 4093)) }) },
    layout,
    layers,
    expected,
  );
}
it("round trips short transfers, with twelve regular entries and exact end blocks", async () => {
  const bytes = await serialize();
  expect(await verify(bytes)).toEqual({ digest: sha(bytes), size: bytes.length });
  let p = 0;
  const names = [];
  for (let i = 0; i < 12; i++) {
    const block = bytes.subarray(p, p + 512);
    names.push(block.toString("ascii", 0, block.indexOf(0)));
    expect(block[156]).toBe(48);
    const length = Number.parseInt(block.toString("ascii", 124, 135), 8);
    const body = bytes.subarray(p + 512, p + 512 + length);
    if (i >= 2) expect(names[i]).toBe(`blobs/sha256/${sha(body).slice(7)}`);
    p += 512 + Math.ceil(length / 512) * 512;
  }
  expect(names.slice(0, 2)).toEqual(["oci-layout", "index.json"]);
  expect(new Set(names).size).toBe(12);
  expect(bytes.subarray(p)).toEqual(Buffer.alloc(1024));
});
it("rejects path, mode, size, checksum, type, prefix, metadata, padding, blob and end mutations", async () => {
  const bytes = await serialize();
  for (const at of [
    0,
    100,
    124,
    148,
    156,
    157,
    257,
    345,
    511,
    512,
    990,
    1024,
    bytes.length - 2048,
    bytes.length - 1,
  ]) {
    const altered = Buffer.from(bytes);
    altered[at] = altered.readUInt8(at) ^ 1;
    await expect(verify(altered)).rejects.toThrow("archive_mismatch");
  }
  for (const bad of [
    bytes.subarray(0, -1),
    Buffer.concat([bytes, Buffer.alloc(1)]),
    Buffer.concat([bytes.subarray(1024, 2048), bytes]),
  ])
    await expect(verify(bad)).rejects.toThrow("archive_mismatch");
});
it.each([0, -1, NaN, 0.5, 65537])("rejects impossible I/O progress %s", async (n) => {
  await expect(
    writeArchive({ write: async () => ({ bytesWritten: n }) }, layout, layers, blobs),
  ).rejects.toThrow("archive_mismatch");
  await expect(
    readArchive({ read: async () => ({ bytesRead: n }) }, layout, layers, ids),
  ).rejects.toThrow("archive_mismatch");
});
it("rejects reordered inputs and missing snapshots", async () => {
  const bytes = await serialize();
  await expect(verify(bytes, [...ids].reverse())).rejects.toThrow("archive_mismatch");
  await expect(
    readArchive(
      { read: async (b, o, n, p) => ({ bytesRead: bytes.copy(b, o, p, p + n) }) },
      layout,
      [...layers].reverse(),
      ids,
    ),
  ).rejects.toThrow("archive_mismatch");
  await expect(
    writeArchive({ write: async () => ({ bytesWritten: 1 }) }, layout, layers, blobs.slice(1)),
  ).rejects.toThrow("archive_mismatch");
});

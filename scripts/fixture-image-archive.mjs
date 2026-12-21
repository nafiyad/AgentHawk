import { createHash } from "node:crypto";

/** @typedef {import("./claude-artifact-storage.mjs").StorageHandle} Handle */
/** @typedef {import("./fixture-image-layer-policy.mjs").ImageLayer} Layer */
/** @typedef {NonNullable<ReturnType<typeof import("./fixture-image-layout.mjs").fixtureImageLayoutMetadata>>} Layout */
const LIMIT = 410_000_000;
const CHUNK = 65_536;
const prefix = "blobs/sha256/";

/** @returns {never} */
function mismatch() {
  throw new Error("archive_mismatch");
}

/** @param {string} value */
function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

/** @param {string} name @param {number} size */
function header(name, size) {
  if (!/^(?:oci-layout|index\.json|blobs\/sha256\/[0-9a-f]{64})$/.test(name)) mismatch();
  const block = Buffer.alloc(512);
  block.write(name);
  block.write("0000600", 100);
  block.write("0000000", 108);
  block.write("0000000", 116);
  block.write(size.toString(8).padStart(11, "0"), 124);
  block.write("00000000000", 136);
  block.fill(32, 148, 156);
  block[156] = 48;
  block.write("ustar", 257);
  block.write("00", 263);
  block.write("0000000", 329);
  block.write("0000000", 337);
  const sum = block.reduce((a, b) => a + b, 0);
  block.write(sum.toString(8).padStart(6, "0"), 148);
  block[154] = 0;
  return block;
}

/** @param {Pick<Handle,"write">} handle @param {Layout} layout @param {readonly Layer[]} layers @param {Buffer[]} snapshots */
export async function writeArchive(handle, layout, layers, snapshots) {
  let position = 0;
  const hash = createHash("sha256");
  /** @param {Buffer} data */
  async function emit(data) {
    if (position + data.length > LIMIT) mismatch();
    hash.update(data);
    for (let offset = 0; offset < data.length; ) {
      const length = Math.min(CHUNK, data.length - offset);
      const { bytesWritten: n } = await handle.write(data, offset, length, position);
      if (!Number.isInteger(n) || n <= 0 || n > length) mismatch();
      offset += n;
      position += n;
    }
  }
  /** @param {string} name @param {Buffer} body */
  async function file(name, body) {
    await emit(header(name, body.length));
    await emit(body);
    await emit(Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  if (layers.length !== 8 || snapshots.length !== 8) mismatch();
  await file("oci-layout", Buffer.from(layout.layout));
  await file("index.json", Buffer.from(layout.index));
  await file(prefix + digest(layout.manifest), Buffer.from(layout.manifest));
  await file(prefix + digest(layout.config), Buffer.from(layout.config));
  for (const [index, layer] of layers.entries()) {
    const bytes = snapshots[index];
    if (!bytes || bytes.length !== layer.size) mismatch();
    await file(prefix + layer.digest.slice(7), bytes);
  }
  await emit(Buffer.alloc(1024));
  return { size: position, digest: `sha256:${hash.digest("hex")}` };
}

// Decode the fixed profile separately. No stored length or path drives I/O.
/** @param {Buffer} block @param {string} path @param {number} size */
function validateHeader(block, path, size) {
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += i >= 148 && i < 156 ? 32 : block.readUInt8(i);
  const zero = "\0";
  const expected = [
    path.padEnd(100, zero),
    "0000600",
    "0000000",
    "0000000",
    size.toString(8).padStart(11, "0"),
    "00000000000",
    `${sum.toString(8).padStart(6, "0") + zero} 0${zero.repeat(100)}ustar`,
    `00${zero.repeat(64)}0000000`,
    "0000000",
    zero.repeat(167),
  ];
  // The pathname already occupies its entire field.
  if (block.toString("latin1") !== expected[0] + expected.slice(1).join(zero)) mismatch();
}

/** @param {Pick<Handle,"read">} handle @param {Layout} layout @param {readonly Layer[]} layers @param {readonly string[]} ids */
export async function readArchive(handle, layout, layers, ids) {
  let position = 0;
  const hash = createHash("sha256");
  /** @param {number} length */
  async function take(length) {
    if (length > CHUNK || position + length > LIMIT) mismatch();
    const data = Buffer.alloc(length);
    for (let offset = 0; offset < length; ) {
      const { bytesRead: n } = await handle.read(data, offset, length - offset, position);
      if (!Number.isInteger(n) || n <= 0 || n > length - offset) mismatch();
      position += n;
      offset += n;
    }
    hash.update(data);
    return data;
  }
  /** @param {number} length */
  async function zeros(length) {
    if ((await take(length)).some((byte) => byte !== 0)) mismatch();
  }
  const documents = [
    ["oci-layout", layout.layout],
    ["index.json", layout.index],
    [`blobs/sha256/${digest(layout.manifest)}`, layout.manifest],
    [`blobs/sha256/${digest(layout.config)}`, layout.config],
  ];
  for (const [path, json] of documents) {
    const bytes = Buffer.from(json);
    validateHeader(await take(512), path, bytes.length);
    if (!(await take(bytes.length)).equals(bytes)) mismatch();
    await zeros(-position & 511);
  }
  // Only parse the bounded trusted documents after byte equality, never arbitrary tar JSON.
  const index = JSON.parse(layout.index);
  const manifest = JSON.parse(layout.manifest);
  const config = JSON.parse(layout.config);
  if (
    index.manifests.length !== 1 ||
    index.manifests[0].digest !== `sha256:${digest(layout.manifest)}` ||
    index.manifests[0].size !== Buffer.byteLength(layout.manifest) ||
    manifest.config.digest !== `sha256:${digest(layout.config)}` ||
    manifest.config.size !== Buffer.byteLength(layout.config) ||
    layers.length !== 8 ||
    manifest.layers.length !== 8 ||
    ids.length !== 8 ||
    config.rootfs.type !== "layers" ||
    config.rootfs.diff_ids.length !== 8 ||
    layers.some(
      (layer, i) =>
        manifest.layers[i].digest !== layer.digest ||
        manifest.layers[i].size !== layer.size ||
        config.rootfs.diff_ids[i] !== ids[i],
    )
  )
    mismatch();
  for (const layer of layers) {
    validateHeader(await take(512), `blobs/sha256/${layer.digest.slice(7)}`, layer.size);
    const blob = createHash("sha256");
    for (let left = layer.size; left > 0; left -= CHUNK)
      blob.update(await take(Math.min(left, CHUNK)));
    if (`sha256:${blob.digest("hex")}` !== layer.digest) mismatch();
    await zeros(-position & 511);
  }
  await zeros(1024);
  if ((await handle.read(Buffer.alloc(1), 0, 1, position)).bytesRead !== 0) mismatch();
  return { size: position, digest: `sha256:${hash.digest("hex")}` };
}

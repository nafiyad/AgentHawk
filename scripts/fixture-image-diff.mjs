import { createHash } from "node:crypto";
import { crc32, createInflateRaw } from "node:zlib";
import { fixtureImageBaseInputs } from "./fixture-image-base.mjs";

const CHUNK = 65_536;
const LIMIT = 2 ** 30;

/** @param {Buffer} bytes @param {number} end */
function bodyStart(bytes, end) {
  const header = bytes.subarray(0, Math.min(end, 4096));
  if (end <= 10 || header.readUIntLE(0, 3) !== 0x088b1f) throw new Error("diff_header_invalid");
  const flags = header.readUInt8(3);
  if (flags & 0xe0) throw new Error("diff_header_invalid");
  let offset = 10;
  if (flags & 4) {
    if (offset + 2 > header.length) throw new Error("diff_header_invalid");
    const stop = offset + 2 + header.readUInt16LE(offset);
    if (stop > header.length) throw new Error("diff_header_invalid");
    offset += 2;
    while (offset < stop) {
      if (offset + 4 > stop) throw new Error("diff_header_invalid");
      offset += 4 + header.readUInt16LE(offset + 2);
    }
    if (offset !== stop) throw new Error("diff_header_invalid");
  }
  for (const flag of [8, 16]) {
    if (!(flags & flag)) continue;
    // Never decode, emit or use embedded names or comments.
    const nul = header.indexOf(0, offset);
    if (nul < 0) throw new Error("diff_header_invalid");
    offset = nul + 1;
  }
  if (flags & 2) {
    if (
      offset + 2 > header.length ||
      header.readUInt16LE(offset) !== (crc32(header.subarray(0, offset)) & 0xffff)
    )
      throw new Error("diff_header_invalid");
    offset += 2;
  }
  if (offset >= end) throw new Error("diff_header_invalid");
  return offset;
}

/** @param {unknown} base */
export function fixtureDiffIds(base) {
  const inputs = fixtureImageBaseInputs(base);
  if (!inputs) return undefined;
  const config = /** @type {{rootfs: {diff_ids: string[]}}} */ (
    JSON.parse(inputs.configBytes.toString("utf8"))
  );
  return Object.freeze(config.rootfs.diff_ids);
}

/**
 * Internal measurement only. The caller owns a private, pin-checked snapshot.
 * Accept one fixed-profile gzip member. Raw inflate exposes the exact consumed
 * deflate length, so concatenated members and ignored padding cannot pass.
 * @param {Buffer} bytes
 * @param {string} expected
 * @param {number} prior
 * @param {AbortSignal} signal
 * @param {(reason: string) => void} [stop]
 * @returns {Promise<number>}
 */
export async function measureFixtureDiff(bytes, expected, prior, signal, stop) {
  const end = bytes.length - 8;
  const startOfBody = bodyStart(bytes, end);
  if (!Number.isSafeInteger(prior) || prior < 0 || prior >= 2 * LIMIT)
    throw new Error("diff_output_limit");
  if (signal.aborted) throw new Error("cancelled");
  const maximum = Math.min(LIMIT, 2 * LIMIT - prior);
  const hash = createHash("sha256");
  const decoder = createInflateRaw({ chunkSize: CHUNK });
  return new Promise((resolve, reject) => {
    let offset = startOfBody;
    let count = 0;
    let size = 0;
    let crc = 0;
    let failed = "";
    let ended = false;
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer;
    const close = () => {
      if (timer) return;
      timer = setTimeout(() => {
        signal.removeEventListener("abort", fail);
        reject(new Error("closure_unconfirmed"));
      }, 5000);
      decoder.destroy();
    };
    /** @param {string} code */
    const rejectStream = (code) => {
      if (failed) return;
      failed = code;
      if (!signal.aborted) stop?.(code);
      close();
    };
    const fail = () => rejectStream(signal.aborted ? "cancelled" : "diff_decoder_failed");
    decoder.once("close", () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", fail);
      if (failed || !ended || signal.aborted)
        return reject(new Error(failed || "diff_decoder_failed"));
      if (offset !== end || decoder.bytesWritten !== end - startOfBody)
        return reject(new Error("diff_body_length"));
      if (!size || size !== bytes.readUInt32LE(end + 4) || crc !== bytes.readUInt32LE(end))
        return reject(new Error("diff_trailer_invalid"));
      if (`sha256:${hash.digest("hex")}` !== expected) return reject(new Error("diff_id_mismatch"));
      resolve(size);
    });
    decoder.on("error", fail);
    decoder.on("data", (/** @type {Buffer} */ chunk) => {
      if (failed || ++count > 65_536 || chunk.length > CHUNK || size + chunk.length > maximum)
        return rejectStream("diff_output_limit");
      size += chunk.length;
      crc = crc32(chunk, crc);
      hash.update(chunk);
    });
    decoder.once("end", () => {
      ended = true;
      close();
    });
    signal.addEventListener("abort", fail, { once: true });
    const pump = () => {
      if (failed || ended) return;
      try {
        while (offset < end) {
          const start = offset;
          offset = Math.min(end, offset + CHUNK);
          if (!decoder.write(bytes.subarray(start, offset))) return;
        }
        decoder.end();
      } catch {
        fail();
      }
    };
    decoder.on("drain", pump);
    pump();
  });
}

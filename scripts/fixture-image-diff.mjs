import { createHash } from "node:crypto";
import { crc32, createInflateRaw } from "node:zlib";
import { fixtureImageBaseInputs } from "./fixture-image-base.mjs";

const CHUNK = 65_536;
const LIMIT = 2 ** 30;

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
  if (end <= 10 || bytes.readUInt32LE(0) !== 0x00088b1f) throw new Error("diff_header_invalid");
  if (!Number.isSafeInteger(prior) || prior < 0 || prior >= 2 * LIMIT)
    throw new Error("diff_output_limit");
  if (signal.aborted) throw new Error("cancelled");
  const maximum = Math.min(LIMIT, 2 * LIMIT - prior);
  const hash = createHash("sha256");
  const decoder = createInflateRaw({ chunkSize: CHUNK });
  return new Promise((resolve, reject) => {
    let offset = 10;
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
      if (offset !== end || decoder.bytesWritten !== end - 10)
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

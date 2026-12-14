/**
 * HMAC signing for answer tokens, using Web Crypto so it runs the same in Node
 * and on Cloudflare Workers. Server-only: never import this from a client file.
 */

const encoder = new TextEncoder();
const LABEL = "tlicho-answer-signing-v1";

const toBase64Url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const hmacKey = (secret: string) =>
  crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

const keys = new Map<string, Promise<CryptoKey>>();

/** A signing key derived from the base secret, so the base is never used directly. */
const derivedKey = (secret: string) => {
  let key = keys.get(secret);
  if (!key) {
    key = hmacKey(secret)
      .then((base) => crypto.subtle.sign("HMAC", base, encoder.encode(LABEL)))
      .then((derived) =>
        crypto.subtle.importKey(
          "raw",
          derived,
          { name: "HMAC", hash: "SHA-256" },
          false,
          ["sign"]
        )
      );
    keys.set(secret, key);
  }
  return key;
};

export const signAnswerData = async (secret: string, data: string) =>
  toBase64Url(
    await crypto.subtle.sign(
      "HMAC",
      await derivedKey(secret),
      encoder.encode(data)
    )
  );

/** Compares two strings without stopping at the first difference. */
export const safeEqual = (left: string, right: string) => {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1)
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
};

export const encodeBase64Url = (text: string) =>
  toBase64Url(encoder.encode(text).buffer as ArrayBuffer);

export const decodeBase64Url = (value: string) => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return new TextDecoder().decode(
    Uint8Array.from(binary, (character) => character.charCodeAt(0))
  );
};

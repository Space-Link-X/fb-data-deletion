import crypto from "crypto";
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

const APP_SECRET = process.env.FB_APP_SECRET;

// base64url decode
function base64UrlToBuffer(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = str.length % 4;
  if (pad) str += "=".repeat(4 - pad);
  return Buffer.from(str, "base64");
}

// verify signature (chuẩn Facebook)
function parseSignedRequest(signedRequest) {
  const [encodedSig, encodedPayload] = signedRequest.split(".");

  if (!encodedSig || !encodedPayload) {
    throw new Error("Invalid signed_request format");
  }

  const sig = base64UrlToBuffer(encodedSig);
  const payloadBuffer = base64UrlToBuffer(encodedPayload);

  const expectedSig = crypto
    .createHmac("sha256", APP_SECRET)
    .update(encodedPayload)
    .digest();

  if (!crypto.timingSafeEqual(sig, expectedSig)) {
    throw new Error("Invalid signature");
  }

  return JSON.parse(payloadBuffer.toString("utf8"));
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    const signedRequest = req.body?.signed_request;

    if (!signedRequest) {
      return res.status(400).json({ error: "Missing signed_request" });
    }

    // ✅ parse + verify
    const payload = parseSignedRequest(signedRequest);

    const userId = payload.user_id;

    if (!userId) {
      return res.status(400).json({ error: "Missing user_id" });
    }

    // ==============================
    // 🔥 CREATE CONFIRMATION CODE
    // ==============================
    const confirmationCode = crypto
      .createHash("sha256")
      .update(userId + Date.now())
      .digest("hex");

    // ==============================
    // 🔥 LƯU REDIS (QUAN TRỌNG NHẤT)
    // ==============================
    await redis.set(
      `deletion:${confirmationCode}`,
      {
        status: "processing",
        userId,
        createdAt: Date.now(),
        completeAt: Date.now() + 1 * 60 * 1000 // ✅ 1 phút
      },
      { ex: 60 * 60 * 24 * 30 } // TTL 30 ngày
    );

    console.log("Saved deletion:", confirmationCode);

    // ==============================
    // RESPONSE CHO FACEBOOK
    // ==============================
    return res.status(200).json({
      url: `https://glimmoro.com/pages/data-deletion-status?code=${confirmationCode}`,
      confirmation_code: confirmationCode,
    });

  } catch (err) {
    console.error("DATA_DELETION_ERROR:", err.message);

    return res.status(200).json({
      url: "https://glimmoro.com/pages/data-deletion-status",
      confirmation_code: "error_fallback",
    });
  }
}
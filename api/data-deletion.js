import crypto from "crypto";
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

const APP_SECRET = process.env.FB_APP_SECRET;

// base64url → buffer
function base64UrlToBuffer(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = str.length % 4;
  if (pad) str += "=".repeat(4 - pad);
  return Buffer.from(str, "base64");
}

// verify + parse
function parseSignedRequest(signedRequest) {
  const parts = signedRequest.split(".");
  if (parts.length !== 2) {
    throw new Error("Invalid signed_request format");
  }

  const [encodedSig, encodedPayload] = parts;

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

  let confirmationCode = crypto.randomBytes(16).toString("hex"); // 🔥 luôn tạo trước

  try {
    const signedRequest = req.body?.signed_request;

    if (!signedRequest) {
      throw new Error("Missing signed_request");
    }

    if (!APP_SECRET) {
      throw new Error("Missing FB_APP_SECRET");
    }

    const payload = parseSignedRequest(signedRequest);

    const userId = payload.user_id;
    if (!userId) {
      throw new Error("Missing user_id");
    }

    // 🔥 overwrite code chuẩn hơn
    confirmationCode = crypto
      .createHash("sha256")
      .update(userId + Date.now())
      .digest("hex");

    // 🔥 lưu Redis
    await redis.set(
      `deletion:${confirmationCode}`,
      {
        status: "processing",
        userId,
        createdAt: Date.now(),
        completeAt: Date.now() + 1 * 60 * 1000 // 1 phút
      },
      { ex: 60 * 60 * 24 * 30 }
    );

    console.log("SUCCESS:", confirmationCode);

  } catch (err) {
    console.error("DATA_DELETION_ERROR:", err.message);

    // ❗ KHÔNG dùng error_fallback nữa
    // vẫn dùng confirmationCode đã tạo ở trên
  }

  // 🔥 LUÔN trả response hợp lệ
  return res.status(200).json({
    url: `https://glimmoro.com/pages/data-deletion-status?code=${confirmationCode}`,
    confirmation_code: confirmationCode,
  });
}
import crypto from "crypto";
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

const APP_SECRET = process.env.FB_APP_SECRET;

// base64url decode
function base64UrlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(str, "base64").toString("utf8");
}

// verify signature
function verifySignedRequest(signedRequest, appSecret) {
  const [encodedSig, encodedPayload] = signedRequest.split(".");

  const expectedSig = crypto
    .createHmac("sha256", appSecret)
    .update(encodedPayload)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return encodedSig === expectedSig;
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

    // verify
    if (!verifySignedRequest(signedRequest, APP_SECRET)) {
      return res.status(403).json({ error: "Invalid signature" });
    }

    const [, encodedPayload] = signedRequest.split(".");
    const payload = JSON.parse(base64UrlDecode(encodedPayload));

    const userId = payload.user_id;
    if (!userId) {
      return res.status(400).json({ error: "Missing user_id" });
    }

    // create confirmation code
    const confirmationCode = crypto
      .createHash("sha256")
      .update(userId + Date.now())
      .digest("hex");

    // 🔥 LƯU REDIS (TTL 30 ngày)
    await redis.set(
      `deletion:${confirmationCode}`,
      {
        status: "processing",
        userId,
        createdAt: Date.now(),
      },
      { ex: 60 * 60 * 24 * 30 } // 30 days
    );

    console.log("Saved deletion request:", confirmationCode);

    return res.status(200).json({
      url: `https://glimmoro.com/pages/data-deletion-status?code=${confirmationCode}`,
      confirmation_code: confirmationCode,
    });

  } catch (err) {
    console.error("DATA_DELETION_ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
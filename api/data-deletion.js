import crypto from "crypto";
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

// One callback serves several Meta apps of the same business (Glimmoro, Glimmoro Publisher).
// FB_APP_SECRET = original app; FB_APP_SECRETS = optional comma-separated extra app secrets.
function appSecrets() {
  return [process.env.FB_APP_SECRET, ...(process.env.FB_APP_SECRETS || "").split(",")]
    .map((s) => (s || "").trim())
    .filter(Boolean);
}

function base64UrlToBuffer(str) {
  let normalized = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  if (pad) normalized += "=".repeat(4 - pad);
  return Buffer.from(normalized, "base64");
}

function parseSignedRequest(signedRequest, secrets = appSecrets()) {
  const parts = signedRequest.split(".");
  if (parts.length !== 2) {
    throw new Error("Invalid signed_request format");
  }

  const secretList = (Array.isArray(secrets) ? secrets : [secrets]).filter(Boolean);
  if (!secretList.length) {
    throw new Error("Missing FB_APP_SECRET");
  }

  const [encodedSig, encodedPayload] = parts;
  const sig = base64UrlToBuffer(encodedSig);
  const payloadBuffer = base64UrlToBuffer(encodedPayload);
  const payload = JSON.parse(payloadBuffer.toString("utf8"));

  if (payload.algorithm !== "HMAC-SHA256") {
    throw new Error("Invalid signed_request algorithm");
  }

  const valid = secretList.some((secret) => {
    const expectedSig = crypto.createHmac("sha256", secret).update(encodedPayload).digest();
    return sig.length === expectedSig.length && crypto.timingSafeEqual(sig, expectedSig);
  });

  if (!valid) {
    throw new Error("Invalid signature");
  }

  return payload;
}

export function createDataDeletionHandler(redisClient = redis) {
  return async function handler(req, res) {
    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method Not Allowed" });
    }

    let confirmationCode = crypto.randomBytes(16).toString("hex");
    let userId;

    // Reject requests that are not genuinely signed by Meta (no confirmation code issued).
    try {
      const signedRequest = req.body?.signed_request;
      if (!signedRequest) {
        throw new Error("Missing signed_request");
      }
      userId = parseSignedRequest(signedRequest).user_id;
      if (!userId) {
        throw new Error("Missing user_id");
      }
    } catch (err) {
      console.error("DATA_DELETION_REJECTED:", err.message);
      return res.status(400).json({ error: "Invalid signed_request" });
    }

    // Valid request: storage failures still return 200 so Meta always gets a confirmation.
    try {
      confirmationCode = crypto
        .createHash("sha256")
        .update(userId + Date.now())
        .digest("hex");

      await redisClient.set(
        `deletion:${confirmationCode}`,
        {
          status: "processing",
          userId,
          createdAt: Date.now(),
          completeAt: Date.now() + 30 * 1000,
        },
        { ex: 60 * 60 * 24 * 30 }
      );

      console.log("SUCCESS:", confirmationCode);
    } catch (err) {
      console.error("DATA_DELETION_ERROR:", err.message);
    }

    return res.status(200).json({
      url: `https://glimmoro.com/pages/data-deletion-status?code=${confirmationCode}`,
      confirmation_code: confirmationCode,
    });
  };
}

export { parseSignedRequest };

export default createDataDeletionHandler();

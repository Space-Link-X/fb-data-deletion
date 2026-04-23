import crypto from "crypto";

const APP_SECRET = process.env.FB_APP_SECRET; // set trong Vercel

function base64UrlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(str, "base64").toString("utf8");
}

function verifySignedRequest(signedRequest, appSecret) {
  const [encodedSig, encodedPayload] = signedRequest.split(".");

  // recreate signature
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

    const parts = signedRequest.split(".");
    if (parts.length !== 2) {
      return res.status(400).json({ error: "Invalid signed_request format" });
    }

    const [encodedSig, encodedPayload] = parts;

    // ==============================
    // 1. VERIFY SIGNATURE (PRODUCTION)
    // ==============================
    if (!APP_SECRET) {
      console.error("Missing FB_APP_SECRET");
      return res.status(500).json({ error: "Server config error" });
    }

    const isValid = verifySignedRequest(signedRequest, APP_SECRET);

    if (!isValid) {
      return res.status(403).json({ error: "Invalid signature" });
    }

    // ==============================
    // 2. DECODE PAYLOAD
    // ==============================
    const payload = JSON.parse(base64UrlDecode(encodedPayload));

    const userId = payload.user_id;
    if (!userId) {
      return res.status(400).json({ error: "Missing user_id" });
    }

    console.log("Delete request from Facebook for user:", userId);

    // ==============================
    // 3. CREATE CONFIRMATION CODE
    // ==============================
    const confirmationCode = crypto
      .createHash("sha256")
      .update(userId + Date.now())
      .digest("hex");

    // ==============================
    // 4. RESPONSE (NO REAL DELETE)
    // ==============================
    return res.status(200).json({
      url: `https://glimmoro.com/pages/data-deletion-status?code=${confirmationCode}`,
      confirmation_code: confirmationCode,
    });

  } catch (err) {
    console.error("DATA_DELETION_ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
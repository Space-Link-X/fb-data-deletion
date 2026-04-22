import crypto from "crypto";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    const signedRequest = req.body?.signed_request;

    if (!signedRequest) {
      return res.status(400).json({ error: "Missing signed_request" });
    }

    // ==============================
    // 1. SPLIT SIGNED REQUEST
    // ==============================
    const [encodedSig, encodedPayload] = signedRequest.split(".");

    if (!encodedSig || !encodedPayload) {
      return res.status(400).json({ error: "Invalid signed_request format" });
    }

    // ==============================
    // 2. DECODE PAYLOAD
    // ==============================
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64").toString("utf8")
    );

    const userId = payload.user_id;

    if (!userId) {
      return res.status(400).json({ error: "Missing user_id" });
    }

    // ==============================
    // 3. CREATE CONFIRMATION CODE
    // ==============================
    const confirmationCode = crypto
      .createHash("sha256")
      .update(userId + Date.now())
      .digest("hex");

    // ==============================
    // 4. RESPONSE (META REQUIRED FORMAT)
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

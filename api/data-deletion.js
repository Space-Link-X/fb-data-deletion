import crypto from "crypto";

const APP_SECRET = process.env.FB_APP_SECRET;

// convert base64url → buffer
function base64UrlToBuffer(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = str.length % 4;
  if (pad) {
    str += "=".repeat(4 - pad);
  }
  return Buffer.from(str, "base64");
}

function parseSignedRequest(signedRequest) {
  const [encodedSig, encodedPayload] = signedRequest.split(".");

  if (!encodedSig || !encodedPayload) {
    throw new Error("Invalid signed_request format");
  }

  const sig = base64UrlToBuffer(encodedSig);
  const payloadBuffer = base64UrlToBuffer(encodedPayload);

  const expectedSig = crypto
    .createHmac("sha256", APP_SECRET)
    .update(encodedPayload) // ⚠️ dùng encodedPayload (raw)
    .digest();

  // 🔒 so sánh an toàn
  if (!crypto.timingSafeEqual(sig, expectedSig)) {
    throw new Error("Invalid signature");
  }

  const payload = JSON.parse(payloadBuffer.toString("utf8"));

  return payload;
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

    // ✅ VERIFY + PARSE ĐÚNG CHUẨN FACEBOOK
    const payload = parseSignedRequest(signedRequest);

    const userId = payload.user_id;

    if (!userId) {
      return res.status(400).json({ error: "Missing user_id" });
    }

    // tạo confirmation code
    const confirmationCode = crypto
      .createHash("sha256")
      .update(userId + Date.now())
      .digest("hex");

    return res.status(200).json({
      url: `https://glimmoro.com/pages/data-deletion-status?code=${confirmationCode}`,
      confirmation_code: confirmationCode,
    });

  } catch (err) {
    console.error("DATA_DELETION_ERROR:", err.message);

    // ❗ QUAN TRỌNG: vẫn phải trả JSON hợp lệ
    return res.status(200).json({
      url: "https://glimmoro.com/pages/data-deletion-status",
      confirmation_code: "error_fallback",
    });
  }
}
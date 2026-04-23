import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const code = req.query.code;

  if (!code) {
    return res.status(400).json({ error: "Missing code" });
  }

  try {
    const key = `deletion:${code}`;
    let data = await redis.get(key);

    if (!data) {
      return res.status(404).json({ status: "not_found" });
    }

    const now = Date.now();

    // 🔥 AUTO COMPLETE
    if (
      data.status === "processing" &&
      data.completeAt &&
      now >= data.completeAt
    ) {
      data.status = "completed";

      await redis.set(key, data, {
        ex: 60 * 60 * 24 * 30,
      });
    }

    // 🔥 QUAN TRỌNG NHẤT
    return res.status(200).json({
      status: data.status,
      completeAt: data.completeAt
    });

  } catch (err) {
    console.error("STATUS_ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
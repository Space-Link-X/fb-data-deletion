import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

export function createDeletionStatusHandler(redisClient = redis) {
  return async function handler(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");

    if (req.method === "OPTIONS") {
      return res.status(200).end();
    }

    if (req.method !== "GET") {
      return res.status(405).json({ error: "Method Not Allowed" });
    }

    const code = req.query.code;

    if (!code) {
      return res.status(400).json({ error: "Missing code" });
    }

    try {
      const key = `deletion:${code}`;
      let data = await redisClient.get(key);

      if (!data) {
        return res.status(404).json({ status: "not_found" });
      }

      const now = Date.now();

      if (data.status === "processing" && data.completeAt && now >= data.completeAt) {
        data.status = "completed";

        await redisClient.set(key, data, {
          ex: 60 * 60 * 24 * 30,
        });
      }

      return res.status(200).json({
        status: data.status,
        completeAt: data.completeAt,
      });
    } catch (err) {
      console.error("STATUS_ERROR:", err);
      return res.status(500).json({ error: "Server error" });
    }
  };
}

export default createDeletionStatusHandler();

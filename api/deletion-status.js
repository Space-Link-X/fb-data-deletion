import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

export default async function handler(req, res) {
  // ✅ CORS FIX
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
    const data = await redis.get(`deletion:${code}`);

    if (!data) {
      return res.status(404).json({ status: "not_found" });
    }

    return res.status(200).json({
      status: data.status,
    });

  } catch (err) {
    console.error("STATUS_ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}
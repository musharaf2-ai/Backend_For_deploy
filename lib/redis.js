import Redis from "ioredis";
import dotenv from "dotenv";

dotenv.config();

const redisUrl = process.env.UPSTASH_REDIS_URL;

if (!redisUrl) {
	console.warn("Warning: UPSTASH_REDIS_URL is not set. Redis features will not work.");
}

export const redis = redisUrl
	? new Redis(redisUrl, {
			retryStrategy: (times) => {
				const delay = Math.min(times * 50, 2000);
				return delay;
			},
			maxRetriesPerRequest: 3,
	  })
	: null;

// Handle Redis connection errors gracefully
if (redis) {
	redis.on("error", (err) => {
		console.error("Redis connection error:", err.message);
	});

	redis.on("connect", () => {
		console.log("Redis connected successfully");
	});
}

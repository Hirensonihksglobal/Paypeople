import Redis from 'ioredis';
import { logger } from './logger.js';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// ─── In-Memory TTL Cache Fallback (Zero downtime if Redis is offline) ─────────
class MemoryCacheFallback {
  constructor() {
    this.store = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key, value, ttlSeconds = 60) {
    this.store.set(key, {
      value,
      expiry: Date.now() + ttlSeconds * 1000,
    });
    // Evict expired entries if memory cache grows over 1000 keys
    if (this.store.size > 1000) {
      const now = Date.now();
      for (const [k, v] of this.store.entries()) {
        if (now > v.expiry) this.store.delete(k);
      }
    }
  }

  del(key) {
    this.store.delete(key);
  }

  deletePattern(pattern) {
    const regex = new RegExp(`^${pattern.replace(/\*/g, '.*')}$`);
    for (const k of this.store.keys()) {
      if (regex.test(k)) {
        this.store.delete(k);
      }
    }
  }
}

const memoryCache = new MemoryCacheFallback();
let redisClient = null;
let redisAvailable = false;

// Initialize ioredis with non-blocking, fault-tolerant configuration
try {
  redisClient = new Redis(REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 1500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    retryStrategy: () => null, // Do not spam reconnect logs if offline
  });

  redisClient
    .connect()
    .then(() => {
      redisAvailable = true;
      logger.info('Connected to Redis acceleration layer.');
    })
    .catch(() => {
      redisAvailable = false;
      logger.info('Redis is offline or unconfigured. Gracefully operating with fast in-memory TTL caching.');
    });

  redisClient.on('error', () => {
    redisAvailable = false;
  });

  redisClient.on('connect', () => {
    redisAvailable = true;
  });
} catch {
  redisAvailable = false;
}

export function isRedisConnected() {
  return redisAvailable;
}

/**
 * Get cached item (Redis if available, else MemoryCache)
 */
export async function getCache(key) {
  try {
    if (redisAvailable && redisClient) {
      const data = await redisClient.get(key);
      if (data) {
        return JSON.parse(data);
      }
    }
  } catch {
    redisAvailable = false;
  }
  return memoryCache.get(key);
}

/**
 * Set cached item with TTL in seconds
 */
export async function setCache(key, value, ttlSeconds = 60) {
  try {
    if (redisAvailable && redisClient) {
      await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    }
  } catch {
    redisAvailable = false;
  }
  memoryCache.set(key, value, ttlSeconds);
}

/**
 * Delete specific cache key
 */
export async function delCache(key) {
  try {
    if (redisAvailable && redisClient) {
      await redisClient.del(key);
    }
  } catch {
    redisAvailable = false;
  }
  memoryCache.del(key);
}

/**
 * Invalidate cache keys matching pattern (e.g. "org:123:dashboard:*")
 */
export async function invalidateCachePattern(pattern) {
  try {
    if (redisAvailable && redisClient) {
      const keys = await redisClient.keys(pattern);
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    }
  } catch {
    redisAvailable = false;
  }
  memoryCache.deletePattern(pattern);
}

export default {
  getCache,
  setCache,
  delCache,
  invalidateCachePattern,
  isRedisConnected,
};

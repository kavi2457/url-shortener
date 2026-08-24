require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const { createClient } = require('redis');
const { encodeBase62 } = require('./utils/base62');

const { createRateLimiter } = require('./middleware/rateLimiter');

const app = express();
app.use(cors());
app.use(express.json());

// Postgres pool (reuses connections, better than one-off Client for a server)
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Redis client
const redisClient = createClient({ url: process.env.REDIS_URL });
redisClient.on('error', (err) => console.error('Redis error:', err));
redisClient.connect();

const rateLimiter = createRateLimiter(redisClient, { windowSeconds: 600, maxRequests: 100 });
app.use('/api/', rateLimiter);

const CACHE_TTL_SECONDS = 24 * 60 * 60; // 24 hours

// POST /api/shorten - create a new short URL
app.post('/api/shorten', async (req, res) => {
  const { longUrl, customAlias, expiresAt } = req.body;

  if (!longUrl) {
    return res.status(400).json({ error: 'longUrl is required' });
  }

  try {
    if (customAlias) {
      const existing = await pool.query(
        'SELECT id FROM urls WHERE short_code = $1',
        [customAlias]
      );
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: 'Custom alias already taken' });
      }
    }

    const insertResult = await pool.query(
      `INSERT INTO urls (long_url, expires_at, short_code)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [longUrl, expiresAt || null, customAlias || null]
    );

    const newId = insertResult.rows[0].id;
    let shortCode = customAlias;

    if (!shortCode) {
      shortCode = encodeBase62(newId);
      await pool.query('UPDATE urls SET short_code = $1 WHERE id = $2', [
        shortCode,
        newId,
      ]);
    }

    res.status(201).json({
      shortCode,
      shortUrl: `${req.protocol}://${req.get('host')}/${shortCode}`,
      longUrl,
    });
  } catch (err) {
    console.error('Error creating short URL:', err);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

// GET /:shortCode - redirect to the original URL, with Redis caching
app.get('/:shortCode', async (req, res) => {
  const { shortCode } = req.params;

  try {
    const cachedUrl = await redisClient.get(`shortcode:${shortCode}`);
    if (cachedUrl) {
      logClickAsync(shortCode, req);
      return res.redirect(cachedUrl);
    }

    const result = await pool.query(
      'SELECT id, long_url, expires_at FROM urls WHERE short_code = $1',
      [shortCode]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Short URL not found' });
    }

    const { long_url, expires_at } = result.rows[0];

    if (expires_at && new Date(expires_at) < new Date()) {
      return res.status(410).json({ error: 'This link has expired' });
    }

    await redisClient.set(`shortcode:${shortCode}`, long_url, {
      EX: CACHE_TTL_SECONDS,
    });

    logClickAsync(shortCode, req);
    res.redirect(long_url);
  } catch (err) {
    console.error('Error redirecting:', err);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

// Fire-and-forget click logging - does NOT block the redirect response
function logClickAsync(shortCode, req) {
  setImmediate(async () => {
    try {
      const urlResult = await pool.query(
        'SELECT id FROM urls WHERE short_code = $1',
        [shortCode]
      );
      if (urlResult.rows.length === 0) return;

      const urlId = urlResult.rows[0].id;
      const ip = req.ip;
      const referrer = req.get('referrer') || null;

      await pool.query(
        `INSERT INTO clicks (url_id, ip, referrer) VALUES ($1, $2, $3)`,
        [urlId, ip, referrer]
      );
    } catch (err) {
      console.error('Error logging click:', err);
    }
  });
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
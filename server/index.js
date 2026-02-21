require('dotenv').config();
const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
const bcrypt = require('bcryptjs');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const URI = process.env.REACT_APP_MONGODB_URI || process.env.MONGODB_URI || process.env.REACT_APP_MONGO_URI;
const DB = 'chatapp';
const YT_KEY = process.env.REACT_APP_YOUTUBE_API_KEY;

let db;

async function connect() {
  const client = await MongoClient.connect(URI);
  db = client.db(DB);
  console.log('MongoDB connected');
}

const parseDuration = (iso) => {
  if (!iso) return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (parseInt(m[1] || 0) * 3600) + (parseInt(m[2] || 0) * 60) + (parseInt(m[3] || 0));
};

const formatDuration = (secs) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
};

app.get('/', (req, res) => {
  res.send(`
    <html>
      <body style="font-family:sans-serif;padding:2rem;background:#00356b;color:white;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0">
        <div style="text-align:center">
          <h1>Chat API Server</h1>
          <p>Backend is running. Use the React app at <a href="http://localhost:3000" style="color:#ffd700">localhost:3000</a></p>
          <p><a href="/api/status" style="color:#ffd700">Check DB status</a></p>
        </div>
      </body>
    </html>
  `);
});

app.get('/api/status', async (req, res) => {
  try {
    const usersCount = await db.collection('users').countDocuments();
    const sessionsCount = await db.collection('sessions').countDocuments();
    res.json({ usersCount, sessionsCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Users ────────────────────────────────────────────────────────────────────

app.post('/api/users', async (req, res) => {
  try {
    const { username, password, email, firstName, lastName } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = String(username).trim().toLowerCase();
    const existing = await db.collection('users').findOne({ username: name });
    if (existing) return res.status(400).json({ error: 'Username already exists' });
    const hashed = await bcrypt.hash(password, 10);
    await db.collection('users').insertOne({
      username: name,
      password: hashed,
      email: email ? String(email).trim().toLowerCase() : null,
      firstName: firstName ? String(firstName).trim() : '',
      lastName: lastName ? String(lastName).trim() : '',
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ error: 'Username and password required' });
    const name = username.trim().toLowerCase();
    const user = await db.collection('users').findOne({ username: name });
    if (!user) return res.status(401).json({ error: 'User not found' });
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ error: 'Invalid password' });
    res.json({
      ok: true,
      username: name,
      firstName: user.firstName || '',
      lastName: user.lastName || '',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Sessions ─────────────────────────────────────────────────────────────────

app.get('/api/sessions', async (req, res) => {
  try {
    const { username } = req.query;
    if (!username) return res.status(400).json({ error: 'username required' });
    const sessions = await db
      .collection('sessions')
      .find({ username })
      .sort({ createdAt: -1 })
      .toArray();
    res.json(
      sessions.map((s) => ({
        id: s._id.toString(),
        agent: s.agent || null,
        title: s.title || null,
        createdAt: s.createdAt,
        messageCount: (s.messages || []).length,
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sessions', async (req, res) => {
  try {
    const { username, agent } = req.body;
    if (!username) return res.status(400).json({ error: 'username required' });
    const { title } = req.body;
    const result = await db.collection('sessions').insertOne({
      username,
      agent: agent || null,
      title: title || null,
      createdAt: new Date().toISOString(),
      messages: [],
    });
    res.json({ id: result.insertedId.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/sessions/:id', async (req, res) => {
  try {
    await db.collection('sessions').deleteOne({ _id: new ObjectId(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/sessions/:id/title', async (req, res) => {
  try {
    const { title } = req.body;
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { title } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Messages ─────────────────────────────────────────────────────────────────

app.post('/api/messages', async (req, res) => {
  try {
    const { session_id, role, content, imageData, charts, toolCalls } = req.body;
    if (!session_id || !role || content === undefined)
      return res.status(400).json({ error: 'session_id, role, content required' });
    const msg = {
      role,
      content,
      timestamp: new Date().toISOString(),
      ...(imageData && {
        imageData: Array.isArray(imageData) ? imageData : [imageData],
      }),
      ...(charts?.length && { charts }),
      ...(toolCalls?.length && { toolCalls }),
    };
    await db.collection('sessions').updateOne(
      { _id: new ObjectId(session_id) },
      { $push: { messages: msg } }
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/messages', async (req, res) => {
  try {
    const { session_id } = req.query;
    if (!session_id) return res.status(400).json({ error: 'session_id required' });
    const doc = await db
      .collection('sessions')
      .findOne({ _id: new ObjectId(session_id) });
    const raw = doc?.messages || [];
    const msgs = raw.map((m, i) => {
      const arr = m.imageData
        ? Array.isArray(m.imageData)
          ? m.imageData
          : [m.imageData]
        : [];
      return {
        id: `${doc._id}-${i}`,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        images: arr.length
          ? arr.map((img) => ({ data: img.data, mimeType: img.mimeType }))
          : undefined,
        charts: m.charts?.length ? m.charts : undefined,
        toolCalls: m.toolCalls?.length ? m.toolCalls : undefined,
      };
    });
    res.json(msgs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── YouTube Channel Data (SSE streaming) ──────────────────────────────────────

app.get('/api/youtube/channel', async (req, res) => {
  const { url, maxVideos = 10 } = req.query;
  const max = Math.min(parseInt(maxVideos) || 10, 100);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    const handleMatch = url.match(/@([\w.-]+)/);
    if (!handleMatch) {
      send({ type: 'error', message: 'Invalid URL. Use: https://www.youtube.com/@channelname' });
      return res.end();
    }
    const handle = handleMatch[1];

    send({ type: 'progress', progress: 5, status: 'Looking up channel...' });

    const channelRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=id,contentDetails,snippet&forHandle=${handle}&key=${YT_KEY}`
    );
    const channelData = await channelRes.json();

    if (!channelData.items?.length) {
      send({ type: 'error', message: `Channel @${handle} not found. Check the URL and try again.` });
      return res.end();
    }

    const channel = channelData.items[0];
    const uploadsPlaylistId = channel.contentDetails.relatedPlaylists.uploads;
    const channelName = channel.snippet.title;

    send({ type: 'progress', progress: 15, status: `Found: ${channelName}. Fetching video list...` });

    // Get video IDs from uploads playlist
    let videoIds = [];
    let nextPageToken = '';

    while (videoIds.length < max) {
      const pageSize = Math.min(50, max - videoIds.length);
      const qs = new URLSearchParams({
        part: 'snippet',
        playlistId: uploadsPlaylistId,
        maxResults: pageSize,
        key: YT_KEY,
        ...(nextPageToken ? { pageToken: nextPageToken } : {}),
      });
      const playlistRes = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${qs}`);
      const playlistData = await playlistRes.json();
      if (!playlistData.items?.length) break;
      videoIds = [...videoIds, ...playlistData.items.map((item) => item.snippet.resourceId.videoId)];
      nextPageToken = playlistData.nextPageToken || '';
      if (!nextPageToken) break;
    }

    videoIds = videoIds.slice(0, max);
    send({ type: 'progress', progress: 30, status: `Found ${videoIds.length} videos. Fetching details...` });

    // Fetch video details in batches of 50
    const allVideos = [];
    for (let i = 0; i < videoIds.length; i += 50) {
      const batch = videoIds.slice(i, i + 50);
      const qs = new URLSearchParams({
        part: 'snippet,statistics,contentDetails',
        id: batch.join(','),
        key: YT_KEY,
      });
      const detailsRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?${qs}`);
      const detailsData = await detailsRes.json();

      for (const video of detailsData.items || []) {
        const durationSecs = parseDuration(video.contentDetails?.duration);
        allVideos.push({
          video_id: video.id,
          title: video.snippet.title,
          description: (video.snippet.description || '').slice(0, 500),
          published_at: video.snippet.publishedAt,
          channel: channelName,
          view_count: parseInt(video.statistics?.viewCount) || 0,
          like_count: parseInt(video.statistics?.likeCount) || 0,
          comment_count: parseInt(video.statistics?.commentCount) || 0,
          duration_seconds: durationSecs,
          duration: formatDuration(durationSecs),
          url: `https://www.youtube.com/watch?v=${video.id}`,
          thumbnail:
            video.snippet.thumbnails?.maxres?.url ||
            video.snippet.thumbnails?.high?.url ||
            video.snippet.thumbnails?.medium?.url ||
            '',
          transcript: null,
        });
      }

      const progress = 30 + Math.floor(((i + batch.length) / videoIds.length) * 35);
      send({
        type: 'progress',
        progress,
        status: `Fetched ${Math.min(i + 50, videoIds.length)}/${videoIds.length} videos...`,
      });
    }

    // Fetch transcripts
    let YoutubeTranscript;
    try {
      const mod = await import('youtube-transcript');
      YoutubeTranscript = mod.YoutubeTranscript;
    } catch (e) {
      console.warn('youtube-transcript import failed:', e.message);
    }

    for (let i = 0; i < allVideos.length; i++) {
      const video = allVideos[i];
      if (YoutubeTranscript) {
        try {
          const transcript = await YoutubeTranscript.fetchTranscript(video.video_id);
          video.transcript = transcript.map((t) => t.text).join(' ').slice(0, 3000);
        } catch {
          video.transcript = null;
        }
      }
      const progress = 65 + Math.floor(((i + 1) / allVideos.length) * 30);
      send({ type: 'progress', progress, status: `Transcript ${i + 1}/${allVideos.length}...` });
    }

    send({ type: 'progress', progress: 99, status: 'Finalizing...' });
    send({ type: 'done', videos: allVideos, channelName });
    res.end();
  } catch (err) {
    send({ type: 'error', message: err.message });
    res.end();
  }
});

// ─────────────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;

connect()
  .then(() => {
    app.listen(PORT, () => console.log(`Server on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });

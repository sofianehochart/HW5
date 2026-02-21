import { useState, useRef } from 'react';
import './YouTubeDownload.css';

export default function YouTubeDownload() {
  const [url, setUrl] = useState('');
  const [maxVideos, setMaxVideos] = useState(10);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [videos, setVideos] = useState(null);
  const [channelName, setChannelName] = useState('');
  const [error, setError] = useState('');
  const esRef = useRef(null);

  const handleDownload = () => {
    if (!url.trim() || downloading) return;
    setError('');
    setVideos(null);
    setProgress(0);
    setStatus('Starting...');
    setDownloading(true);

    // Close any existing connection
    if (esRef.current) esRef.current.close();

    const qs = new URLSearchParams({ url: url.trim(), maxVideos });
    const es = new EventSource(`/api/youtube/channel?${qs}`);
    esRef.current = es;

    es.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'progress') {
        setProgress(data.progress);
        setStatus(data.status);
      } else if (data.type === 'done') {
        setProgress(100);
        setStatus(`Done! ${data.videos.length} videos downloaded.`);
        setVideos(data.videos);
        setChannelName(data.channelName);
        setDownloading(false);
        es.close();
      } else if (data.type === 'error') {
        setError(data.message);
        setDownloading(false);
        setStatus('');
        es.close();
      }
    };

    es.onerror = () => {
      if (downloading) {
        setError('Connection error. Please try again.');
        setDownloading(false);
        setStatus('');
      }
      es.close();
    };
  };

  const handleSaveJson = () => {
    if (!videos) return;
    const blob = new Blob([JSON.stringify(videos, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${channelName.replace(/\s+/g, '_')}_videos.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleStop = () => {
    if (esRef.current) esRef.current.close();
    setDownloading(false);
    setStatus('Stopped.');
  };

  return (
    <div className="yt-download">
      <div className="yt-download-card">
        <h2 className="yt-title">YouTube Channel Download</h2>
        <p className="yt-subtitle">
          Enter a YouTube channel URL to download video metadata, statistics, and transcripts as JSON.
        </p>

        <div className="yt-form">
          <input
            type="text"
            className="yt-url-input"
            placeholder="https://www.youtube.com/@veritasium"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={downloading}
          />
          <div className="yt-options">
            <label className="yt-label">
              Max videos:
              <input
                type="number"
                className="yt-num-input"
                min={1}
                max={100}
                value={maxVideos}
                onChange={(e) => setMaxVideos(Math.min(100, Math.max(1, parseInt(e.target.value) || 10)))}
                disabled={downloading}
              />
            </label>
            {downloading ? (
              <button className="yt-btn yt-btn-stop" onClick={handleStop}>
                Stop
              </button>
            ) : (
              <button
                className="yt-btn yt-btn-primary"
                onClick={handleDownload}
                disabled={!url.trim()}
              >
                Download Channel Data
              </button>
            )}
          </div>
        </div>

        {error && <div className="yt-error">{error}</div>}

        {(downloading || progress > 0) && (
          <div className="yt-progress-section">
            <div className="yt-progress-bar-bg">
              <div className="yt-progress-bar-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="yt-progress-text">
              {progress}% — {status}
            </div>
          </div>
        )}

        {videos && (
          <div className="yt-results">
            <div className="yt-results-header">
              <span className="yt-results-title">
                {videos.length} videos from <strong>{channelName}</strong>
              </span>
              <button className="yt-btn yt-btn-primary" onClick={handleSaveJson}>
                Download JSON
              </button>
            </div>
            <div className="yt-video-list">
              {videos.map((v, i) => (
                <div key={v.video_id} className="yt-video-item">
                  <span className="yt-video-index">{i + 1}</span>
                  {v.thumbnail && (
                    <img src={v.thumbnail} alt="" className="yt-video-thumb" />
                  )}
                  <div className="yt-video-info">
                    <a href={v.url} target="_blank" rel="noreferrer" className="yt-video-title">
                      {v.title}
                    </a>
                    <div className="yt-video-meta">
                      <span>👁 {v.view_count?.toLocaleString()}</span>
                      <span>👍 {v.like_count?.toLocaleString()}</span>
                      <span>💬 {v.comment_count?.toLocaleString()}</span>
                      <span>⏱ {v.duration}</span>
                      <span>{v.published_at?.slice(0, 10)}</span>
                      {v.transcript && <span className="yt-transcript-badge">📝 transcript</span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

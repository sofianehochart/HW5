export default function VideoCard({ title, thumbnail, url, view_count, like_count, duration, published_at }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      style={{
        display: 'flex',
        gap: '0.75rem',
        background: 'white',
        border: '1px solid #e5e7eb',
        borderRadius: '10px',
        padding: '0.75rem',
        marginTop: '0.5rem',
        textDecoration: 'none',
        color: 'inherit',
        cursor: 'pointer',
        transition: 'box-shadow 0.15s',
        maxWidth: '480px',
      }}
      onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.12)')}
      onMouseLeave={(e) => (e.currentTarget.style.boxShadow = 'none')}
    >
      {thumbnail && (
        <img
          src={thumbnail}
          alt={title}
          style={{ width: 140, height: 79, objectFit: 'cover', borderRadius: '6px', flexShrink: 0 }}
        />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: '0.88rem', color: '#00356b', marginBottom: '0.3rem', lineHeight: 1.3 }}>
          {title}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.75rem', color: '#666' }}>
          {view_count != null && <span>👁 {Number(view_count).toLocaleString()} views</span>}
          {like_count != null && <span>👍 {Number(like_count).toLocaleString()}</span>}
          {duration && <span>⏱ {duration}</span>}
          {published_at && <span>📅 {published_at}</span>}
        </div>
        <div style={{ fontSize: '0.75rem', color: '#999', marginTop: '0.4rem' }}>
          Click to open on YouTube ↗
        </div>
      </div>
    </a>
  );
}

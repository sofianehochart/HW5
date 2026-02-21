import { useRef, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';

const fmt = (n) => {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
};

function ChartContent({ data, metric, title }) {
  return (
    <div style={{ width: '100%' }}>
      <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.5rem', color: '#333' }}>
        {title}
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 40 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 10 }}
            angle={-35}
            textAnchor="end"
            interval="preserveStartEnd"
          />
          <YAxis tickFormatter={fmt} tick={{ fontSize: 10 }} width={50} />
          <Tooltip
            formatter={(value) => [value.toLocaleString(), metric]}
            labelFormatter={(label) => `Date: ${label}`}
            contentStyle={{ fontSize: '0.8rem' }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#00356b"
            strokeWidth={2}
            dot={{ r: 3 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function MetricChart({ data, metric, title }) {
  const [enlarged, setEnlarged] = useState(false);
  const chartRef = useRef(null);

  const handleDownload = () => {
    const svgEl = chartRef.current?.querySelector('svg');
    if (!svgEl) return;
    const svgData = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${metric}_chart.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div
        style={{
          background: 'white',
          border: '1px solid #e5e7eb',
          borderRadius: '10px',
          padding: '1rem',
          marginTop: '0.5rem',
          cursor: 'zoom-in',
        }}
        ref={chartRef}
        onClick={() => setEnlarged(true)}
        title="Click to enlarge"
      >
        <ChartContent data={data} metric={metric} title={title} />
        <div style={{ fontSize: '0.75rem', color: '#999', marginTop: '0.25rem' }}>
          Click to enlarge
        </div>
      </div>

      {enlarged && (
        <div
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => setEnlarged(false)}
        >
          <div
            style={{
              background: 'white', borderRadius: '12px', padding: '1.5rem',
              width: '90vw', maxWidth: '900px',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <span style={{ fontWeight: 600, fontSize: '1rem' }}>{title}</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  onClick={handleDownload}
                  style={{
                    background: '#00356b', color: 'white', border: 'none',
                    borderRadius: '6px', padding: '0.4rem 0.9rem', cursor: 'pointer', fontSize: '0.85rem',
                  }}
                >
                  Download SVG
                </button>
                <button
                  onClick={() => setEnlarged(false)}
                  style={{
                    background: '#eee', border: 'none', borderRadius: '6px',
                    padding: '0.4rem 0.9rem', cursor: 'pointer', fontSize: '0.85rem',
                  }}
                >
                  Close
                </button>
              </div>
            </div>
            <div ref={chartRef}>
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 50 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} angle={-35} textAnchor="end" interval="preserveStartEnd" />
                  <YAxis tickFormatter={fmt} tick={{ fontSize: 11 }} width={55} />
                  <Tooltip
                    formatter={(value, name, props) => [value.toLocaleString(), metric]}
                    labelFormatter={(label, payload) => {
                      const title = payload?.[0]?.payload?.title;
                      return title ? `${label} — ${title}` : label;
                    }}
                  />
                  <Line type="monotone" dataKey="value" stroke="#00356b" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

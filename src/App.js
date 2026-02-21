import { useState } from 'react';
import Auth from './components/Auth';
import Chat from './components/Chat';
import YouTubeDownload from './components/YouTubeDownload';
import './App.css';

// Parse stored user — supports old (plain string) and new (JSON object) formats
const loadUser = () => {
  const stored = localStorage.getItem('chatapp_user');
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored);
    if (typeof parsed === 'string') return { username: parsed, firstName: '', lastName: '' };
    return parsed;
  } catch {
    return { username: stored, firstName: '', lastName: '' };
  }
};

function App() {
  const [user, setUser] = useState(loadUser);
  const [activeTab, setActiveTab] = useState('chat');

  const handleLogin = (userObj) => {
    localStorage.setItem('chatapp_user', JSON.stringify(userObj));
    setUser(userObj);
  };

  const handleLogout = () => {
    localStorage.removeItem('chatapp_user');
    setUser(null);
    setActiveTab('chat');
  };

  if (!user) return <Auth onLogin={handleLogin} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <nav style={{
        display: 'flex', gap: '0', background: '#00356b', borderBottom: '1px solid #1a4a8a',
        flexShrink: 0,
      }}>
        {['chat', 'youtube'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              background: activeTab === tab ? '#1a4a8a' : 'transparent',
              color: 'white',
              border: 'none',
              padding: '0.6rem 1.4rem',
              cursor: 'pointer',
              fontWeight: activeTab === tab ? '600' : '400',
              fontSize: '0.85rem',
              borderBottom: activeTab === tab ? '2px solid #ffd700' : '2px solid transparent',
            }}
          >
            {tab === 'chat' ? 'Chat' : 'YouTube Channel Download'}
          </button>
        ))}
      </nav>
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {activeTab === 'chat' ? (
          <Chat
            username={user.username}
            firstName={user.firstName || ''}
            lastName={user.lastName || ''}
            onLogout={handleLogout}
          />
        ) : (
          <YouTubeDownload />
        )}
      </div>
    </div>
  );
}

export default App;

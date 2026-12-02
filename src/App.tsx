import { useCallback, useEffect, useRef, useState } from 'react';
import { GameScene, type PlayerInput, type PlayerStatus } from './GameScene';
import { getSavedLanguage, messages, saveLanguage, type Language } from './localization';

type Screen = 'menu' | 'playing' | 'paused' | 'settings';

const initialStatus: PlayerStatus = { stamina: 100, moving: false, running: false };

function App() {
  const [language, setLanguage] = useState<Language>(getSavedLanguage);
  const [screen, setScreen] = useState<Screen>('menu');
  const [settingsReturnTo, setSettingsReturnTo] = useState<'menu' | 'playing'>('menu');
  const [gameStarted, setGameStarted] = useState(false);
  const [status, setStatus] = useState<PlayerStatus>(initialStatus);
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GameScene | null>(null);
  const inputRef = useRef<PlayerInput>({ x: 0, z: 0, running: false, jump: false });
  const joystickRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const [joystickPosition, setJoystickPosition] = useState({ x: 0, y: 0 });
  const t = messages[language];
  const isPlaying = screen === 'playing';

  useEffect(() => {
    if (!gameStarted || !hostRef.current || gameRef.current) return;
    try {
      gameRef.current = new GameScene(hostRef.current, inputRef.current, setStatus);
    } catch (error) {
      console.error('Unable to start the LIFEVERSE 3D scene:', error);
    }
    return () => {
      gameRef.current?.dispose();
      gameRef.current = null;
    };
  }, [gameStarted]);

  useEffect(() => {
    gameRef.current?.setPaused(!isPlaying);
  }, [isPlaying]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && screen === 'playing') {
        setScreen('paused');
        inputRef.current.x = 0;
        inputRef.current.z = 0;
        inputRef.current.running = false;
      } else if (event.code === 'Escape' && (screen === 'paused' || screen === 'settings')) {
        setScreen(screen === 'settings' ? settingsReturnTo : 'playing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, settingsReturnTo]);

  const changeLanguage = useCallback((next: Language) => {
    setLanguage(next);
    saveLanguage(next);
  }, []);

  const startGame = () => {
    setStatus(initialStatus);
    setGameStarted(true);
    setScreen('playing');
  };

  const closeSettings = () => setScreen(settingsReturnTo);

  const setJoystick = (event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left - bounds.width / 2) / (bounds.width / 2);
    const y = (event.clientY - bounds.top - bounds.height / 2) / (bounds.height / 2);
    const length = Math.hypot(x, y);
    const scale = length > 1 ? 1 / length : 1;
    joystickRef.current = { pointerId: event.pointerId, x: x * scale, y: y * scale };
    setJoystickPosition({ x: x * scale, y: y * scale });
    inputRef.current.x = x * scale;
    inputRef.current.z = y * scale;
  };

  const clearJoystick = (event: React.PointerEvent<HTMLDivElement>) => {
    if (joystickRef.current?.pointerId !== event.pointerId) return;
    joystickRef.current = null;
    setJoystickPosition({ x: 0, y: 0 });
    inputRef.current.x = 0;
    inputRef.current.z = 0;
  };

  const statusValue = (kind: 'health' | 'stamina' | 'hunger' | 'thirst') =>
    kind === 'stamina' ? status.stamina : kind === 'health' ? 100 : kind === 'hunger' ? 82 : 76;

  return (
    <main className="game-shell">
      <div className={`scene-host ${gameStarted ? 'scene-host--active' : ''}`} ref={hostRef} />
      {isPlaying && (
        <>
          <div className="world-wash" aria-hidden="true" />
          <header className="top-bar">
            <div className="brand-mark"><span className="brand-symbol">L</span><span>LIFEVERSE</span></div>
            <div className="location"><span className="location-dot" /><span>{t.district}</span><span className="location-divider">/</span><span>{t.city}</span></div>
            <button className="icon-button pause-button" onClick={() => setScreen('paused')} aria-label={t.pause} title={t.pause}>
              <span className="pause-glyph"><i /><i /></span>
            </button>
          </header>

          <section className="hud" aria-label="Player status">
            <div className="player-card">
              <div className="avatar-badge">A</div>
              <div className="player-details"><strong>Aruna Putri</strong><span><i className="online-dot" /> {t.status}</span></div>
            </div>
            <div className="status-list">
              {(['health', 'stamina', 'hunger', 'thirst'] as const).map((kind) => (
                <div className={`status-item status-${kind}`} key={kind}>
                  <span className="status-icon">{kind === 'health' ? '♥' : kind === 'stamina' ? 'ϟ' : kind === 'hunger' ? '◇' : '◉'}</span>
                  <div className="status-content"><span>{t[kind]}</span><div className="meter"><i style={{ width: `${statusValue(kind)}%` }} /></div></div>
                </div>
              ))}
            </div>
          </section>

          <div className="minimap-card">
            <div className="map-label">{t.minimap}<span>{t.north} ↑</span></div>
            <div className="mini-map">
              <span className="map-road map-road--vertical" /><span className="map-road map-road--horizontal" />
              <span className="map-block map-block--one" /><span className="map-block map-block--two" />
              <span className="map-block map-block--three" /><span className="map-block map-block--four" />
              <span className="map-player"><i /></span>
              <span className="map-map-label">{t.district}</span>
            </div>
          </div>

          <div className="objective-card">
            <span className="objective-kicker">{t.explore}</span>
            <span className="objective-copy">{t.exploreHint}</span>
          </div>

          <div className="control-hint">{t.controls}</div>

          <div className="mobile-controls" aria-label={t.mobileControls}>
            <div
              className="joystick"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setJoystick(event);
              }}
              onPointerMove={(event) => {
                if (joystickRef.current?.pointerId === event.pointerId) setJoystick(event);
              }}
              onPointerUp={clearJoystick}
              onPointerCancel={clearJoystick}
              role="application"
              aria-label={t.mobileControls}
            >
              <span className="joystick-knob" style={{ transform: `translate(${joystickPosition.x * 24}px, ${joystickPosition.y * 24}px)` }} />
            </div>
            <div className="touch-actions">
              <button
                className={`touch-button touch-run ${inputRef.current.running ? 'is-active' : ''}`}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); inputRef.current.running = true; }}
                onPointerUp={() => { inputRef.current.running = false; }}
                onPointerCancel={() => { inputRef.current.running = false; }}
              >{t.run}</button>
              <button className="touch-button touch-jump" onPointerDown={() => { inputRef.current.jump = true; }}>{t.jump}</button>
            </div>
          </div>
        </>
      )}

      {screen === 'menu' && (
        <section className="menu-screen">
          <div className="menu-backdrop" />
          <header className="menu-top"><div className="brand-mark"><span className="brand-symbol">L</span><span>LIFEVERSE</span></div><span className="edition">CITY STORIES <i>01</i></span></header>
          <div className="menu-content">
            <div className="menu-copy">
              <div className="eyebrow"><span />{t.eyebrow}</div>
              <h1>{t.title}</h1>
              <p>{t.subtitle}</p>
              <div className="menu-actions">
                <button className="primary-button" onClick={startGame}><span>{t.play}</span><b>↗</b></button>
                <button className="secondary-button" onClick={() => { setSettingsReturnTo('menu'); setScreen('settings'); }}><span className="settings-glyph">⚙</span>{t.settings}</button>
              </div>
              <div className="language-shortcut">
                <span>{t.language}</span>
                <button className={language === 'id' ? 'language-active' : ''} onClick={() => changeLanguage('id')}>ID</button>
                <span className="language-slash">/</span>
                <button className={language === 'en' ? 'language-active' : ''} onClick={() => changeLanguage('en')}>EN</button>
              </div>
            </div>
            <div className="city-caption"><span className="caption-line" /><div><strong>{t.city}</strong><span>6°12' S &nbsp; 106°49' E</span></div></div>
          </div>
          <footer className="menu-footer"><span>AN ORIGINAL CITY ROLEPLAY EXPERIENCE</span><span>WALK YOUR OWN WAY <i>✳</i></span></footer>
        </section>
      )}

      {(screen === 'paused' || screen === 'settings') && (
        <section className="overlay-screen">
          <div className="overlay-backdrop" />
          <div className="overlay-panel">
            <div className="overlay-brand"><span className="brand-symbol">L</span><span>LIFEVERSE</span></div>
            {screen === 'paused' ? (
              <>
                <div className="eyebrow"><span />{t.city}</div>
                <h2>{t.pauseTitle}</h2><p>{t.pauseHint}</p>
                <button className="primary-button overlay-primary" onClick={() => setScreen('playing')}><span>{t.resume}</span><b>↗</b></button>
                <button className="secondary-button overlay-secondary" onClick={() => { setSettingsReturnTo('playing'); setScreen('settings'); }}><span className="settings-glyph">⚙</span>{t.settings}</button>
              </>
            ) : (
              <>
                <div className="eyebrow"><span />{t.settingsTitle}</div>
                <h2>{t.settingsTitle}</h2>
                <div className="setting-row"><div><strong>{t.language}</strong><span>{t.languageSaved}</span></div>
                  <div className="language-switch" role="group" aria-label={t.language}>
                    <button className={language === 'id' ? 'selected' : ''} onClick={() => changeLanguage('id')}>{t.languageId}</button>
                    <button className={language === 'en' ? 'selected' : ''} onClick={() => changeLanguage('en')}>{t.languageEn}</button>
                  </div>
                </div>
                <button className="primary-button overlay-primary" onClick={closeSettings}><span>{settingsReturnTo === 'menu' ? t.backToMenu : t.back}</span><b>↗</b></button>
              </>
            )}
          </div>
          <button className="overlay-close" onClick={closeSettings} aria-label={t.closeSettings}>×</button>
        </section>
      )}
    </main>
  );
}

export default App;

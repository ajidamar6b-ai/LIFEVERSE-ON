import { useCallback, useEffect, useRef, useState } from 'react';
import { GameScene, type PlayerInput, type PlayerStatus } from './GameScene';
import { getSavedLanguage, messages, saveLanguage, type Language } from './localization';

type Screen = 'menu' | 'playing' | 'paused' | 'settings';

const initialStatus: PlayerStatus = {
  stamina: 100,
  moving: false,
  running: false,
  inVehicle: false,
  speed: 0,
  position: { x: 0, z: 8 },
  prompt: null,
  promptName: null,
  dialogueRole: null,
  dialogueName: null,
  buildingName: null,
  assetError: null,
  assetLoading: true,
};

function App() {
  const [language, setLanguage] = useState<Language>(getSavedLanguage);
  const [screen, setScreen] = useState<Screen>('menu');
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneTab, setPhoneTab] = useState<'home' | 'map' | 'camera' | 'messages' | 'bank' | 'jobs'>('home');
  const [money, setMoney] = useState(() => Number(localStorage.getItem('lifeverse-money') ?? '125000'));
  const [sms, setSms] = useState('Selamat datang di LIFEVERSE. Ambil pekerjaan di aplikasi Kerja.');
  const [transferAmount, setTransferAmount] = useState('25000');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [mapTarget, setMapTarget] = useState({ x: 50, y: 50 });
  const videoRef = useRef<HTMLVideoElement>(null);
  const [settingsReturnTo, setSettingsReturnTo] = useState<'menu' | 'playing'>('menu');
  const [gameStarted, setGameStarted] = useState(false);
  const [status, setStatus] = useState<PlayerStatus>(initialStatus);
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GameScene | null>(null);
  const inputRef = useRef<PlayerInput>({
    x: 0,
    z: 0,
    running: false,
    jump: false,
    brake: false,
    interact: false,
  });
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
      setStatus({
        ...initialStatus,
        assetLoading: false,
        assetError: error instanceof Error ? error.message : String(error),
      });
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
        inputRef.current.brake = false;
        inputRef.current.jump = false;
        inputRef.current.interact = false;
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

  const updateMoney = (amount: number) => {
    setMoney((current) => {
      const next = Math.max(0, current + amount);
      localStorage.setItem('lifeverse-money', String(next));
      return next;
    });
  };

  const openPhoneTab = (tab: typeof phoneTab) => {
    setPhoneOpen(true);
    setPhoneTab(tab);
  };

  const closePhone = () => {
    setPhoneOpen(false);
    const stream = videoRef.current?.srcObject;
    if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);
    } catch (error) {
      setCameraReady(false);
      setCameraError(error instanceof Error ? error.message : String(error));
    }
  };

  const startGame = () => {
    setStatus(initialStatus);
    inputRef.current.x = 0;
    inputRef.current.z = 0;
    inputRef.current.running = false;
    inputRef.current.jump = false;
    inputRef.current.brake = false;
    inputRef.current.interact = false;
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
  const promptText = status.prompt ? ({
    npc: t.promptNpc,
    vehicle: t.promptVehicle,
    building: t.promptBuilding,
    exitVehicle: t.promptExitVehicle,
    exitBuilding: t.promptExitBuilding,
  })[status.prompt] : null;
  const dialogueText = status.dialogueRole ? ({
    vendor: t.npcDialogueVendor,
    courier: t.npcDialogueCourier,
    mechanic: t.npcDialogueMechanic,
    student: t.npcDialogueStudent,
    guard: t.npcDialogueGuard,
    worker: t.npcDialogueWorker,
  })[status.dialogueRole] : null;
  const interact = () => { inputRef.current.interact = true; };

  return (
    <main className="game-shell">
      <div className={`scene-host ${gameStarted ? 'scene-host--active' : ''}`} ref={hostRef} />
      {isPlaying && (
        <>
          <div className="world-wash" aria-hidden="true" />
          <header className="top-bar">
            <div className="location"><span className="location-dot" /><span>{status.buildingName ? `${t.inside}: ${status.buildingName}` : t.district}</span><span className="location-divider">/</span><span>{t.city}</span></div>
            <div className="top-actions">
              <button className="money-chip" onClick={() => openPhoneTab('bank')}><span>RP</span><strong>{money.toLocaleString('id-ID')}</strong></button>
              <button className="phone-button" onClick={() => openPhoneTab('home')} aria-label="Buka HP" title="HP">▰</button>
              <button className="icon-button pause-button" onClick={() => setScreen('paused')} aria-label={t.pause} title={t.pause}>
                <span className="pause-glyph"><i /><i /></span>
              </button>
            </div>
          </header>

          <section className="hud" aria-label="Player status">
            <div className="player-card">
              <div className="avatar-badge">A</div>
              <div className="player-details"><strong>Aruna Putri</strong><span><i className="online-dot" /> {t.status}</span></div>
            </div>
            <div className="status-list">
              {(['health'] as const).map((kind) => (
                <div className={`status-item status-${kind}`} key={kind}>
                  <span className="status-icon">{kind === 'health' ? '♥' : kind === 'stamina' ? 'ϟ' : kind === 'hunger' ? '◇' : '◉'}</span>
                  <div className="status-content"><span>{t[kind]}</span><div className="meter"><i style={{ width: `${statusValue(kind)}%` }} /></div></div>
                </div>
              ))}
            </div>
          </section>

          {status.inVehicle && (
            <div className="vehicle-speedometer" aria-label="Kecepatan kendaraan">
              <div className="speedometer-dial">
                <span className="speedometer-ticks" aria-hidden="true" />
                <strong>{Math.round(Math.abs(status.speed) * 7.2)}</strong>
                <small>KM/H</small>
              </div>
              <div className="speedometer-meta">
                <span>{status.speed < -0.2 ? 'R' : status.speed > 0.2 ? 'D' : 'N'}</span>
                <div><i className={status.moving ? 'is-moving' : ''} /> <small>{status.moving ? 'DRIVE' : 'IDLE'}</small></div>
              </div>
            </div>
          )}

          <div className="minimap-card">
            <div className="map-label">{t.minimap}<span>{t.north} ↑</span></div>
            <button
              className="mini-map"
              onClick={() => openPhoneTab('map')}
              aria-label="Buka peta"
            >
              <span className="map-road map-road--vertical" /><span className="map-road map-road--horizontal" />
              <span className="map-block map-block--one" /><span className="map-block map-block--two" />
              <span className="map-block map-block--three" /><span className="map-block map-block--four" />
              <span
                className="map-player"
                style={{
                  left: `${50 + Math.max(-44, Math.min(44, status.position.x / 540 * 44))}%`,
                  top: `${50 + Math.max(-44, Math.min(44, status.position.z / 540 * 44))}%`,
                }}
              ><i /></span>
              <span className="map-map-label">{t.district}</span>
            </button>
          </div>

          <div className="objective-card">
            <span className="objective-kicker">{t.explore}</span>
            <span className="objective-copy">{t.exploreHint}</span>
          </div>

          <div className="control-hint">{t.controls}</div>

          {status.assetLoading && <div className="asset-notice">{t.loadingAssets}</div>}
          {status.assetError && <div className="asset-notice asset-notice--error"><strong>{t.assetErrorTitle}</strong><span>{status.assetError}</span></div>}
          {promptText && (
            <div className="interaction-prompt">
              <span className="interaction-key">E</span>
              <span><strong>{promptText}</strong>{status.promptName && <small>{status.promptName}</small>}</span>
              <button onClick={interact}>{t.interact}</button>
            </div>
          )}
          {dialogueText && (
            <div className="dialogue-card">
              <strong>{status.dialogueName}</strong>
              <span>{dialogueText}</span>
            </div>
          )}

          {phoneOpen && (
            <div className="phone-overlay" role="dialog" aria-label="Ponsel LIFEVERSE">
              <div className="phone-shell">
                <div className="phone-side phone-side--left" /><div className="phone-side phone-side--right" />
                <div className="phone-screen">
                  <div className="phone-status"><span>21:42</span><span>5G&nbsp; ▰▰▰</span></div>
                  {phoneTab === 'home' && (
                    <div className="phone-home">
                      <div className="phone-weather"><span>Senja District</span><strong>28°</strong><small>Berawan</small></div>
                      <div className="phone-app-grid">
                        <button onClick={() => setPhoneTab('map')}><i className="app-icon app-map">⌖</i><span>Peta</span></button>
                        <button onClick={() => setPhoneTab('camera')}><i className="app-icon app-camera">●</i><span>Kamera</span></button>
                        <button onClick={() => setPhoneTab('messages')}><i className="app-icon app-message">•••</i><span>Pesan</span></button>
                        <button onClick={() => setPhoneTab('bank')}><i className="app-icon app-bank">RP</i><span>Dompet</span></button>
                        <button onClick={() => setPhoneTab('jobs')}><i className="app-icon app-job">BR</i><span>Kerja</span></button>
                      </div>
                    </div>
                  )}
                  {phoneTab === 'map' && (
                    <div className="phone-app-page">
                      <div className="phone-app-title"><button onClick={() => setPhoneTab('home')}>‹</button><strong>Peta Kota</strong></div>
                      <button
                        className="full-map"
                        onClick={(event) => {
                          const bounds = event.currentTarget.getBoundingClientRect();
                          setMapTarget({
                            x: ((event.clientX - bounds.left) / bounds.width) * 100,
                            y: ((event.clientY - bounds.top) / bounds.height) * 100,
                          });
                        }}
                        aria-label="Pilih tujuan di peta"
                      >
                        <span className="map-grid" />
                        <i className="map-target" style={{ left: `${mapTarget.x}%`, top: `${mapTarget.y}%` }} />
                        <span className="map-you" />
                      </button>
                      <div className="map-route"><span>Tujuan dipilih</span><strong>{Math.round(mapTarget.x)}° {Math.round(mapTarget.y)}°</strong></div>
                    </div>
                  )}
                  {phoneTab === 'camera' && (
                    <div className="phone-app-page camera-page">
                      <div className="phone-app-title"><button onClick={() => setPhoneTab('home')}>‹</button><strong>Kamera</strong></div>
                      {cameraReady ? <video ref={videoRef} playsInline muted /> : (
                        <div className="camera-preview"><button onClick={startCamera}>Aktifkan kamera</button>{cameraError && <small>{cameraError}</small>}</div>
                      )}
                    </div>
                  )}
                  {phoneTab === 'messages' && (
                    <div className="phone-app-page">
                      <div className="phone-app-title"><button onClick={() => setPhoneTab('home')}>‹</button><strong>Pesan</strong></div>
                      <div className="message-thread">
                        <strong>Bima Kurir</strong>
                        <span>{sms}</span>
                        <div className="message-input"><input aria-label="Pesan" defaultValue="" /><button onClick={() => setSms('Pesan terkirim: salam dari Aruna.')}>Kirim</button></div>
                      </div>
                    </div>
                  )}
                  {phoneTab === 'bank' && (
                    <div className="phone-app-page">
                      <div className="phone-app-title"><button onClick={() => setPhoneTab('home')}>‹</button><strong>Dompet</strong></div>
                      <div className="bank-card"><span>Saldo tersedia</span><strong>Rp {money.toLocaleString('id-ID')}</strong></div>
                      <div className="transfer-form">
                        <input aria-label="Nominal transfer" type="number" value={transferAmount} onChange={(event) => setTransferAmount(event.target.value)} />
                        <button onClick={() => updateMoney(-Math.min(money, Math.max(0, Number(transferAmount) || 0)))}>Transfer</button>
                      </div>
                    </div>
                  )}
                  {phoneTab === 'jobs' && (
                    <div className="phone-app-page">
                      <div className="phone-app-title"><button onClick={() => setPhoneTab('home')}>‹</button><strong>Lowongan Kerja</strong></div>
                      <div className="job-list">
                        <button onClick={() => updateMoney(85000)}><span><strong>Kurir Kota</strong><small>Paket · 15 menit</small></span><b>Rp85.000</b></button>
                        <button onClick={() => updateMoney(65000)}><span><strong>Pramusaji</strong><small>Warung Senja · 12 menit</small></span><b>Rp65.000</b></button>
                        <button onClick={() => updateMoney(120000)}><span><strong>Teknisi Bengkel</strong><small>Bengkel Jaya · 20 menit</small></span><b>Rp120.000</b></button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <button className="phone-close" onClick={closePhone}>×</button>
            </div>
          )}

          <div className="mobile-controls" aria-label={t.mobileControls}>
            {!status.inVehicle && (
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
            )}
            <div className="touch-actions">
              {status.inVehicle && (
                <div className="vehicle-steering">
                  <button
                    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); inputRef.current.x = 1; }}
                    onPointerUp={() => { inputRef.current.x = 0; }}
                    onPointerCancel={() => { inputRef.current.x = 0; }}
                    aria-label="Belok kiri"
                  >‹</button>
                  <button
                    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); inputRef.current.x = -1; }}
                    onPointerUp={() => { inputRef.current.x = 0; }}
                    onPointerCancel={() => { inputRef.current.x = 0; }}
                    aria-label="Belok kanan"
                  >›</button>
                </div>
              )}
              {status.inVehicle && (
                <button
                  className="touch-button touch-horn"
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' }));
                  }}
                >Klason</button>
              )}
              <button
                className={`touch-button touch-run ${status.running ? 'is-active' : ''}`}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); inputRef.current.running = true; }}
                onPointerUp={() => { inputRef.current.running = false; }}
                onPointerCancel={() => { inputRef.current.running = false; }}
                onLostPointerCapture={() => { inputRef.current.running = false; }}
              >{status.inVehicle ? t.gas : t.run}</button>
              <button
                className="touch-button touch-jump"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  if (status.inVehicle) inputRef.current.brake = true;
                  else inputRef.current.jump = true;
                }}
                onPointerUp={() => { inputRef.current.brake = false; inputRef.current.jump = false; }}
                onPointerCancel={() => { inputRef.current.brake = false; inputRef.current.jump = false; }}
                onLostPointerCapture={() => { inputRef.current.brake = false; inputRef.current.jump = false; }}
              >{status.inVehicle ? t.brake : t.jump}</button>
              {status.prompt && (
                <button className="touch-button touch-interact" onClick={interact}>{t.interact}</button>
              )}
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

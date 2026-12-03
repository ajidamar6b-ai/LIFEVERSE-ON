export type Language = 'id' | 'en';

export const messages = {
  id: {
    eyebrow: 'KISAH KOTA DIMULAI DI SINI',
    title: 'Hidupkan ceritamu.',
    subtitle: 'Jelajahi kota, temukan ritmemu, dan buat cerita versimu sendiri.',
    city: 'KOTA NUSANTARA',
    district: 'Distrik Senja',
    play: 'Mulai bermain',
    gamePreparing: 'Menyiapkan kota…',
    settings: 'Pengaturan',
    settingsTitle: 'Pengaturan',
    language: 'Bahasa',
    languageId: 'Bahasa Indonesia',
    languageEn: 'English',
    back: 'Kembali ke permainan',
    backToMenu: 'Kembali ke menu',
    resume: 'Lanjutkan',
    pauseTitle: 'Jeda sejenak',
    pauseHint: 'Kota menunggumu.',
    health: 'Kesehatan',
    stamina: 'Stamina',
    hunger: 'Lapar',
    thirst: 'Haus',
    explore: 'Jelajahi Kota Nusantara',
    exploreHint: 'Berjalan santai, atau berlari untuk menjelajah lebih cepat.',
    controls: 'WASD bergerak · Shift lari · Spasi lompat · E interaksi · G buka/tutup pintu · H klakson · R hujan · Esc jeda',
    mobileControls: 'Joystick bergerak; seret layar untuk melihat; gunakan tombol aksi untuk berlari, melompat, berinteraksi, dan berkendara',
    jump: 'Lompat',
    run: 'Lari',
    gas: 'Gas',
    brake: 'Rem',
    interact: 'Interaksi',
    promptNpc: 'Bicara dengan',
    promptVehicle: 'Masuk ke kendaraan',
    vehicleDoor: 'Pintu',
    promptBuilding: 'Masuk ke',
    promptExitVehicle: 'Keluar dari kendaraan',
    promptExitBuilding: 'Keluar dari bangunan',
    npcDialogueVendor: 'Sedang melayani warga. Ada yang bisa dibantu?',
    npcDialogueCourier: 'Saya sedang mengantar pesanan ke seluruh kota.',
    npcDialogueMechanic: 'Bengkel sedang buka. Kendaraanmu butuh diperiksa?',
    npcDialogueStudent: 'Saya sedang dalam perjalanan ke kampus.',
    npcDialogueGuard: 'Lingkungan sedang aman. Hati-hati di jalan!',
    npcDialogueWorker: 'Hari yang sibuk di distrik ini!',
    inside: 'Di dalam',
    loadingAssets: 'Menyiapkan karakter, tekstur, dan seluruh kota 3D…',
    assetErrorTitle: 'Aset 3D gagal dimuat',
    pause: 'Jeda',
    resumeAria: 'Lanjutkan permainan',
    openSettings: 'Buka pengaturan',
    closeSettings: 'Tutup pengaturan',
    languageSaved: 'Pilihan bahasa tersimpan di perangkat ini.',
    minimap: 'PETA',
    north: 'UTARA',
    status: 'KOTA AMAN',
  },
  en: {
    eyebrow: 'YOUR CITY STORY STARTS HERE',
    title: 'Make life your story.',
    subtitle: 'Explore the city, find your rhythm, and make the story your own.',
    city: 'NUSANTARA CITY',
    district: 'Senja District',
    play: 'Start playing',
    gamePreparing: 'Preparing city…',
    settings: 'Settings',
    settingsTitle: 'Settings',
    language: 'Language',
    languageId: 'Bahasa Indonesia',
    languageEn: 'English',
    back: 'Back to game',
    backToMenu: 'Back to menu',
    resume: 'Resume',
    pauseTitle: 'Take a breather',
    pauseHint: 'The city will be right here.',
    health: 'Health',
    stamina: 'Stamina',
    hunger: 'Hunger',
    thirst: 'Thirst',
    explore: 'Explore Nusantara City',
    exploreHint: 'Take a walk, or run to explore a little faster.',
    controls: 'WASD move · Shift run · Space jump · E interact · G open/close door · H horn · R rain · Esc pause',
    mobileControls: 'Move with the joystick; drag the screen to look; use action buttons to run, jump, interact, and drive',
    jump: 'Jump',
    run: 'Run',
    gas: 'Gas',
    brake: 'Brake',
    interact: 'Interact',
    promptNpc: 'Talk to',
    promptVehicle: 'Enter vehicle',
    vehicleDoor: 'Door',
    promptBuilding: 'Enter',
    promptExitVehicle: 'Exit vehicle',
    promptExitBuilding: 'Leave building',
    npcDialogueVendor: 'Serving the neighborhood. What can I get for you?',
    npcDialogueCourier: 'I am delivering orders all around the city.',
    npcDialogueMechanic: 'The workshop is open. Does your vehicle need a check?',
    npcDialogueStudent: 'I am on my way to campus.',
    npcDialogueGuard: 'The neighborhood is safe. Watch your step!',
    npcDialogueWorker: 'It is a busy day in the district!',
    inside: 'Inside',
    loadingAssets: 'Preparing characters, textures, and the full 3D city…',
    assetErrorTitle: '3D assets could not be loaded',
    pause: 'Pause',
    resumeAria: 'Resume game',
    openSettings: 'Open settings',
    closeSettings: 'Close settings',
    languageSaved: 'Your language choice is saved on this device.',
    minimap: 'MAP',
    north: 'NORTH',
    status: 'CITY SAFE',
  },
} satisfies Record<Language, Record<string, string>>;

export type MessageKey = keyof typeof messages.en;

export function getSavedLanguage(): Language {
  try {
    const saved = window.localStorage.getItem('lifeverse-language');
    return saved === 'id' || saved === 'en' ? saved : 'id';
  } catch (error) {
    console.warn('Could not read the saved language preference:', error);
    return 'id';
  }
}

export function saveLanguage(language: Language): void {
  try {
    window.localStorage.setItem('lifeverse-language', language);
  } catch (error) {
    console.warn('Could not save the language preference:', error);
  }
}

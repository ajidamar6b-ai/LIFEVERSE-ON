export type Language = 'id' | 'en';

export const messages = {
  id: {
    eyebrow: 'KISAH KOTA DIMULAI DI SINI',
    title: 'Hidupkan ceritamu.',
    subtitle: 'Jelajahi kota, temukan ritmemu, dan buat cerita versimu sendiri.',
    city: 'KOTA NUSANTARA',
    district: 'Distrik Senja',
    play: 'Mulai bermain',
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
    controls: 'WASD bergerak  ·  Shift berlari  ·  Spasi melompat  ·  Seret mouse untuk melihat  ·  Esc jeda',
    mobileControls: 'Gunakan joystick untuk bergerak',
    jump: 'Lompat',
    run: 'Lari',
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
    controls: 'WASD move  ·  Shift run  ·  Space jump  ·  Drag mouse to look  ·  Esc pause',
    mobileControls: 'Use the joystick to move',
    jump: 'Jump',
    run: 'Run',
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

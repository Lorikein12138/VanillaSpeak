import type { SiteLanguage } from '../../../src/site-copy.js';
export const instanceAuthorizationCopy = {
  en: {
    controls: 'Apps will ask separately before they can control your microphone or sound, or send messages on your behalf.',
    controlPrompt: 'Allow this app to perform the following actions until you close it?',
    audio: 'Mute or unmute your microphone and sound, and open audio settings',
    chat: 'Send messages to the current channel in your name',
  },
  zh: {
    controls: '插件如需控制麦克风、声音或以你的身份发消息，打开时会单独请求授权。',
    controlPrompt: '允许此应用在本次打开期间执行以下操作吗？',
    audio: '开启或关闭你的麦克风和声音，打开音频设置',
    chat: '以你的身份向当前频道发送消息',
  },
  de: {
    controls: 'Für die Steuerung von Mikrofon und Ton oder das Senden von Nachrichten in deinem Namen fragen Apps beim Öffnen gesondert nach.',
    controlPrompt: 'Darf diese App bis zum Schließen folgende Aktionen ausführen?',
    audio: 'Mikrofon und Ton ein- oder ausschalten und Audioeinstellungen öffnen',
    chat: 'Nachrichten in deinem Namen an den aktuellen Kanal senden',
  },
  ru: {
    controls: 'Приложения отдельно запросят разрешение на управление микрофоном и звуком или отправку сообщений от вашего имени.',
    controlPrompt: 'Разрешить приложению следующие действия до его закрытия?',
    audio: 'Включать и отключать микрофон и звук, открывать настройки аудио',
    chat: 'Отправлять сообщения в текущий канал от вашего имени',
  },
  ja: {
    controls: 'マイクや音声の操作、あなたの名前でのメッセージ送信には、アプリを開くときに別途許可を求めます。',
    controlPrompt: 'このアプリを閉じるまで、次の操作を許可しますか？',
    audio: 'マイクと音声のオン・オフを切り替え、音声設定を開く',
    chat: 'あなたの名前で現在のチャンネルにメッセージを送信する',
  },
} satisfies Record<SiteLanguage, { controls: string; controlPrompt: string; audio: string; chat: string }>;

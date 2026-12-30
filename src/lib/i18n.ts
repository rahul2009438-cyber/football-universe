import type { GlobalRegion, SupportedLanguage } from '@/types/football';

export const SUPPORTED_LANGUAGES: {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  locale: string;
}[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', locale: 'en-US' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', locale: 'bn-IN' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', locale: 'hi-IN' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', locale: 'es-ES' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', locale: 'fr-FR' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', locale: 'pt-BR' },
];

export const GLOBAL_REGIONS: GlobalRegion[] = [
  'Global',
  'Europe',
  'South America',
  'Asia',
  'North America',
  'Africa',
  'Oceania',
];

export const COUNTRY_COMMUNITIES: {
  country: string;
  region: GlobalRegion;
  code: string;
  leagues: string[];
  language: SupportedLanguage;
}[] = [
  { country: 'England', region: 'Europe', code: 'GB', leagues: ['Premier League'], language: 'en' },
  { country: 'Spain', region: 'Europe', code: 'ES', leagues: ['La Liga'], language: 'es' },
  { country: 'Germany', region: 'Europe', code: 'DE', leagues: ['Bundesliga'], language: 'en' },
  { country: 'Italy', region: 'Europe', code: 'IT', leagues: ['Serie A'], language: 'en' },
  { country: 'France', region: 'Europe', code: 'FR', leagues: ['Ligue 1'], language: 'fr' },
  { country: 'Portugal', region: 'Europe', code: 'PT', leagues: ['Primeira Liga'], language: 'pt' },
  { country: 'Brazil', region: 'South America', code: 'BR', leagues: ['Brasileirão'], language: 'pt' },
  { country: 'Argentina', region: 'South America', code: 'AR', leagues: ['Liga Profesional'], language: 'es' },
  { country: 'India', region: 'Asia', code: 'IN', leagues: ['Indian Super League'], language: 'bn' },
  { country: 'Japan', region: 'Asia', code: 'JP', leagues: ['J1 League'], language: 'en' },
  { country: 'USA', region: 'North America', code: 'US', leagues: ['MLS'], language: 'en' },
  { country: 'Egypt', region: 'Africa', code: 'EG', leagues: ['Egyptian Premier League'], language: 'en' },
];

const DICTIONARY: Record<SupportedLanguage, Record<string, string>> = {
  en: {
    'nav.home': 'Home',
    'nav.network': 'Network',
    'nav.discover': 'Discover',
    'nav.players': 'Players',
    'nav.clubs': 'World Clubs',
    'nav.auction': 'Live Auction',
    'nav.vault': 'Club Vault',
    'nav.squad': 'Squad Builder',
    'nav.club': 'Club Studio',
    'nav.ai': 'AI Scout',
    'nav.community': 'Community',
    'nav.profile': 'Profile',
    'nav.settings': 'Settings',
    'hero.badge': 'Football Universe 5.0 · Global Ecosystem',
    'hero.title': 'Global Live Football Auctions, Scouting & Club Command',
    'hero.cta_auction': 'Enter Live Auction',
    'hero.cta_network': 'Global Network',
    'hero.cta_scout': 'Ask AI Scout',
    'network.title': 'Global Football Network',
    'network.subtitle': 'Discover worldwide auction rooms, themed events, country communities, public managers, and Zero-OVR leaderboards.',
    'settings.language': 'Platform Language',
    'settings.timezone': 'Local Time Zone',
    'settings.region': 'Preferred Region',
  },
  bn: {
    'nav.home': 'হোম',
    'nav.network': 'গ্লোবাল নেটওয়ার্ক',
    'nav.discover': 'খেলোয়াড় খুঁজুন',
    'nav.players': 'খেলোয়াড় তালিকা',
    'nav.clubs': 'বিশ্ব ক্লাব',
    'nav.auction': 'লাইভ নিলাম',
    'nav.vault': 'ক্লাব ভল্ট',
    'nav.squad': 'স্কোয়াড বিল্ডার',
    'nav.club': 'ক্লাব স্টুডিও',
    'nav.ai': 'এআই স্কাউট',
    'nav.community': 'কমিউনিটি',
    'nav.profile': 'প্রোফাইল',
    'nav.settings': 'সেটিংস',
    'hero.badge': 'ফুটবল ইউনিভার্স ৫.০ · গ্লোবাল ইকোসিস্টেম',
    'hero.title': 'গ্লোবাল লাইভ ফুটবল নিলাম, স্কাউটিং ও ক্লাব ম্যানেজমেন্ট',
    'hero.cta_auction': 'লাইভ নিলামে প্রবেশ করুন',
    'hero.cta_network': 'গ্লোবাল নেটওয়ার্ক',
    'hero.cta_scout': 'এআই স্কাউটকে জিজ্ঞাসা করুন',
    'network.title': 'গ্লোবাল ফুটবল নেটওয়ার্ক',
    'network.subtitle': 'বিশ্বব্যাপী নিলাম রুম, ইভেন্ট ক্যালেন্ডার, দেশের কমিউনিটি এবং জিরো-ওভিআর লিডারবোর্ড দেখুন।',
    'settings.language': 'প্ল্যাটফর্মের ভাষা',
    'settings.timezone': 'লোকাল টাইম জোন',
    'settings.region': 'পছন্দের অঞ্চল',
  },
  hi: {
    'nav.home': 'होम',
    'nav.network': 'ग्लोबल नेटवर्क',
    'nav.discover': 'डिस्कवर',
    'nav.players': 'खिलाड़ी',
    'nav.clubs': 'वर्ल्ड क्लब',
    'nav.auction': 'लाइव नीलामी',
    'nav.vault': 'क्लब वॉल्ट',
    'nav.squad': 'स्क्वाड बिल्डर',
    'nav.club': 'क्लब स्टूडियो',
    'nav.ai': 'एआई स्काउट',
    'nav.community': 'कम्युनिटी',
    'nav.profile': 'प्रोफ़ाइल',
    'nav.settings': 'सेटिंग्स',
    'hero.badge': 'फ़ुटबॉल यूनिवर्स 5.0 · ग्लोबल इकोसिस्टम',
    'hero.title': 'ग्लोबल लाइव फ़ुटबॉल नीलामी, स्काउटिंग और क्लब कमांड',
    'hero.cta_auction': 'लाइव नीलामी में जाएँ',
    'hero.cta_network': 'ग्लोबल नेटवर्क',
    'hero.cta_scout': 'एआई स्काउट से पूछें',
    'network.title': 'ग्लोबल फ़ुटबॉल नेटवर्क',
    'network.subtitle': 'दुनिया भर के ऑक्शन रूम, इवेंट कैलेंडर, देश समुदाय और जीरो-ओवीआर लीडरबोर्ड देखें।',
    'settings.language': 'प्लेटफ़ॉर्म भाषा',
    'settings.timezone': 'स्थानीय समय क्षेत्र',
    'settings.region': 'पसंदीदा क्षेत्र',
  },
  es: {
    'nav.home': 'Inicio',
    'nav.network': 'Red Global',
    'nav.discover': 'Descubrir',
    'nav.players': 'Jugadores',
    'nav.clubs': 'Clubes',
    'nav.auction': 'Subasta en Vivo',
    'nav.vault': 'Bóveda',
    'nav.squad': 'Plantilla',
    'nav.club': 'Estudio Club',
    'nav.ai': 'Ojeador IA',
    'nav.community': 'Comunidad',
    'nav.profile': 'Perfil',
    'nav.settings': 'Ajustes',
    'hero.badge': 'Football Universe 5.0 · Ecosistema Global',
    'hero.title': 'Subastas de Fútbol en Vivo, Ojeo Inteligente y Gestión de Club',
    'hero.cta_auction': 'Entrar a Subasta',
    'hero.cta_network': 'Red Global',
    'hero.cta_scout': 'Consultar IA',
    'network.title': 'Red Global de Fútbol',
    'network.subtitle': 'Explora salas públicas, eventos temáticos, comunidades por país y clasificaciones sin OVR.',
    'settings.language': 'Idioma',
    'settings.timezone': 'Zona Horaria',
    'settings.region': 'Región',
  },
  fr: {
    'nav.home': 'Accueil',
    'nav.network': 'Réseau Mondial',
    'nav.discover': 'Découvrir',
    'nav.players': 'Joueurs',
    'nav.clubs': 'Clubs',
    'nav.auction': 'Enchères Live',
    'nav.vault': 'Coffre Club',
    'nav.squad': 'Équipe',
    'nav.club': 'Studio Club',
    'nav.ai': 'Recruteur IA',
    'nav.community': 'Communauté',
    'nav.profile': 'Profil',
    'nav.settings': 'Paramètres',
    'hero.badge': 'Football Universe 5.0 · Écosystème Mondial',
    'hero.title': 'Enchères Football en Direct, Recrutement IA et Gestion de Club',
    'hero.cta_auction': 'Rejoindre une Enchère',
    'hero.cta_network': 'Réseau Mondial',
    'hero.cta_scout': 'Demander à IA',
    'network.title': 'Réseau Mondial du Football',
    'network.subtitle': 'Découvrez les salles publiques, événements, communautés locales et classements sans OVR.',
    'settings.language': 'Langue',
    'settings.timezone': 'Fuseau Horaire',
    'settings.region': 'Région',
  },
  pt: {
    'nav.home': 'Início',
    'nav.network': 'Rede Global',
    'nav.discover': 'Descobrir',
    'nav.players': 'Jogadores',
    'nav.clubs': 'Clubes',
    'nav.auction': 'Leilão ao Vivo',
    'nav.vault': 'Cofre',
    'nav.squad': 'Elenco',
    'nav.club': 'Estúdio Clube',
    'nav.ai': 'Olheiro IA',
    'nav.community': 'Comunidade',
    'nav.profile': 'Perfil',
    'nav.settings': 'Configurações',
    'hero.badge': 'Football Universe 5.0 · Ecossistema Global',
    'hero.title': 'Leilões de Futebol ao Vivo, Análise Inteligente e Gestão de Clube',
    'hero.cta_auction': 'Entrar no Leilão',
    'hero.cta_network': 'Rede Global',
    'hero.cta_scout': 'Consultar IA',
    'network.title': 'Rede Global de Futebol',
    'network.subtitle': 'Explore salas globais, eventos temáticos, comunidades por país e rankings sem OVR.',
    'settings.language': 'Idioma',
    'settings.timezone': 'Fuso Horário',
    'settings.region': 'Região',
  },
};

export function translate(lang: SupportedLanguage, key: string): string {
  return DICTIONARY[lang]?.[key] ?? DICTIONARY.en[key] ?? key;
}

export function formatLocalDateTime(
  iso: string | null | undefined,
  timeZone?: string,
  lang: SupportedLanguage = 'en',
): string {
  if (!iso) return 'Flexible schedule';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return 'Flexible schedule';
    const locale = SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.locale ?? 'en-US';
    const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: tz,
    }).format(dt);
  } catch {
    return new Date(iso).toUTCString();
  }
}

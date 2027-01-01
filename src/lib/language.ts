import type {
  Lang,
  LanguageCourse,
  LanguageMember,
  SecretLanguage,
} from './types';

/**
 * Secret language: a one-year course with one fixed word per day.
 * Pure functions only (no React, no Expo), so node tests can import this file.
 */

export const COURSE_DAYS = 365;
export const REVIEW_MIN_WORDS = 4;
export const QUIZ_SIZE = 5;
export const MILESTONES = [7, 30, 100, 365] as const;
export const MAX_LANGUAGE_MEMBERS = 6;

export interface SecretWord {
  /** Word or short phrase in the target language. */
  word: string;
  /** Pronunciation help in IPA. */
  pron: string;
  /** German meaning. */
  de: string;
  /** English meaning. */
  en: string;
  /** Short example sentence in the target language. */
  example: string;
}

export interface SecretLanguageMeta {
  id: SecretLanguage;
  /** Native name, e.g. "Español". */
  native: string;
  /** Short badge, e.g. "ES". */
  badge: string;
  /** Word for day 1. */
  day1: string;
}

export const SECRET_LANGUAGES: SecretLanguageMeta[] = [
  { id: 'en', native: 'English', badge: 'EN', day1: 'Hello' },
  { id: 'es', native: 'Español', badge: 'ES', day1: 'Hola' },
];

export function isSecretLanguage(value: unknown): value is SecretLanguage {
  return value === 'en' || value === 'es';
}

export function languageMeta(id: SecretLanguage): SecretLanguageMeta {
  return SECRET_LANGUAGES.find((item) => item.id === id) ?? SECRET_LANGUAGES[0];
}

/**
 * Fixed word lists. Both lists are growing: 70 English words and 71 Spanish
 * words are ready, every one with pronunciation, German and English meaning,
 * and an example sentence. Day 1 is "Hello" / "Hola". Days without a word
 * are marked as growing in the app instead of showing invented words.
 */
export const SECRET_WORDS: Record<SecretLanguage, SecretWord[]> = {
  en: [
    { word: 'Hello', pron: '/həˈloʊ/', de: 'Hallo', en: 'Hello', example: 'Hello, nice to see you.' },
    { word: 'Goodbye', pron: '/ɡʊdˈbaɪ/', de: 'Tschüss', en: 'Goodbye', example: 'Goodbye, see you tomorrow.' },
    { word: 'Please', pron: '/pliːz/', de: 'Bitte', en: 'Please', example: 'Please pass me the water.' },
    { word: 'Thank you', pron: '/ˈθæŋk juː/', de: 'Danke', en: 'Thank you', example: 'Thank you for the coffee.' },
    { word: 'Yes', pron: '/jes/', de: 'Ja', en: 'Yes', example: 'Yes, I would like that.' },
    { word: 'No', pron: '/noʊ/', de: 'Nein', en: 'No', example: 'No, thank you.' },
    { word: 'Sorry', pron: '/ˈsɑːri/', de: 'entschuldige', en: 'Sorry', example: 'Sorry, I am late.' },
    { word: 'Excuse me', pron: '/ɪkˈskjuːz miː/', de: 'Entschuldigung', en: 'Excuse me', example: 'Excuse me, where is the station?' },
    { word: 'Good morning', pron: '/ɡʊd ˈmɔːrnɪŋ/', de: 'Guten Morgen', en: 'Good morning', example: 'Good morning, how are you?' },
    { word: 'Good night', pron: '/ɡʊd naɪt/', de: 'Gute Nacht', en: 'Good night', example: 'Good night, sleep well.' },
    { word: 'Friend', pron: '/frend/', de: 'Freund', en: 'Friend', example: 'You are my best friend.' },
    { word: 'Water', pron: '/ˈwɔːtər/', de: 'Wasser', en: 'Water', example: 'A glass of water, please.' },
    { word: 'Bread', pron: '/bred/', de: 'Brot', en: 'Bread', example: 'The bread is still warm.' },
    { word: 'Coffee', pron: '/ˈkɔːfi/', de: 'Kaffee', en: 'Coffee', example: 'I drink coffee every morning.' },
    { word: 'Tea', pron: '/tiː/', de: 'Tee', en: 'Tea', example: 'Do you want tea or coffee?' },
    { word: 'Milk', pron: '/mɪlk/', de: 'Milch', en: 'Milk', example: 'There is no milk left.' },
    { word: 'Apple', pron: '/ˈæpəl/', de: 'Apfel', en: 'Apple', example: 'She eats an apple every day.' },
    { word: 'Cheese', pron: '/tʃiːz/', de: 'Käse', en: 'Cheese', example: 'This cheese smells strong.' },
    { word: 'Egg', pron: '/eɡ/', de: 'Ei', en: 'Egg', example: 'I eat one egg for breakfast.' },
    { word: 'Meal', pron: '/miːl/', de: 'Mahlzeit', en: 'Meal', example: 'Dinner is my favorite meal.' },
    { word: 'Table', pron: '/ˈteɪbəl/', de: 'Tisch', en: 'Table', example: 'Our table is by the window.' },
    { word: 'Chair', pron: '/tʃer/', de: 'Stuhl', en: 'Chair', example: 'Please sit on this chair.' },
    { word: 'Menu', pron: '/ˈmenjuː/', de: 'Speisekarte', en: 'Menu', example: 'Could I see the menu?' },
    { word: 'Bill', pron: '/bɪl/', de: 'Rechnung', en: 'Bill', example: 'Could we have the bill, please?' },
    { word: 'Restaurant', pron: '/ˈrestərɑːnt/', de: 'Restaurant', en: 'Restaurant', example: 'This restaurant is open late.' },
    { word: 'Order', pron: '/ˈɔːrdər/', de: 'bestellen', en: 'to order', example: 'I would like to order now.' },
    { word: 'Eat', pron: '/iːt/', de: 'essen', en: 'to eat', example: 'We eat together at eight.' },
    { word: 'Drink', pron: '/drɪŋk/', de: 'trinken', en: 'to drink', example: 'Drink some water after the run.' },
    { word: 'Pay', pron: '/peɪ/', de: 'bezahlen', en: 'to pay', example: 'Can I pay by card?' },
    { word: 'Today', pron: '/təˈdeɪ/', de: 'heute', en: 'today', example: 'Today is a good day.' },
    { word: 'Tomorrow', pron: '/təˈmɑːroʊ/', de: 'morgen', en: 'tomorrow', example: 'We will meet tomorrow.' },
    { word: 'Yesterday', pron: '/ˈjestərdeɪ/', de: 'gestern', en: 'yesterday', example: 'I forgot the word yesterday.' },
    { word: 'Evening', pron: '/ˈiːvnɪŋ/', de: 'Abend', en: 'evening', example: 'Good evening, everyone.' },
    { word: 'Night', pron: '/naɪt/', de: 'Nacht', en: 'night', example: 'The city is quiet at night.' },
    { word: 'Day', pron: '/deɪ/', de: 'Tag', en: 'day', example: 'One word every day.' },
    { word: 'Week', pron: '/wiːk/', de: 'Woche', en: 'week', example: 'See you next week.' },
    { word: 'Year', pron: '/jɪr/', de: 'Jahr', en: 'year', example: 'This challenge lasts one year.' },
    { word: 'Time', pron: '/taɪm/', de: 'Zeit', en: 'time', example: 'Do we have time for a coffee?' },
    { word: 'House', pron: '/haʊs/', de: 'Haus', en: 'house', example: 'Their house has a red door.' },
    { word: 'Home', pron: '/hoʊm/', de: 'Zuhause', en: 'home', example: 'I am going home now.' },
    { word: 'Street', pron: '/striːt/', de: 'Straße', en: 'street', example: 'The bakery is across the street.' },
    { word: 'City', pron: '/ˈsɪti/', de: 'Stadt', en: 'city', example: 'Which city do you live in?' },
    { word: 'Train', pron: '/treɪn/', de: 'Zug', en: 'train', example: 'The train leaves at noon.' },
    { word: 'Car', pron: '/kɑːr/', de: 'Auto', en: 'car', example: 'My car is in the garage.' },
    { word: 'Walk', pron: '/wɔːk/', de: 'spazieren', en: 'to walk', example: 'Let us walk to the market.' },
    { word: 'Run', pron: '/rʌn/', de: 'laufen', en: 'to run', example: 'I run every Tuesday.' },
    { word: 'Speak', pron: '/spiːk/', de: 'sprechen', en: 'to speak', example: 'Do you speak English?' },
    { word: 'Understand', pron: '/ˌʌndərˈstænd/', de: 'verstehen', en: 'to understand', example: 'I understand the question.' },
    { word: 'Learn', pron: '/lɜːrn/', de: 'lernen', en: 'to learn', example: 'We learn one new word a day.' },
    { word: 'Forget', pron: '/fərˈɡet/', de: 'vergessen', en: 'to forget', example: 'Do not forget your umbrella.' },
    { word: 'Remember', pron: '/rɪˈmembər/', de: 'erinnern', en: 'to remember', example: 'I remember that word now.' },
    { word: 'Think', pron: '/θɪŋk/', de: 'denken', en: 'to think', example: 'I think it is a good idea.' },
    { word: 'Know', pron: '/noʊ/', de: 'wissen', en: 'to know', example: 'Do you know the answer?' },
    { word: 'Want', pron: '/wɑːnt/', de: 'wollen', en: 'to want', example: 'I want a cup of tea.' },
    { word: 'Need', pron: '/niːd/', de: 'brauchen', en: 'to need', example: 'We need more bread.' },
    { word: 'Like', pron: '/laɪk/', de: 'mögen', en: 'to like', example: 'I like this song.' },
    { word: 'Love', pron: '/lʌv/', de: 'lieben', en: 'to love', example: 'They love Italian food.' },
    { word: 'Happy', pron: '/ˈhæpi/', de: 'glücklich', en: 'happy', example: 'I am happy to see you.' },
    { word: 'Hungry', pron: '/ˈhʌŋɡri/', de: 'hungrig', en: 'hungry', example: 'Are you hungry already?' },
    { word: 'Thirsty', pron: '/ˈθɜːrsti/', de: 'durstig', en: 'thirsty', example: 'After the walk I am thirsty.' },
    { word: 'Beautiful', pron: '/ˈbjuːtɪfəl/', de: 'schön', en: 'beautiful', example: 'What a beautiful morning!' },
    { word: 'Expensive', pron: '/ɪkˈspensɪv/', de: 'teuer', en: 'expensive', example: 'This restaurant is too expensive.' },
    { word: 'Cheap', pron: '/tʃiːp/', de: 'günstig', en: 'cheap', example: 'The tickets were really cheap.' },
    { word: 'Open', pron: '/ˈoʊpən/', de: 'offen', en: 'open', example: 'Is the shop still open?' },
    { word: 'Closed', pron: '/kloʊzd/', de: 'geschlossen', en: 'closed', example: 'The kitchen is closed now.' },
    { word: 'Here', pron: '/hɪr/', de: 'hier', en: 'here', example: 'Please wait here.' },
    { word: 'There', pron: '/ðer/', de: 'dort', en: 'there', example: 'The menu is over there.' },
    { word: 'Where', pron: '/wer/', de: 'wo', en: 'where', example: 'Where is the bathroom?' },
    { word: 'When', pron: '/wen/', de: 'wann', en: 'when', example: 'When does the train leave?' },
    { word: 'Why', pron: '/waɪ/', de: 'warum', en: 'why', example: 'Why do you ask?' },
  ],
  es: [
    { word: 'Hola', pron: '/ˈola/', de: 'Hallo', en: 'Hello', example: '¡Hola! Me alegro de verte.' },
    { word: 'Adiós', pron: '/aˈðjos/', de: 'Tschüss', en: 'Goodbye', example: 'Adiós, hasta mañana.' },
    { word: 'Por favor', pron: '/poɾ faˈβoɾ/', de: 'Bitte', en: 'Please', example: 'Un vaso de agua, por favor.' },
    { word: 'Gracias', pron: '/ˈɡɾaθjas/', de: 'Danke', en: 'Thank you', example: 'Gracias por el café.' },
    { word: 'Sí', pron: '/si/', de: 'Ja', en: 'Yes', example: 'Sí, quiero eso.' },
    { word: 'No', pron: '/no/', de: 'Nein', en: 'No', example: 'No, gracias.' },
    { word: 'Perdón', pron: '/peɾˈðon/', de: 'Entschuldigung', en: 'Sorry', example: 'Perdón, llego tarde.' },
    { word: 'Disculpe', pron: '/disˈkulpe/', de: 'Entschuldigen Sie', en: 'Excuse me', example: 'Disculpe, ¿dónde está la estación?' },
    { word: 'Buenos días', pron: '/ˈbwenos ˈdias/', de: 'Guten Morgen', en: 'Good morning', example: 'Buenos días, ¿qué tal?' },
    { word: 'Buenas noches', pron: '/ˈbwenas ˈnotʃes/', de: 'Gute Nacht', en: 'Good night', example: 'Buenas noches, duerme bien.' },
    { word: 'Amigo', pron: '/aˈmiɣo/', de: 'Freund', en: 'Friend', example: 'Eres mi mejor amigo.' },
    { word: 'Agua', pron: '/ˈaɣwa/', de: 'Wasser', en: 'Water', example: 'Un vaso de agua, por favor.' },
    { word: 'Pan', pron: '/pan/', de: 'Brot', en: 'Bread', example: 'El pan está caliente.' },
    { word: 'Café', pron: '/kaˈfe/', de: 'Kaffee', en: 'Coffee', example: 'Tomo café todas las mañanas.' },
    { word: 'Té', pron: '/te/', de: 'Tee', en: 'Tea', example: '¿Quieres té o café?' },
    { word: 'Leche', pron: '/ˈletʃe/', de: 'Milch', en: 'Milk', example: 'No queda leche.' },
    { word: 'Manzana', pron: '/manˈθana/', de: 'Apfel', en: 'Apple', example: 'Ella come una manzana cada día.' },
    { word: 'Queso', pron: '/ˈkeso/', de: 'Käse', en: 'Cheese', example: 'Este queso huele fuerte.' },
    { word: 'Huevo', pron: '/ˈweβo/', de: 'Ei', en: 'Egg', example: 'Como un huevo en el desayuno.' },
    { word: 'Comida', pron: '/koˈmiða/', de: 'Essen', en: 'Food', example: 'La comida está lista.' },
    { word: 'Mesa', pron: '/ˈmesa/', de: 'Tisch', en: 'Table', example: 'Nuestra mesa está junto a la ventana.' },
    { word: 'Silla', pron: '/ˈsiʝa/', de: 'Stuhl', en: 'Chair', example: 'Siéntate en esta silla.' },
    { word: 'Carta', pron: '/ˈkaɾta/', de: 'Speisekarte', en: 'Menu', example: '¿Me trae la carta, por favor?' },
    { word: 'Cuenta', pron: '/ˈkwenta/', de: 'Rechnung', en: 'Bill', example: 'La cuenta, por favor.' },
    { word: 'Restaurante', pron: '/restawˈɾante/', de: 'Restaurant', en: 'Restaurant', example: 'Este restaurante abre hasta tarde.' },
    { word: 'Pedir', pron: '/peˈðiɾ/', de: 'bestellen', en: 'to order', example: 'Quiero pedir ahora.' },
    { word: 'Comer', pron: '/koˈmeɾ/', de: 'essen', en: 'to eat', example: 'Comemos juntos a las ocho.' },
    { word: 'Beber', pron: '/beˈβeɾ/', de: 'trinken', en: 'to drink', example: 'Bebe agua después de correr.' },
    { word: 'Pagar', pron: '/paˈɣaɾ/', de: 'bezahlen', en: 'to pay', example: '¿Puedo pagar con tarjeta?' },
    { word: 'Hoy', pron: '/oi/', de: 'heute', en: 'today', example: 'Hoy es un buen día.' },
    { word: 'Mañana', pron: '/maˈɲana/', de: 'morgen', en: 'tomorrow', example: 'Nos vemos mañana.' },
    { word: 'Ayer', pron: '/aˈʝeɾ/', de: 'gestern', en: 'yesterday', example: 'Ayer olvidé la palabra.' },
    { word: 'Tarde', pron: '/ˈtaɾðe/', de: 'Nachmittag', en: 'afternoon', example: 'Por la tarde voy al parque.' },
    { word: 'Noche', pron: '/ˈnotʃe/', de: 'Nacht', en: 'night', example: 'La ciudad está tranquila de noche.' },
    { word: 'Día', pron: '/ˈdia/', de: 'Tag', en: 'day', example: 'Una palabra nueva cada día.' },
    { word: 'Año', pron: '/ˈaɲo/', de: 'Jahr', en: 'year', example: 'Este reto dura un año.' },
    { word: 'Tiempo', pron: '/ˈtjempo/', de: 'Zeit', en: 'time', example: '¿Tenemos tiempo para un café?' },
    { word: 'Casa', pron: '/ˈkasa/', de: 'Haus', en: 'house', example: 'Su casa tiene una puerta roja.' },
    { word: 'Calle', pron: '/ˈkaʝe/', de: 'Straße', en: 'street', example: 'La panadería está al otro lado de la calle.' },
    { word: 'Ciudad', pron: '/θjuˈðað/', de: 'Stadt', en: 'city', example: '¿En qué ciudad vives?' },
    { word: 'Tren', pron: '/tɾen/', de: 'Zug', en: 'train', example: 'El tren sale a mediodía.' },
    { word: 'Coche', pron: '/ˈkotʃe/', de: 'Auto', en: 'car', example: 'Mi coche está en el garaje.' },
    { word: 'Caminar', pron: '/kamiˈnaɾ/', de: 'gehen', en: 'to walk', example: 'Caminemos hasta el mercado.' },
    { word: 'Correr', pron: '/koˈreɾ/', de: 'laufen', en: 'to run', example: 'Corro todos los martes.' },
    { word: 'Hablar', pron: '/aˈβlaɾ/', de: 'sprechen', en: 'to speak', example: '¿Hablas español?' },
    { word: 'Entender', pron: '/entenˈdeɾ/', de: 'verstehen', en: 'to understand', example: 'Entiendo la pregunta.' },
    { word: 'Aprender', pron: '/apɾenˈdeɾ/', de: 'lernen', en: 'to learn', example: 'Aprendemos una palabra nueva al día.' },
    { word: 'Olvidar', pron: '/olβiˈðaɾ/', de: 'vergessen', en: 'to forget', example: 'No olvides tu paraguas.' },
    { word: 'Recordar', pron: '/rekoɾˈðaɾ/', de: 'erinnern', en: 'to remember', example: 'Ahora recuerdo esa palabra.' },
    { word: 'Pensar', pron: '/penˈsaɾ/', de: 'denken', en: 'to think', example: 'Pienso que es una buena idea.' },
    { word: 'Saber', pron: '/saˈβeɾ/', de: 'wissen', en: 'to know', example: '¿Sabes la respuesta?' },
    { word: 'Querer', pron: '/keˈɾeɾ/', de: 'wollen', en: 'to want', example: 'Quiero una taza de té.' },
    { word: 'Necesitar', pron: '/neθesiˈtaɾ/', de: 'brauchen', en: 'to need', example: 'Necesitamos más pan.' },
    { word: 'Gustar', pron: '/ɡusˈtaɾ/', de: 'mögen', en: 'to like', example: 'Me gusta esta canción.' },
    { word: 'Amar', pron: '/aˈmaɾ/', de: 'lieben', en: 'to love', example: 'Amo esta ciudad.' },
    { word: 'Contento', pron: '/konˈtento/', de: 'glücklich', en: 'happy', example: 'Estoy contento de verte.' },
    { word: 'Hambriento', pron: '/amˈbɾjento/', de: 'hungrig', en: 'hungry', example: 'Estoy hambriento después del paseo.' },
    { word: 'Sediento', pron: '/seˈðjento/', de: 'durstig', en: 'thirsty', example: 'Después de caminar estoy sediento.' },
    { word: 'Bonito', pron: '/boˈnito/', de: 'schön', en: 'beautiful', example: '¡Qué mañana tan bonita!' },
    { word: 'Caro', pron: '/ˈkaɾo/', de: 'teuer', en: 'expensive', example: 'Este restaurante es demasiado caro.' },
    { word: 'Barato', pron: '/baˈɾato/', de: 'günstig', en: 'cheap', example: 'Las entradas eran muy baratas.' },
    { word: 'Abierto', pron: '/aˈβjeɾto/', de: 'offen', en: 'open', example: '¿La tienda está abierta?' },
    { word: 'Cerrado', pron: '/θeˈraðo/', de: 'geschlossen', en: 'closed', example: 'La cocina está cerrada.' },
    { word: 'Aquí', pron: '/aˈki/', de: 'hier', en: 'here', example: 'Espera aquí, por favor.' },
    { word: 'Allí', pron: '/aˈʝi/', de: 'dort', en: 'there', example: 'La carta está allí.' },
    { word: 'Dónde', pron: '/ˈdonde/', de: 'wo', en: 'where', example: '¿Dónde está el baño?' },
    { word: 'Cuándo', pron: '/ˈkwando/', de: 'wann', en: 'when', example: '¿Cuándo sale el tren?' },
    { word: 'Por qué', pron: '/poɾ ˈke/', de: 'warum', en: 'why', example: '¿Por qué preguntas?' },
    { word: 'Algo', pron: '/ˈalɣo/', de: 'etwas', en: 'something', example: '¿Quieres algo de beber?' },
    { word: 'Nada', pron: '/ˈnaða/', de: 'nichts', en: 'nothing', example: 'No necesito nada más.' },
    { word: 'Todo', pron: '/ˈtoðo/', de: 'alles', en: 'everything', example: 'Todo está bien.' },
  ],
};

export function wordsOf(language: SecretLanguage): SecretWord[] {
  return SECRET_WORDS[language];
}

export function wordCount(language: SecretLanguage): number {
  return SECRET_WORDS[language].length;
}

/** Word for a 1-based course day. Missing for days the growing list has not reached yet. */
export function wordForDay(language: SecretLanguage, day: number): SecretWord | undefined {
  if (!Number.isInteger(day) || day < 1 || day > COURSE_DAYS) return undefined;
  return SECRET_WORDS[language][day - 1];
}

/**
 * Meaning of a word in the interface language. When the interface already
 * uses the target language, the other meaning language is shown instead of
 * repeating the word.
 */
export function meaningIn(word: SecretWord, target: SecretLanguage, uiLang: Lang): string {
  // German is the fallback when interface and target are both English.
  const useGerman = (uiLang === 'de') !== (target === uiLang);
  return useGerman ? word.de : word.en;
}

/** True while a list is shorter than the full year. */
export function isGrowing(language: SecretLanguage): boolean {
  return wordCount(language) < COURSE_DAYS;
}

// --- Dates ----------------------------------------------------------------

function dayIndex(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round(Date.UTC(y, (m || 1) - 1, d || 1) / 86400000);
}

/** 1-based course day for a local calendar day. Day 1 is the start date. */
export function courseDay(startDate: string, today: string): number {
  return dayIndex(today) - dayIndex(startDate) + 1;
}

/** Local calendar day of a 1-based course day. */
export function dateOfCourseDay(startDate: string, day: number): string {
  const date = new Date((dayIndex(startDate) + day - 1) * 86400000);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// --- Progress -------------------------------------------------------------

export function normalizeLearnedDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const days = new Set<number>();
  for (const value of raw) {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= COURSE_DAYS) {
      days.add(value);
    }
  }
  return [...days].sort((a, b) => a - b);
}

/** Number of learned words, capped at the 365 course days. */
export function learnedCount(learnedDays: number[]): number {
  return normalizeLearnedDays(learnedDays).length;
}

/**
 * Current streak in consecutive learned days. It ends today when today is
 * learned, otherwise yesterday. A missed day breaks it for good.
 */
export function currentStreak(learnedDays: number[], todayDay: number): number {
  const days = new Set(normalizeLearnedDays(learnedDays));
  let cursor = days.has(todayDay) ? todayDay : todayDay - 1;
  let streak = 0;
  while (cursor >= 1 && days.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

export function reachedMilestones(count: number): number[] {
  return MILESTONES.filter((milestone) => count >= milestone);
}

export function nextMilestone(count: number): number | null {
  return MILESTONES.find((milestone) => count < milestone) ?? null;
}

// --- Today ----------------------------------------------------------------

export interface TodayInfo {
  /** 1-based course day. Below 1 before the start, above 365 after the year. */
  day: number;
  /** Word of the day. Absent for days the growing list has not reached yet. */
  word?: SecretWord;
  /** True when the local player has learned today's word. */
  learned: boolean;
}

export function todayInfo(course: LanguageCourse, today: string): TodayInfo {
  const day = courseDay(course.startDate, today);
  const word = wordForDay(course.language, day);
  const me = course.members.find((member) => member.id === 'me');
  const learned =
    day >= 1 && day <= COURSE_DAYS && !!me && me.learnedDays.includes(day);
  return { day, word, learned };
}

// --- Calendar -------------------------------------------------------------

export type CalendarDayState = 'learned' | 'missed' | 'today' | 'upcoming' | 'far';

/**
 * One state per course day 1..365 for the local player. Days without a word
 * yet are "far" and never count as missed.
 */
export function calendarStates(course: LanguageCourse, today: string): CalendarDayState[] {
  const todayDay = courseDay(course.startDate, today);
  const me = course.members.find((member) => member.id === 'me');
  const learned = new Set(me?.learnedDays ?? []);
  const available = wordCount(course.language);
  const states: CalendarDayState[] = [];
  for (let day = 1; day <= COURSE_DAYS; day++) {
    if (learned.has(day)) states.push('learned');
    else if (day > available) states.push('far');
    else if (day === todayDay) states.push('today');
    else if (day < todayDay) states.push('missed');
    else states.push('upcoming');
  }
  return states;
}

export interface CalendarCounts {
  learned: number;
  missed: number;
  open: number;
}

export function calendarCounts(states: CalendarDayState[]): CalendarCounts {
  let learned = 0;
  let missed = 0;
  for (const state of states) {
    if (state === 'learned') learned += 1;
    else if (state === 'missed') missed += 1;
  }
  return { learned, missed, open: states.length - learned - missed };
}

// --- Group ----------------------------------------------------------------

/**
 * Friends learn along on this device (local demo). A stable hash gives each
 * friend a steady rhythm: about three of four days are learned.
 */
export function friendLearnedDay(memberId: string, day: number): boolean {
  if (day < 1 || day > COURSE_DAYS) return false;
  const key = `${memberId}:${day}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 4 !== 0;
}

/** True when a member has learned a course day. Only 'me' has stored days. */
export function memberLearnedOn(course: LanguageCourse, member: LanguageMember, day: number): boolean {
  if (!Number.isInteger(day) || day < 1 || day > COURSE_DAYS) return false;
  if (member.id === 'me') return member.learnedDays.includes(day);
  if (day > wordCount(course.language)) return false;
  return friendLearnedDay(member.id, day);
}

// --- Review quiz ----------------------------------------------------------

export interface QuizQuestion {
  /** 1-based day of the word whose meaning is asked. */
  day: number;
  /** Four 1-based day numbers; one of them is the correct meaning. */
  options: number[];
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds a short review round from learned words. Wrong words from earlier
 * rounds (backlog) come first. Returns an empty list until four words are
 * learned, so every question can offer four distinct meanings.
 */
export function buildQuiz(
  language: SecretLanguage,
  learnedDays: number[],
  backlog: number[] = [],
  size = QUIZ_SIZE,
  random: () => number = Math.random,
): QuizQuestion[] {
  const words = SECRET_WORDS[language];
  const pool = normalizeLearnedDays(learnedDays).filter((day) => day <= words.length);
  if (pool.length < REVIEW_MIN_WORDS) return [];
  const poolSet = new Set(pool);
  const backlogSet = new Set(normalizeLearnedDays(backlog).filter((day) => poolSet.has(day)));
  const priority = shuffle(pool.filter((day) => backlogSet.has(day)), random);
  const rest = shuffle(pool.filter((day) => !backlogSet.has(day)), random);
  const picked = [...priority, ...rest].slice(0, Math.min(Math.max(1, size), pool.length));
  return picked.map((day) => {
    const correct = words[day - 1];
    const usedDe = new Set([correct.de]);
    const usedEn = new Set([correct.en]);
    const candidates = shuffle(
      words.map((_, index) => index + 1).filter((candidate) => candidate !== day),
      random,
    );
    const options = [day];
    for (const candidate of candidates) {
      if (options.length === 4) break;
      const word = words[candidate - 1];
      if (usedDe.has(word.de) || usedEn.has(word.en)) continue;
      usedDe.add(word.de);
      usedEn.add(word.en);
      options.push(candidate);
    }
    return { day, options: shuffle(options, random) };
  });
}

// --- Messages -------------------------------------------------------------

/** Spoiler-free share text: only the day and the streak, never the word. */
export function shareMessage(input: {
  title: string;
  languageName: string;
  day: number;
  streak: number;
  learned: number;
  lang: Lang;
}): string {
  if (input.lang === 'de') {
    const streak = input.streak === 1 ? '1 Tag in Folge' : `${input.streak} Tage in Folge`;
    return `${input.title}: Tag ${input.day} gelernt (${input.languageName}). ${streak}, ${input.learned} von 365 Wörtern.`;
  }
  const streak = input.streak === 1 ? '1 day in a row' : `${input.streak} days in a row`;
  return `${input.title}: day ${input.day} learned (${input.languageName}). ${streak}, ${input.learned} of 365 words.`;
}

export function inviteMessage(input: {
  title: string;
  languageName: string;
  code: string;
  lang: Lang;
}): string {
  if (input.lang === 'de') {
    return `${input.title}: Wir lernen zusammen ${input.languageName}, jeden Tag ein neues Wort, 365 Tage lang. Einladungscode: ${input.code}.`;
  }
  return `${input.title}: We are learning ${input.languageName} together, one new word every day for 365 days. Invite code: ${input.code}.`;
}

// --- State, normalization and backup --------------------------------------

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Real calendar date in YYYY-MM-DD form; rejects dates like 2027-02-31. */
function isValidDayKey(key: string): boolean {
  if (!DAY_RE.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function isObj(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates a stored or imported course. Invalid data is dropped as a whole. */
export function normalizeLanguageCourse(raw: unknown): LanguageCourse | undefined {
  if (!isObj(raw)) return undefined;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return undefined;
  if (typeof raw.title !== 'string' || !raw.title.trim()) return undefined;
  if (!isSecretLanguage(raw.language)) return undefined;
  if (typeof raw.code !== 'string') return undefined;
  const code = raw.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return undefined;
  if (typeof raw.startDate !== 'string' || !isValidDayKey(raw.startDate)) return undefined;
  if (typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) return undefined;
  if (!Array.isArray(raw.members)) return undefined;
  const members: LanguageMember[] = [];
  const ids = new Set<string>();
  for (const item of raw.members) {
    if (!isObj(item)) return undefined;
    if (typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)) return undefined;
    if (typeof item.name !== 'string' || !item.name.trim()) return undefined;
    if (!Array.isArray(item.learnedDays)) return undefined;
    ids.add(item.id);
    members.push({
      id: item.id,
      name: item.name.trim(),
      learnedDays: normalizeLearnedDays(item.learnedDays),
    });
  }
  const me = members.find((member) => member.id === 'me');
  if (!me || members.length > MAX_LANGUAGE_MEMBERS) return undefined;
  const course: LanguageCourse = {
    id: raw.id.trim(),
    title: raw.title.trim(),
    language: raw.language,
    code,
    startDate: raw.startDate,
    createdAt: raw.createdAt,
    // The local player stays first so lists always start with "you".
    members: [me, ...members.filter((member) => member.id !== 'me')],
  };
  const backlog = normalizeLearnedDays(raw.reviewBacklog);
  if (backlog.length > 0) course.reviewBacklog = backlog;
  return course;
}

export interface LanguageMergeResult {
  language?: LanguageCourse;
  /** True when the backup brought the whole course. */
  addedCourse: boolean;
  /** New learned days of the local player that came from the backup. */
  addedDays: number;
}

/**
 * Merge rule for backups: a missing course is taken over. The same course
 * (same id and language) gains missing learned days, backlog entries and
 * friends. A different local course stays untouched.
 */
export function mergeLanguageCourses(
  local: LanguageCourse | undefined,
  incoming: LanguageCourse | undefined,
): LanguageMergeResult {
  if (!incoming) return { language: local, addedCourse: false, addedDays: 0 };
  if (!local) {
    const me = incoming.members.find((member) => member.id === 'me');
    return { language: incoming, addedCourse: true, addedDays: me?.learnedDays.length ?? 0 };
  }
  if (local.id !== incoming.id || local.language !== incoming.language) {
    return { language: local, addedCourse: false, addedDays: 0 };
  }
  const localMe = local.members.find((member) => member.id === 'me');
  const incomingMe = incoming.members.find((member) => member.id === 'me');
  const before = new Set(localMe?.learnedDays ?? []);
  const mergedDays = normalizeLearnedDays([
    ...(localMe?.learnedDays ?? []),
    ...(incomingMe?.learnedDays ?? []),
  ]);
  const addedDays = mergedDays.filter((day) => !before.has(day)).length;
  const members = [...local.members];
  const ids = new Set(members.map((member) => member.id));
  // Same id or same name (ignoring case) means the same friend.
  const names = new Set(members.map((member) => member.name.trim().toLowerCase()));
  for (const member of incoming.members) {
    const nameKey = member.name.trim().toLowerCase();
    if (ids.has(member.id) || names.has(nameKey) || members.length >= MAX_LANGUAGE_MEMBERS) continue;
    ids.add(member.id);
    names.add(nameKey);
    members.push({ id: member.id, name: member.name, learnedDays: [] });
  }
  const language: LanguageCourse = {
    ...local,
    members: members.map((member) =>
      member.id === 'me' ? { ...member, learnedDays: mergedDays } : member,
    ),
  };
  const backlog = normalizeLearnedDays([
    ...(local.reviewBacklog ?? []),
    ...(incoming.reviewBacklog ?? []),
  ]);
  if (backlog.length > 0) language.reviewBacklog = backlog;
  return { language, addedCourse: false, addedDays };
}

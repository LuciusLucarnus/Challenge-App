import type { IoniconName } from '../components/ui';
import type { TKey } from './i18n';
import type {
  ChallengeType,
  EscalationConfig,
  Lang,
  LocalText,
  ProofLevel,
  TrackingKind,
} from './types';

/** Areas of the template catalog. */
export type TemplateCategory =
  | 'film'
  | 'fitness'
  | 'learning'
  | 'order'
  | 'savings'
  | 'social'
  | 'detox';

export interface TemplateCategoryMeta {
  id: TemplateCategory;
  labelKey: TKey;
  icon: IoniconName;
}

export const TEMPLATE_CATEGORIES: TemplateCategoryMeta[] = [
  { id: 'film', labelKey: 'tplCatFilm', icon: 'videocam-outline' },
  { id: 'fitness', labelKey: 'tplCatFitness', icon: 'barbell-outline' },
  { id: 'learning', labelKey: 'tplCatLearning', icon: 'school-outline' },
  { id: 'order', labelKey: 'tplCatOrder', icon: 'home-outline' },
  { id: 'savings', labelKey: 'tplCatSavings', icon: 'wallet-outline' },
  { id: 'social', labelKey: 'tplCatSocial', icon: 'people-outline' },
  { id: 'detox', labelKey: 'tplCatDetox', icon: 'phone-portrait-outline' },
];

export interface ChallengeTemplate {
  id: string;
  category: TemplateCategory;
  type: ChallengeType;
  /** Short name on the catalog card. */
  name: LocalText;
  /** Optional second line under the name. */
  subtitle?: LocalText;
  /** One sentence shown in the catalog. */
  desc: LocalText;
  /** Prefilled challenge name. */
  title: LocalText;
  durationDays: number;
  /** Currency for money and savings templates. */
  currency: string;
  /** Custom unit, empty when the type decides. */
  unit: LocalText;
  /** Prefilled target as typed into the form. Empty for points and checklists. */
  target: string;
  higherWins: boolean;
  tracking: TrackingKind;
  proof: ProofLevel;
  /** Daily 10-second clip as extra proof for every day. */
  dailyClip?: boolean;
  /** Clip days are the tracker entries (daily clip template). */
  clipCounts?: boolean;
  /** Start defaults to 1 January instead of today. */
  startJanuary1?: boolean;
  /** Life tracking with start lives and forbidden actions. */
  lives?: { start: number; triggers: LocalText[] };
  /** Escalation template: prefills the escalation form; sport is the prefilled sport. */
  escalation?: EscalationConfig & { sport?: LocalText };
  /** Starter tasks or checklist tasks in both languages. */
  tasks: Record<Lang, string[]>;
}

const L = (de: string, en: string): LocalText => ({ de, en });
const T = (de: string[], en: string[]): Record<Lang, string[]> => ({ de, en });

/**
 * Built-in starter templates. Nothing is loaded from the network. Every
 * field only prefills the form and can be changed before saving.
 */
export const TEMPLATES: ChallengeTemplate[] = [
  // Film
  {
    id: 'ten-seconds',
    category: 'film',
    type: 'custom',
    name: L('10 Sekunden am Tag', '10 seconds a day'),
    subtitle: L('Dein Jahr als Film', 'Your year as a film'),
    desc: L(
      'Ein Jahr, jeden Tag ein Clip von höchstens 10 Sekunden, von der Challenge oder aus dem Alltag. Am Ende sind alle Clips dein Film.',
      'One year, a clip of at most 10 seconds every day, from the challenge or from everyday life. In the end all clips are your film.',
    ),
    title: L('10 Sekunden am Tag', '10 Seconds a Day'),
    durationDays: 365,
    currency: '€',
    unit: L('Tage', 'days'),
    target: '365',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    dailyClip: true,
    clipCounts: true,
    // Starts today, so the first clip can be recorded right away. The form
    // still offers 1 January as the start for a calendar-year film.
    tasks: T([], []),
  },
  // Fitness
  {
    id: 'escalation',
    category: 'fitness',
    type: 'custom',
    name: L('Steigerungs-Challenge', 'Escalation challenge'),
    subtitle: L('Jeden Tag mehr, kein Tag auslassen', 'More every day, never skip a day'),
    desc: L(
      'Seilspringen, Liegestütze oder Laufen: Dein Tagesziel steigt jeden Tag. Du musst es nicht am Stück schaffen. Wer zuerst einen Tag auslässt, verliert.',
      'Jump rope, push-ups or running: your daily goal rises every day. You do not have to do it in one go. The first to miss a day loses.',
    ),
    title: L('Seilspringen steigern', 'Jump rope escalation'),
    durationDays: 30,
    currency: '€',
    unit: L('Wdh.', 'reps'),
    target: '',
    higherWins: true,
    tracking: 'sum',
    proof: 'optional',
    // Source: jump rope challenge 2027, 10 jumps on day 1 and 10 more every day.
    // 30 days fit the preview of day 1 to 30; duration stays changeable.
    escalation: {
      start: 10,
      kind: 'step',
      step: 10,
      cap: 500,
      sport: L('Seilspringen', 'Jump rope'),
    },
    tasks: T([], []),
  },
  {
    id: 'gym',
    category: 'fitness',
    type: 'custom',
    name: L('Ins Gym mit deinem besten Freund', 'Hit the gym with your best friend'),
    desc: L(
      '12 Trainings in 28 Tagen. Jedes ausgefallene Training kostet ein Leben.',
      '12 workouts in 28 days. Every skipped workout costs one life.',
    ),
    title: L('Ins Gym mit deinem besten Freund', 'Hit the gym with your best friend'),
    durationDays: 28,
    currency: '€',
    unit: L('Trainings', 'Workouts'),
    target: '12',
    higherWins: true,
    tracking: 'sum',
    proof: 'optional',
    lives: {
      start: 3,
      triggers: [L('Training ausfallen lassen', 'Skip a workout')],
    },
    tasks: T([], []),
  },
  {
    id: 'run',
    category: 'fitness',
    type: 'custom',
    name: L('100 km laufen', 'Run 100 km'),
    desc: L('100 Kilometer in 90 Tagen sammeln.', 'Collect 100 kilometres in 90 days.'),
    title: L('100 km laufen', 'Run 100 km'),
    durationDays: 90,
    currency: '€',
    unit: L('km', 'km'),
    target: '100',
    higherWins: true,
    tracking: 'sum',
    proof: 'optional',
    tasks: T(['Laufschuhe bereitlegen', 'Erste 5 km laufen'], ['Get your running shoes ready', 'Run your first 5 km']),
  },
  {
    id: 'pullups',
    category: 'fitness',
    type: 'custom',
    name: L('Klimmzüge steigern', 'More pull-ups'),
    desc: L(
      'Bester Satz pro Tag. Ziel 15 Wiederholungen, Beweis als Foto oder Video.',
      'Best set per day. Target 15 reps, proof as photo or video.',
    ),
    title: L('Klimmzüge steigern', 'More pull-ups'),
    durationDays: 30,
    currency: '€',
    unit: L('Wdh.', 'reps'),
    target: '15',
    higherWins: true,
    tracking: 'best',
    proof: 'required',
    tasks: T(['Testwert eintragen'], ['Log your starting value']),
  },
  {
    id: 'plank',
    category: 'fitness',
    type: 'custom',
    name: L('Plank bis 3 Minuten', 'Plank up to 3 minutes'),
    desc: L(
      'Bester Wert pro Tag. Ziel 180 Sekunden, Beweis als Foto oder Video.',
      'Best value per day. Target 180 seconds, proof as photo or video.',
    ),
    title: L('Plank bis 3 Minuten', 'Plank up to 3 minutes'),
    durationDays: 28,
    currency: '€',
    unit: L('Sek.', 'sec'),
    target: '180',
    higherWins: true,
    tracking: 'best',
    proof: 'required',
    tasks: T([], []),
  },
  {
    id: 'fitness-checklist',
    category: 'fitness',
    type: 'custom',
    name: L('Fitness-Checkliste', 'Fitness checklist'),
    desc: L(
      'Vier Aufgaben für Bewegung: Laufen, Kraft, Dehnen, Schritte.',
      'Four tasks for movement: run, strength, stretch, steps.',
    ),
    title: L('Fitness-Checkliste', 'Fitness checklist'),
    durationDays: 28,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'checklist',
    proof: 'optional',
    tasks: T(
      ['3× Lauftraining', '2× Krafttraining', '1× Dehnen', 'Täglich 8.000 Schritte'],
      ['3× run', '2× strength', '1× stretching', '8,000 steps daily'],
    ),
  },
  {
    id: 'steps',
    category: 'fitness',
    type: 'custom',
    name: L('30 Tage 8.000 Schritte', '30 days of 8,000 steps'),
    desc: L(
      'Jeder Tag mit mindestens 8.000 Schritten zählt 1. Ziel 24 Tage.',
      'Every day with at least 8,000 steps counts 1. Target 24 days.',
    ),
    title: L('30 Tage 8.000 Schritte', '30 days of 8,000 steps'),
    durationDays: 30,
    currency: '€',
    unit: L('Tage', 'days'),
    target: '24',
    higherWins: true,
    tracking: 'sum',
    proof: 'optional',
    tasks: T([], []),
  },

  // Lernen
  {
    id: 'reading',
    category: 'learning',
    type: 'custom',
    name: L('30 Seiten am Tag lesen', 'Read 30 pages a day'),
    desc: L('Bester Wert pro Tag. Ziel 30 Seiten.', 'Best value per day. Target 30 pages.'),
    title: L('30 Seiten am Tag lesen', 'Read 30 pages a day'),
    durationDays: 30,
    currency: '€',
    unit: L('Seiten', 'pages'),
    target: '30',
    higherWins: true,
    tracking: 'best',
    proof: 'none',
    tasks: T(['Buch aussuchen'], ['Pick a book']),
  },
  {
    id: 'words',
    category: 'learning',
    type: 'custom',
    name: L('10.000 Wörter schreiben', 'Write 10,000 words'),
    desc: L('Schreibprojekt: 10.000 Wörter in 30 Tagen.', 'Writing project: 10,000 words in 30 days.'),
    title: L('10.000 Wörter schreiben', 'Write 10,000 words'),
    durationDays: 30,
    currency: '€',
    unit: L('Wörter', 'words'),
    target: '10000',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(['Thema festlegen'], ['Pick a topic']),
  },
  {
    id: 'vocab',
    category: 'learning',
    type: 'custom',
    name: L('Vokabeln lernen', 'Learn vocabulary'),
    desc: L('Bester Wert pro Tag. Ziel 20 Vokabeln.', 'Best value per day. Target 20 words.'),
    title: L('Vokabeln lernen', 'Learn vocabulary'),
    durationDays: 30,
    currency: '€',
    unit: L('Vokabeln', 'words'),
    target: '20',
    higherWins: true,
    tracking: 'best',
    proof: 'none',
    tasks: T([], []),
  },
  {
    id: 'language-checklist',
    category: 'learning',
    type: 'custom',
    name: L('Sprachen-Checkliste', 'Language checklist'),
    desc: L(
      'Jeden Tag eine Portion Sprache: vier Aufgaben zur Auswahl.',
      'A daily dose of language: four tasks to tick off.',
    ),
    title: L('Sprachen-Checkliste', 'Language checklist'),
    durationDays: 30,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'checklist',
    proof: 'none',
    tasks: T(
      ['15 Min Vokabeln', '1 Lektion abschließen', 'Podcast in der Sprache hören', 'Einen Satz laut sprechen'],
      ['15 min vocabulary', 'Finish 1 lesson', 'Listen to a podcast in the language', 'Say one sentence out loud'],
    ),
  },
  {
    id: 'study-points',
    category: 'learning',
    type: 'points',
    name: L('Lernplan mit Punkten', 'Study plan with points'),
    desc: L(
      'Vier Lernaufgaben am Tag, zusammen 100 Punkte.',
      'Four study tasks a day, 100 points in total.',
    ),
    title: L('Lernplan mit Punkten', 'Study plan with points'),
    durationDays: 30,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(
      ['45 Min lernen', '20 Karteikarten', '1 Übungsaufgabe rechnen', 'Handy weg beim Lernen'],
      ['Study for 45 min', '20 flashcards', 'Solve 1 practice task', 'Phone away while studying'],
    ),
  },

  // Ordnung
  {
    id: 'declutter',
    category: 'order',
    type: 'custom',
    name: L('Wohnung entrümpeln', 'Declutter your home'),
    desc: L(
      'Raum für Raum in vier Wochen. Sechs Aufgaben als Checkliste.',
      'Room by room in four weeks. Six tasks as a checklist.',
    ),
    title: L('Wohnung entrümpeln', 'Declutter your home'),
    durationDays: 28,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'checklist',
    proof: 'optional',
    tasks: T(
      ['Kleiderschrank ausmisten', 'Küche entrümpeln', 'Bad entrümpeln', 'Papiere sortieren', 'Keller oder Balkon', 'Spenden wegbringen'],
      ['Clear out the wardrobe', 'Declutter the kitchen', 'Declutter the bathroom', 'Sort papers', 'Cellar or balcony', 'Take donations away'],
    ),
  },
  {
    id: 'tidy15',
    category: 'order',
    type: 'custom',
    name: L('15 Minuten aufräumen', '15 minutes of tidying'),
    desc: L('Bester Wert pro Tag. Ziel 15 Minuten Aufräumen.', 'Best value per day. Target 15 minutes of tidying.'),
    title: L('15 Minuten aufräumen', '15 minutes of tidying'),
    durationDays: 30,
    currency: '€',
    unit: L('Min.', 'min'),
    target: '15',
    higherWins: true,
    tracking: 'best',
    proof: 'none',
    tasks: T([], []),
  },
  {
    id: 'paper',
    category: 'order',
    type: 'points',
    name: L('Papierberg abbauen', 'Clear the paper pile'),
    desc: L(
      'Vier Aufgaben für einen freien Schreibtisch.',
      'Four tasks for a clear desk.',
    ),
    title: L('Papierberg abbauen', 'Clear the paper pile'),
    durationDays: 28,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(
      ['Briefkasten leeren', 'Post sortieren', 'Rechnungen ablegen', 'Altpapier wegbringen'],
      ['Empty the mailbox', 'Sort the mail', 'File invoices', 'Take out waste paper'],
    ),
  },

  // Geld sparen
  {
    id: 'savings',
    category: 'savings',
    type: 'savings',
    name: L('Spar-Ziel 10.000 €', 'Savings goal 10,000 €'),
    desc: L(
      'Wer erreicht das Sparziel zuerst? 10.000 € in einem Jahr.',
      'Who reaches the savings goal first? 10,000 € in one year.',
    ),
    title: L('Erster bei 10.000 €', 'First to 10,000 €'),
    durationDays: 365,
    currency: '€',
    unit: L('', ''),
    target: '10000',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(
      ['Dauerauftrag fürs Sparen einrichten', 'Aktuellen Sparstand eintragen'],
      ['Set up a standing savings order', 'Log your current savings'],
    ),
  },
  {
    id: 'money',
    category: 'savings',
    type: 'money',
    name: L('Nebenprojekt-Rennen', 'Side hustle race'),
    desc: L(
      'Wer verdient mit dem Nebenprojekt mehr? 90 Tage.',
      'Who earns more with a side project? 90 days.',
    ),
    title: L('Nebenprojekt-Rennen', 'Side hustle race'),
    durationDays: 90,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(
      ['Nebenprojekt-Idee festlegen', 'Erstes Angebot verschicken'],
      ['Pick your side project idea', 'Send your first offer'],
    ),
  },
  {
    id: 'vacation',
    category: 'savings',
    type: 'savings',
    name: L('Urlaubskasse', 'Holiday fund'),
    desc: L('1.200 € für die nächste Reise ansparen.', 'Save 1,200 € for your next trip.'),
    title: L('Urlaubskasse', 'Holiday fund'),
    durationDays: 180,
    currency: '€',
    unit: L('', ''),
    target: '1200',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(['Sparkonto anlegen', 'Ersten Betrag überweisen'], ['Open a savings account', 'Transfer the first amount']),
  },
  {
    id: 'sparplan',
    category: 'savings',
    type: 'savings',
    name: L('Sparplan 1.378 €', 'Savings plan 1,378 €'),
    desc: L(
      'Jede Woche ein kleiner Betrag, am Ende 1.378 €.',
      'A small amount each week, 1,378 € in the end.',
    ),
    title: L('Sparplan 1.378 €', 'Savings plan 1,378 €'),
    durationDays: 365,
    currency: '€',
    unit: L('', ''),
    target: '1378',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(['Dauerauftrag einrichten', 'Sparstand eintragen'], ['Set up a standing order', 'Log your savings']),
  },
  {
    id: 'coffee',
    category: 'savings',
    type: 'custom',
    name: L('Kaffee-Kasse', 'Coffee fund'),
    desc: L('Kleine Ausgaben sparen: 60 € in 30 Tagen.', 'Save on small habits: 60 € in 30 days.'),
    title: L('Kaffee-Kasse', 'Coffee fund'),
    durationDays: 30,
    currency: '€',
    unit: L('€', '€'),
    target: '60',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(['Heute Kaffee selbst machen', 'Gesparten Betrag eintragen'], ['Make coffee yourself today', 'Log the amount you saved']),
  },

  // Social
  {
    id: 'friends',
    category: 'social',
    type: 'custom',
    name: L('Freunde nicht vergessen', 'Keep in touch with friends'),
    desc: L('Vier Aufgaben für mehr Kontakt.', 'Four tasks for more time with people.'),
    title: L('Freunde nicht vergessen', 'Keep in touch with friends'),
    durationDays: 30,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'checklist',
    proof: 'optional',
    tasks: T(
      ['1× Freunde treffen', '1× Familie anrufen', '1× jemanden einladen', '1× alten Kontakt anschreiben'],
      ['Meet friends 1×', 'Call family 1×', 'Invite someone over 1×', 'Message an old contact 1×'],
    ),
  },
  {
    id: 'calls',
    category: 'social',
    type: 'custom',
    name: L('Wieder Kontakt aufnehmen', 'Reach out again'),
    desc: L('Vier Anrufe in 28 Tagen. Jeder Anruf zählt 1.', 'Four calls in 28 days. Every call counts 1.'),
    title: L('Wieder Kontakt aufnehmen', 'Reach out again'),
    durationDays: 28,
    currency: '€',
    unit: L('Anrufe', 'calls'),
    target: '4',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T([], []),
  },
  {
    id: 'gratitude',
    category: 'social',
    type: 'points',
    name: L('30 Tage Dankbarkeit', '30 days of gratitude'),
    desc: L('Vier soziale Aufgaben am Tag, zusammen 100 Punkte.', 'Four social tasks a day, 100 points in total.'),
    title: L('30 Tage Dankbarkeit', '30 days of gratitude'),
    durationDays: 30,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(
      ['Jemandem danken', 'Ein Kompliment machen', 'Alten Kontakt anschreiben', 'Zeit mit Freunden verbringen'],
      ['Thank someone', 'Give a compliment', 'Message an old contact', 'Spend time with friends'],
    ),
  },

  // Digital Detox
  {
    id: 'social-pause',
    category: 'detox',
    type: 'custom',
    name: L('14 Tage Social-Media-Pause', '14-day social media break'),
    desc: L('Jeder Tag ohne Social Media zählt 1. Ziel 14 Tage.', 'Every day without social media counts 1. Target 14 days.'),
    title: L('14 Tage Social-Media-Pause', '14-day social media break'),
    durationDays: 14,
    currency: '€',
    unit: L('Tage', 'days'),
    target: '14',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T([], []),
  },
  {
    id: 'push-off',
    category: 'detox',
    type: 'custom',
    name: L('Push-Nachrichten aus', 'Push notifications off'),
    desc: L('Vier Regeln für weniger Unterbrechungen.', 'Four rules for fewer interruptions.'),
    title: L('Push-Nachrichten aus', 'Push notifications off'),
    durationDays: 30,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'checklist',
    proof: 'none',
    tasks: T(
      ['Push für 3 Apps aus', 'Nur 1× Nachrichten am Tag', 'Kein Handy beim Essen', '30 Min handyfrei vor dem Schlafen'],
      ['Turn off push for 3 apps', 'Check news once a day', 'No phone at meals', '30 min phone-free before bed'],
    ),
  },
  {
    id: 'evening',
    category: 'detox',
    type: 'points',
    name: L('Abendroutine ohne Handy', 'Evening routine without a phone'),
    desc: L('Vier Aufgaben für einen ruhigen Abend.', 'Four tasks for a calm evening.'),
    title: L('Abendroutine ohne Handy', 'Evening routine without a phone'),
    durationDays: 30,
    currency: '€',
    unit: L('', ''),
    target: '',
    higherWins: true,
    tracking: 'sum',
    proof: 'none',
    tasks: T(
      ['Handy 30 Min vor dem Bett weg', 'Buch statt Handy', 'Wecker statt Handy', 'Licht dimmen'],
      ['Phone away 30 min before bed', 'Book instead of phone', 'Use an alarm clock', 'Dim the lights'],
    ),
  },
  {
    id: 'screen-time',
    category: 'detox',
    type: 'custom',
    name: L('Bildschirmzeit senken', 'Cut screen time'),
    desc: L(
      'Bester Wert pro Tag. Weniger ist besser, Ziel unter 2 Stunden.',
      'Best value per day. Lower is better, target under 2 hours.',
    ),
    title: L('Bildschirmzeit senken', 'Cut screen time'),
    durationDays: 30,
    currency: '€',
    unit: L('Std.', 'hrs'),
    target: '2',
    higherWins: false,
    tracking: 'best',
    proof: 'optional',
    tasks: T([], []),
  },
];

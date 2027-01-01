import { addDays, isoAt, todayKey } from './date';
import { sumPoints } from './scoring';
import { Challenge, LocalText, Log, ReviewStatus, Side, TaskDef } from './types';

const L = (de: string, en: string): LocalText => ({ de, en });

function setReview(log: Log, status: ReviewStatus, by: Side): void {
  log.review = { status, by, at: isoAt(log.day, 22, 30) };
}

/** The other side reviews the entry, unless the id is listed as still pending. */
function seedReviews(
  logs: Log[],
  pendingIds: string[],
  disputedIds: string[],
  skipIds: string[] = [],
): void {
  for (const log of logs) {
    if (skipIds.includes(log.id) || pendingIds.includes(log.id)) continue;
    const reviewer: Side = log.side === 'me' ? 'rival' : 'me';
    setReview(log, disputedIds.includes(log.id) ? 'disputed' : 'confirmed', reviewer);
  }
}

function task(id: string, de: string, en: string, emoji?: string): TaskDef {
  return { id, title: L(de, en), emoji };
}

function makeLog(
  id: string,
  side: Side,
  day: string,
  hour: number,
  extra: Partial<Log> = {},
): Log {
  return { id, side, day, at: isoAt(day, hour, 15), ...extra };
}

/**
 * Builds the demo challenges relative to today so the prototype always
 * looks alive, no matter when it is opened.
 */
export function buildSeed(): { challenges: Challenge[]; selectedId: string } {
  const today = todayKey();
  const start = addDays(today, -20);
  const end = addDays(today, 345);
  const createdAt = isoAt(start, 9, 0);

  // 1) Points duel: daily tasks, 100 points per day.
  const pointTasks: TaskDef[] = [
    task('pt-1', '30 Min Sport', '30 min workout', '💪'),
    task('pt-2', 'Lernen', 'Study', '📚'),
    task('pt-3', 'Kein Zucker', 'No sugar', '🍬'),
    task('pt-4', 'Früh aufstehen', 'Wake up early', '🌅'),
  ];
  const pointsChallenge: Challenge = {
    id: 'seed-points',
    type: 'points',
    tracking: 'sum',
    proof: 'none',
    title: L('100 Punkte am Tag', '100 points a day'),
    rivalName: 'Max',
    code: 'PUNKT7',
    stake: L('Ein Essen', 'Dinner'),
    startDate: start,
    endDate: end,
    status: 'active',
    createdAt,
    tasks: pointTasks,
    unit: '',
    dailyPoints: 100,
    higherWins: true,
    logs: [],
  };
  const mePattern = [4, 3, 4, 2, 4, 4, 3, 4, 4, 3, 4, 2, 4, 4, 3, 4, 3, 4, 3, 4];
  const rivalPattern = [3, 4, 3, 4, 2, 3, 3, 2, 4, 4, 3, 4, 3, 2, 3, 4, 3, 4, 2, 3];
  const pointLogs: Log[] = [];
  let counter = 0;
  for (let d = 20; d >= 1; d--) {
    const day = addDays(today, -d);
    const idx = 20 - d;
    const meIds = pointTasks.slice(0, mePattern[idx]).map((t) => t.id);
    const rivalIds = pointTasks.slice(0, rivalPattern[idx]).map((t) => t.id);
    if (meIds.length > 0) {
      pointLogs.push(makeLog(`ptl-${++counter}`, 'me', day, 21, { taskIds: meIds }));
    }
    if (rivalIds.length > 0) {
      pointLogs.push(makeLog(`ptl-${++counter}`, 'rival', day, 20, { taskIds: rivalIds }));
    }
  }
  // Rival is already 2/4 done today, you are at 0/4.
  pointLogs.push(
    makeLog('ptl-today-rival', 'rival', today, 8, {
      taskIds: pointTasks.slice(0, 2).map((t) => t.id),
    }),
  );
  for (const l of pointLogs) l.points = sumPoints(pointsChallenge, l.taskIds);
  // One recent rival check-in is disputed by me; today's rival check-in is still open.
  seedReviews(pointLogs, ['ptl-today-rival'], [pointLogs.find((l) => l.side === 'rival' && l.day === addDays(today, -2))?.id ?? '']);
  // A few confirmed check-ins already carry reactions (disputed ones never do).
  const recentConfirmed = pointLogs
    .filter((l) => l.review?.status === 'confirmed')
    .slice(-4);
  if (recentConfirmed.length === 4) {
    recentConfirmed[0].reactions = { strong: 2 };
    recentConfirmed[1].reactions = { fire: 1, laugh: 1 };
    recentConfirmed[2].reactions = { fire: 2 };
    recentConfirmed[3].reactions = { laugh: 1 };
  }
  pointsChallenge.logs = pointLogs;

  // 2) Money race: side income only.
  const moneyMe: [number, number, string, string][] = [
    [19, 120, 'Website-Auftrag', 'Website job'],
    [12, 180, 'Verkauf auf eBay', 'eBay sale'],
    [5, 150, 'Nachhilfe', 'Tutoring'],
    [1, 90, 'Design-Auftrag', 'Design job'],
  ];
  const moneyRival: [number, number, string, string][] = [
    [19, 150, 'Grafik-Auftrag', 'Design job'],
    [12, 140, 'Flohmarkt', 'Flea market'],
    [5, 220, 'Beratung', 'Consulting'],
    [1, 160, 'Verkauf auf eBay', 'eBay sale'],
  ];
  const moneyLogs: Log[] = [];
  moneyMe.forEach(([ago, amount, de, en], i) => {
    moneyLogs.push(
      makeLog(`mnl-${i}`, 'me', addDays(today, -ago), 18, { amount, note: L(de, en) }),
    );
  });
  moneyRival.forEach(([ago, amount, de, en], i) => {
    moneyLogs.push(
      makeLog(`mnr-${i}`, 'rival', addDays(today, -ago), 19, { amount, note: L(de, en) }),
    );
  });
  // Latest entries are still pending; one rival income is disputed.
  seedReviews(moneyLogs, ['mnl-3', 'mnr-3'], ['mnr-2']);
  moneyLogs.find((l) => l.id === 'mnl-2')!.reactions = { fire: 1, strong: 2 };
  moneyLogs.find((l) => l.id === 'mnl-0')!.reactions = { fire: 2 };
  moneyLogs.find((l) => l.id === 'mnr-0')!.reactions = { strong: 1 };
  const moneyChallenge: Challenge = {
    id: 'seed-money',
    type: 'money',
    tracking: 'sum',
    proof: 'none',
    title: L('Nebenprojekt-Rennen', 'Side hustle race'),
    rivalName: 'Max',
    code: 'NEBEN4',
    stake: L('Ein Urlaub', 'Vacation'),
    startDate: start,
    endDate: end,
    status: 'active',
    createdAt,
    tasks: [],
    unit: '€',
    dailyPoints: 100,
    higherWins: true,
    logs: moneyLogs,
  };

  // 3) Savings goal: first to 10,000 €.
  const savingsLogs: Log[] = [];
  const savingsMe = [
    [19, 400],
    [12, 350],
    [5, 400],
  ];
  const savingsRival = [
    [19, 350],
    [12, 300],
    [5, 420],
  ];
  savingsMe.forEach(([ago, amount], i) => {
    savingsLogs.push(makeLog(`svl-${i}`, 'me', addDays(today, -ago), 17, { amount }));
  });
  savingsRival.forEach(([ago, amount], i) => {
    savingsLogs.push(makeLog(`svr-${i}`, 'rival', addDays(today, -ago), 18, { amount }));
  });
  seedReviews(savingsLogs, ['svr-2'], []);
  const savingsChallenge: Challenge = {
    id: 'seed-savings',
    type: 'savings',
    tracking: 'sum',
    proof: 'none',
    title: L('Erster bei 10.000 €', 'First to 10,000 €'),
    rivalName: 'Jonas',
    code: 'SPAR22',
    stake: L('Ein peinliches Video', 'An embarrassing video'),
    startDate: start,
    endDate: end,
    status: 'active',
    createdAt,
    tasks: [],
    unit: '€',
    dailyPoints: 100,
    target: 10000,
    higherWins: true,
    logs: savingsLogs,
  };

  // 4) Group custom sports goal: run 100 km with three players.
  const runLogs: Log[] = [];
  const runMe = [
    [18, 8],
    [15, 10],
    [11, 7],
    [8, 12],
    [4, 6],
  ];
  const runJonas = [
    [17, 10],
    [13, 8],
    [9, 9],
    [6, 11],
    [2, 4],
  ];
  const runMax = [
    [17, 9],
    [13, 11],
    [9, 10],
    [6, 7],
    [2, 9],
  ];
  runMe.forEach(([ago, amount], i) => {
    runLogs.push(makeLog(`rnl-${i}`, 'me', addDays(today, -ago), 7, { amount }));
  });
  runJonas.forEach(([ago, amount], i) => {
    runLogs.push(makeLog(`rnr-${i}`, 'rival', addDays(today, -ago), 8, { amount }));
  });
  runMax.forEach(([ago, amount], i) => {
    runLogs.push(makeLog(`rnm-${i}`, 'p-max', addDays(today, -ago), 8, { amount }));
  });
  // Jonas reviews your runs, you review Jonas and Max. Some entries are pending or disputed.
  seedReviews(runLogs, ['rnr-4', 'rnm-4'], ['rnl-1', 'rnm-3']);
  runLogs.find((l) => l.id === 'rnl-0')!.reactions = { fire: 1, strong: 2 };
  runLogs.find((l) => l.id === 'rnr-0')!.reactions = { fire: 2 };
  runLogs.find((l) => l.id === 'rnr-3')!.reactions = { strong: 1 };
  const runChallenge: Challenge = {
    id: 'seed-custom',
    type: 'custom',
    tracking: 'sum',
    proof: 'none',
    title: L('100 km laufen', 'Run 100 km'),
    rivalName: 'Jonas',
    rivals: [
      { id: 'rival', name: 'Jonas' },
      { id: 'p-max', name: 'Max' },
    ],
    code: 'LAUF66',
    stake: L('Ein Frühstück', 'Breakfast'),
    startDate: start,
    endDate: end,
    status: 'active',
    createdAt,
    tasks: [],
    unit: 'km',
    dailyPoints: 100,
    target: 100,
    higherWins: true,
    logs: runLogs,
  };

  // 5) Finished penalty duel from earlier this year.
  const ruleLate = L('Zu spät kommen', 'Being late');
  const ruleTraining = L('Training verpasst', 'Skipped workout');
  const ruleFastFood = L('Kein Fast Food', 'Fast food');
  const penaltyStart = addDays(today, -67);
  const penaltyEnd = addDays(today, -7);
  const penaltyRules: TaskDef[] = [
    { id: 'pr-1', title: ruleLate },
    { id: 'pr-2', title: ruleTraining },
    { id: 'pr-3', title: ruleFastFood },
  ];
  const penaltyLogs: Log[] = [
    makeLog('pnl-1', 'me', addDays(today, -40), 19, { amount: 5, note: ruleFastFood }),
    makeLog('pnl-2', 'me', addDays(today, -22), 19, { amount: 5, note: ruleTraining }),
    makeLog('pnr-1', 'rival', addDays(today, -55), 19, { amount: 5, note: ruleFastFood }),
    makeLog('pnr-2', 'rival', addDays(today, -44), 19, { amount: 5, note: ruleLate }),
    makeLog('pnr-3', 'rival', addDays(today, -30), 19, { amount: 5, note: ruleTraining }),
    makeLog('pnr-4', 'rival', addDays(today, -12), 19, { amount: 5, note: ruleFastFood }),
  ];
  seedReviews(penaltyLogs, [], []);
  const penaltyChallenge: Challenge = {
    id: 'seed-penalty',
    type: 'penalty',
    tracking: 'sum',
    proof: 'none',
    title: L('Strafen-Duell: Disziplin', 'Penalty duel: Discipline'),
    rivalName: 'Max',
    code: 'STRAF5',
    stake: L('Ein Essen', 'Dinner'),
    startDate: penaltyStart,
    endDate: penaltyEnd,
    status: 'finished',
    createdAt: isoAt(penaltyStart, 9, 0),
    finishedAt: isoAt(penaltyEnd, 21, 0),
    tasks: penaltyRules,
    unit: '€',
    dailyPoints: 100,
    higherWins: false,
    penaltyPerMiss: 5,
    logs: penaltyLogs,
  };

  return {
    challenges: [
      pointsChallenge,
      moneyChallenge,
      savingsChallenge,
      runChallenge,
      penaltyChallenge,
    ],
    selectedId: pointsChallenge.id,
  };
}

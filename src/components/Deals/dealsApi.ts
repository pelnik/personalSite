export type VoteReason = 'not_interested' | 'too_expensive' | 'bad_condition' | 'too_far' | 'have_one';
export type Vote = { value: 'up' | 'down'; reason: VoteReason | null };
export type PickedAs = 'top' | 'uncertain' | 'random';

export type Listing = {
  id: number;
  repostGroupId: number;
  source: string;
  // Old listings lose their title and link to save space.
  title: string | null;
  url: string | null;
  priceType: 'fixed' | 'bid';
  priceCents: number | null;
  shippingCents: number | null;
  valueCents: number | null;
  condition: 'new' | 'like_new' | 'good' | 'fair' | 'poor' | null;
  location: string | null;
  distanceMiles: number | null;
  auctionEndsAt: string | null;
  claudeNote: string | null;
  score: number | null;
  ignoredAt: string | null;
  // Whether the public page may show it; null leaves that to the default rule.
  public: boolean | null;
  vote: Vote | null;
};

export type Report = { id: number; createdAt: string; listings: (Listing & { pickedAs: PickedAs })[] };
export type ListingPage = { listings: Listing[]; total: number; page: number; pageSize: number };

export type TaskStatus = {
  task: string;
  source: string;
  lastRun: { finishedAt: string; pages: number | null; listings: number | null; problem: string | null } | null;
  lastProblem: { problem: string; startedAt: string } | null;
  quiet: boolean;
};
export type DealsStatus = { sources: string[]; tasks: TaskStatus[] };

export type Department = 'mens' | 'womens' | 'kids';
export type Priority = 'high' | 'normal' | 'paused';
export type InterestFields = {
  name: string;
  category: string;
  searchTerms: string[];
  sources: string[];
  // What the site itself calls the category to search in, by source.
  sourceCategories: Record<string, string>;
  maxPriceCents: number | null;
  maxDistanceMiles: number | null;
  sizes: string[];
  department: Department | null;
  priority: Priority;
};
export type Interest = InterestFields & {
  id: number;
  lastSearched: Record<string, string>;
  found: number;
  shown: number;
  liked: number;
};

export type RunResult = 'worked' | 'problem' | 'unfinished' | 'running';
export type CollectorRun = {
  id: string;
  task: string;
  startedAt: string;
  finishedAt: string | null;
  pages: number | null;
  listings: number | null;
  problem: string | null;
  result: RunResult;
};
export type VoteCount = { name: string | null; up: number; down: number };
// Days and weeks are dates such as "2026-12-21"; a week is named by its Monday.
export type DealsStats = {
  categories: string[];
  sources: string[];
  firstDay: string;
  days: string[];
  weeks: string[];
  unit: 'day' | 'week';
  tasks: string[];
  runDays: { task: string; day: string; result: RunResult }[];
  newByCategory: { bucket: string; name: string; count: number }[];
  newBySource: { bucket: string; name: string; count: number }[];
  newByInterest: { name: string | null; count: number }[];
  votesByWeek: VoteCount[];
  ignoredByWeek: { week: string; count: number }[];
  votesByCategory: VoteCount[];
  votesBySource: VoteCount[];
  votesByReason: (Omit<VoteCount, 'name'> & { name: VoteReason | null })[];
  votesByPick: { week: string; pickedAs: PickedAs; up: number; votes: number }[];
  accuracy: { day: string; claude: number | null; model: number | null }[];
};

// What anyone can see at /deal-finder. A chart without enough data is null.
export type Showcase = {
  votes: number;
  takeover: string | null;
  recent: (Pick<Listing, 'priceType' | 'priceCents' | 'valueCents' | 'score'> & {
    title: string; category: string | null; vote: Vote['value'];
  })[];
  funnel: { collected: number; opened: number; shown: number; liked: number } | null;
  learning: { weeks: string[]; votes: DealsStats['votesByPick'] } | null;
  likes: { name: string; up: number; down: number }[] | null;
  accuracy: DealsStats['accuracy'] | null;
};

async function request<T>(token: string | null, path: string, method = 'GET', body?: object): Promise<T> {
  let response: Response;
  let data;
  try {
    response = await fetch(`/api/deals${path}`, {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    data = await response.json();
  } catch {
    throw new Error("Couldn't reach the server. Try again.");
  }
  if (!response.ok) throw new Error(data.message || 'Something went wrong');
  return data;
}

export const errorMessage = (cause: unknown) => (cause instanceof Error ? cause.message : 'Something went wrong');

// The server runs in UTC, so it needs to know when this browser's day changes.
const getTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export const getTodaysReport = (token: string) =>
  request<{ report: Report | null }>(token, '/reports', 'POST', { onlyIfNewDay: true, timeZone: getTimeZone() });
export const buildReport = (token: string) =>
  request<{ report: Report | null }>(token, '/reports', 'POST', {});
export const searchListings = (token: string, query: URLSearchParams) =>
  request<ListingPage>(token, `/listings?${query}`);
export const getStatus = (token: string) => request<DealsStatus>(token, '/status');
export const getStats = (token: string, days: string) =>
  request<DealsStats>(token, `/stats?${new URLSearchParams({ days, timeZone: getTimeZone() })}`);
export const getRuns = (token: string, filter: { task: string; day: string } | null) =>
  request<{ runs: CollectorRun[] }>(token, filter ? `/runs?${new URLSearchParams({ ...filter, timeZone: getTimeZone() })}` : '/runs');
export const getInterests = (token: string) =>
  request<{ interests: Interest[]; categories: string[] }>(token, '/interests');
export const saveInterest = (token: string, id: number | null, fields: InterestFields) =>
  request<{ id: number }>(token, id ? `/interests/${id}` : '/interests', id ? 'PUT' : 'POST', fields);
export const deleteInterest = (token: string, id: number) => request(token, `/interests/${id}`, 'DELETE');
export const saveVote = (token: string, id: number, vote: Vote | null) =>
  request(token, `/listings/${id}/votes`, 'POST', vote ?? { value: 'cleared' });
export const saveIgnored = (token: string, id: number, ignored: boolean) =>
  request(token, `/listings/${id}/ignored`, 'PUT', { ignored });
export const savePublic = (token: string, id: number, isPublic: boolean | null) =>
  request(token, `/listings/${id}/public`, 'PUT', { public: isPublic });
export const getShowcase = () => request<{ showcase: Showcase | null }>(null, '/showcase');

export interface Holding {
  readonly id?: string | null;
  /** Percentage points of the original portfolio. */
  readonly weight: number;
  readonly cash?: boolean;
}
export interface Snapshot {
  /** YYYY-MM-DD */
  readonly date: string;
  readonly holdings: readonly Holding[];
}
export interface Coverage {
  covered: number;
  cash: number;
  unidentified: number;
  unreported: number;
  duplicates: number;
  securities: number;
}
export interface Comparison {
  date: string;
  overlap: number;
  left: Coverage;
  right: Coverage;
  shared: Array<{id: string; left: number; right: number; common: number}>;
}
export function compareHoldings(left: Snapshot, right: Snapshot): Comparison;
export interface FundCatalog {
  date: string;
  labels: string[];
  funds: Record<string, { name: string; accession: string; holdings: number[][] }>;
}
export interface Portfolio extends Comparison {
  positions: Array<{id: string; left: number; right: number; common: number; weight: number; amount: number}>;
  amount: number;
  shareA: number;
  topTen: number;
  sharedWeight: number;
  onlyLeft: number;
  onlyRight: number;
  excluded: number;
}
export function portfolioExposure(left: Snapshot, right: Snapshot, shareA?: number, amount?: number): Portfolio;
export function fundSnapshot(catalog: FundCatalog, ticker: string): Snapshot;
export function readHoldings(text: string, date: string): Snapshot & { identifier: string };

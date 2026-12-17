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

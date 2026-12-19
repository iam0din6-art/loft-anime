declare global {
  interface LeaderboardD1Statement {
    bind(...values: Array<string | number>): LeaderboardD1Statement;
    all<T = unknown>(): Promise<{ results?: T[] }>;
    first<T = unknown>(): Promise<T | null>;
    run(): Promise<{ meta: { changes: number } }>;
  }

  interface LeaderboardD1Database {
    prepare(query: string): LeaderboardD1Statement;
    batch(statements: LeaderboardD1Statement[]): Promise<unknown[]>;
  }

  interface CloudflareEnv {
    LEADERBOARD_DB?: LeaderboardD1Database;
  }
}

export {};

export interface CacheSetOptions {
  ttlSeconds: number;
  scopes?: readonly string[];
}

export type CacheConnectivityStatus = 'connected' | 'not_configured' | 'error';

export interface CachePort {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, options: CacheSetOptions): Promise<void>;
  delete(key: string): Promise<void>;
  invalidateScopes(scopes: readonly string[]): Promise<void>;
  checkConnectivity(): Promise<CacheConnectivityStatus>;
  close(): Promise<void>;
}

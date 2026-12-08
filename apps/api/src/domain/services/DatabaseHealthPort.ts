export type DatabaseConnectivity = 'connected' | 'not_configured' | 'error';

export interface DatabaseHealthPort {
  checkConnectivity(): Promise<DatabaseConnectivity>;
}

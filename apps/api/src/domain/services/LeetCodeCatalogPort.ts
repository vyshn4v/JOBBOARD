import type {
  LeetCodeCatalogBatch,
  LeetCodeCatalogProbe
} from '../entities/LeetCodeQuestion.js';

export interface LeetCodeCatalogPort {
  probeCatalog(): Promise<LeetCodeCatalogProbe>;
  fetchCatalogBatch(skip: number, limit: number): Promise<LeetCodeCatalogBatch>;
}

import type {
  LeetCodeDifficulty,
  LeetCodeTagDto,
  LeetCodeTrack
} from '@jobboard/shared';

export interface LeetCodeCatalogEntry {
  frontendQuestionId: string;
  title: string;
  titleSlug: string;
  difficulty: LeetCodeDifficulty;
  track: LeetCodeTrack;
  topicTags: LeetCodeTagDto[];
  acRate: number | null;
  isPaidOnly: boolean;
}

export interface LeetCodeCatalogProbe {
  totalNum: number;
  latestFrontendId: string | null;
}

export interface LeetCodeCatalogBatch {
  totalNum: number;
  items: LeetCodeCatalogEntry[];
}

import type { HackerNewsStory } from '../../../domain/entities/HackerNews.js';

export const HN_BASE_URL = 'https://news.ycombinator.com';
export const HN_NEWEST_URL = `${HN_BASE_URL}/newest`;

export function buildHackerNewsItemUrl(hnId: string): string {
  const safeId = encodeURIComponent(hnId);
  return `${HN_BASE_URL}/item?id=${safeId}`;
}

export function sanitizeHttpUrl(rawUrl: string, fallbackUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallbackUrl;
  } catch {
    return fallbackUrl;
  }
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatCommentsLabel(commentsCount: number | null): string | null {
  if (commentsCount === null) {
    return null;
  }
  if (commentsCount === 0) {
    return 'discuss';
  }
  return commentsCount === 1 ? '1 comment' : `${commentsCount} comments`;
}

function formatSubtextParts(story: HackerNewsStory, commentsUrl: string): {
  html: string;
  text: string;
} {
  const htmlParts: string[] = [];
  const textParts: string[] = [];
  const metaChunksHtml: string[] = [];
  const metaChunksText: string[] = [];

  if (story.points !== null) {
    const label = story.points === 1 ? '1 point' : `${story.points} points`;
    metaChunksHtml.push(escapeHtml(label));
    metaChunksText.push(label);
  }

  if (story.author) {
    const safeAuthor = escapeHtml(story.author);
    const authorUrl = `${HN_BASE_URL}/user?id=${encodeURIComponent(story.author)}`;
    metaChunksHtml.push(
      `by <a href="${escapeHtml(authorUrl)}" style="color:#828282;text-decoration:none;">${safeAuthor}</a>`
    );
    metaChunksText.push(`by ${story.author}`);
  }

  if (story.ageText) {
    const safeAge = escapeHtml(story.ageText);
    metaChunksHtml.push(
      `<a href="${escapeHtml(commentsUrl)}" style="color:#828282;text-decoration:none;">${safeAge}</a>`
    );
    metaChunksText.push(story.ageText);
  }

  if (metaChunksHtml.length > 0) {
    htmlParts.push(metaChunksHtml.join(' '));
    textParts.push(metaChunksText.join(' '));
  }

  const commentsLabel = formatCommentsLabel(story.commentsCount);
  if (commentsLabel !== null) {
    const commentsHtml = `<a href="${escapeHtml(commentsUrl)}" style="color:#828282;text-decoration:none;">${escapeHtml(commentsLabel)}</a>`;
    if (htmlParts.length > 0) {
      htmlParts.push(`| ${commentsHtml}`);
      textParts.push(`| ${commentsLabel}`);
    } else {
      htmlParts.push(commentsHtml);
      textParts.push(commentsLabel);
    }
  }

  return {
    html: htmlParts.join(' '),
    text: textParts.join(' ')
  };
}

export interface RenderedHackerNewsEmail {
  subject: string;
  html: string;
  text: string;
}

export interface HackerNewsEmailOptions {
  remainingCount?: number | undefined;
  portalUrl?: string | undefined;
}

export function renderHackerNewsEmail(
  stories: HackerNewsStory[],
  dateLabel: string,
  scope: 'new' | 'frontPage',
  options?: HackerNewsEmailOptions
): RenderedHackerNewsEmail {
  const countLabel = stories.length === 1 ? '1 story' : `${stories.length} stories`;
  const headingSuffix = scope === 'new' ? 'new' : 'newest';
  const subject = `Hacker News (${dateLabel}) - ${countLabel} (${headingSuffix})`;
  const remainingCount = Math.max(0, options?.remainingCount ?? 0);
  const hasPortalUrl = Boolean(options?.portalUrl);
  const portalUrl = sanitizeHttpUrl(options?.portalUrl ?? HN_NEWEST_URL, HN_NEWEST_URL);
  const safePortalUrl = escapeHtml(portalUrl);
  const moreStoriesLabel = remainingCount === 1 ? '1 more story' : `${remainingCount} more stories`;
  const moreCtaHtml =
    remainingCount > 0
      ? [
          '<tr>',
          '<td style="padding:4px 8px 8px 8px;text-align:center;">',
          `<a href="${safePortalUrl}" style="display:inline-block;padding:6px 14px;background-color:#ff6600;color:#ffffff;font-family:Verdana,Geneva,sans-serif;font-size:9pt;font-weight:bold;text-decoration:none;border-radius:3px;">View ${escapeHtml(moreStoriesLabel)} in JOBBOARD &rarr;</a>`,
          '</td>',
          '</tr>'
        ].join('\n')
      : '';
  const footerPortalHtml = hasPortalUrl
    ? ` &middot; <a href="${safePortalUrl}" style="color:#828282;text-decoration:underline;">Open in JOBBOARD</a>`
    : '';

  const storyRowsHtml = stories
    .map((story, index) => {
      const commentsUrl = buildHackerNewsItemUrl(story.hnId);
      const storyUrl = sanitizeHttpUrl(story.url, commentsUrl);
      const safeTitle = escapeHtml(story.title);
      const safeStoryUrl = escapeHtml(storyUrl);
      const displayRank = scope === 'frontPage' ? story.rank : index + 1;
      const domainHtml = story.domain
        ? ` <span style="font-family:Verdana,Geneva,sans-serif;font-size:8pt;color:#828282;">(<a href="${escapeHtml(`${HN_BASE_URL}/from?site=${encodeURIComponent(story.domain)}`)}" style="color:#828282;text-decoration:none;">${escapeHtml(story.domain)}</a>)</span>`
        : '';
      const subtext = formatSubtextParts(story, commentsUrl);

      return [
        '<tr>',
        `<td align="right" valign="top" style="font-family:Verdana,Geneva,sans-serif;font-size:10pt;color:#828282;padding-left:4px;padding-right:3px;white-space:nowrap;">${displayRank}.</td>`,
        '<td valign="top" style="font-family:Verdana,Geneva,sans-serif;font-size:8pt;color:#828282;padding-top:2px;padding-right:4px;">&#9650;</td>',
        `<td style="font-family:Verdana,Geneva,sans-serif;font-size:10pt;color:#000000;line-height:1.35;"><a href="${safeStoryUrl}" style="color:#000000;text-decoration:none;">${safeTitle}</a>${domainHtml}</td>`,
        '</tr>',
        '<tr>',
        '<td colspan="2"></td>',
        `<td style="font-family:Verdana,Geneva,sans-serif;font-size:7pt;color:#828282;padding-top:1px;">${subtext.html}</td>`,
        '</tr>',
        '<tr style="height:5px;"><td colspan="3"></td></tr>'
      ].join('');
    })
    .join('\n');

  const html = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeHtml(subject)}</title>`,
    '</head>',
    '<body style="margin:0;padding:8px 0;background-color:#ffffff;font-family:Verdana,Geneva,sans-serif;font-size:10pt;color:#828282;">',
    '<center>',
    '<table border="0" cellpadding="0" cellspacing="0" width="85%" bgcolor="#f6f6ef" style="max-width:960px;width:85%;background-color:#f6f6ef;border-collapse:collapse;">',
    '<tr>',
    '<td bgcolor="#ff6600" style="background-color:#ff6600;padding:2px;">',
    '<table border="0" cellpadding="0" cellspacing="0" width="100%" style="width:100%;border-collapse:collapse;">',
    '<tr>',
    '<td style="width:22px;padding-right:4px;">',
    `<a href="${HN_BASE_URL}" style="display:inline-block;width:18px;height:18px;line-height:18px;text-align:center;border:1px solid #ffffff;color:#ffffff;font-family:Verdana,Geneva,sans-serif;font-size:10pt;font-weight:bold;text-decoration:none;">Y</a>`,
    '</td>',
    '<td style="font-family:Verdana,Geneva,sans-serif;font-size:10pt;color:#222222;line-height:12pt;">',
    `<b><a href="${HN_BASE_URL}" style="color:#000000;text-decoration:none;margin-right:6px;">Hacker News</a></b>`,
    `<a href="${HN_NEWEST_URL}" style="color:#ffffff;text-decoration:none;">new</a> | `,
    `<a href="${HN_BASE_URL}/front" style="color:#000000;text-decoration:none;">past</a> | `,
    `<a href="${HN_BASE_URL}/newcomments" style="color:#000000;text-decoration:none;">comments</a> | `,
    `<a href="${HN_BASE_URL}/ask" style="color:#000000;text-decoration:none;">ask</a> | `,
    `<a href="${HN_BASE_URL}/show" style="color:#000000;text-decoration:none;">show</a> | `,
    `<a href="${HN_BASE_URL}/jobs" style="color:#000000;text-decoration:none;">jobs</a>`,
    '</td>',
    `<td align="right" style="font-family:Verdana,Geneva,sans-serif;font-size:8pt;color:#222222;padding-right:4px;white-space:nowrap;">${escapeHtml(dateLabel)} (${escapeHtml(countLabel)})</td>`,
    '</tr>',
    '</table>',
    '</td>',
    '</tr>',
    '<tr style="height:10px;"><td></td></tr>',
    '<tr>',
    '<td>',
    '<table border="0" cellpadding="0" cellspacing="0" width="100%" style="width:100%;border-collapse:collapse;">',
    storyRowsHtml,
    '</table>',
    '</td>',
    '</tr>',
    moreCtaHtml,
    '<tr style="height:10px;"><td></td></tr>',
    '<tr>',
    '<td style="padding:0 0 12px 0;">',
    '<table border="0" cellpadding="0" cellspacing="0" width="100%" style="width:100%;border-collapse:collapse;">',
    '<tr><td bgcolor="#ff6600" style="background-color:#ff6600;height:2px;font-size:0;line-height:0;">&nbsp;</td></tr>',
    '</table>',
    `<p style="margin:10px 0 0 0;text-align:center;font-family:Verdana,Geneva,sans-serif;font-size:8pt;color:#828282;">`,
    `Sent by JOBBOARD daily digest${footerPortalHtml} &middot; <a href="${HN_NEWEST_URL}" style="color:#828282;text-decoration:underline;">news.ycombinator.com/newest</a>`,
    '</p>',
    '</td>',
    '</tr>',
    '</table>',
    '</center>',
    '</body>',
    '</html>'
  ].join('\n');

  const textLines = [
    `Hacker News - ${dateLabel} (${countLabel}, ${headingSuffix})`,
    HN_NEWEST_URL,
    ''
  ];

  stories.forEach((story, index) => {
    const commentsUrl = buildHackerNewsItemUrl(story.hnId);
    const storyUrl = sanitizeHttpUrl(story.url, commentsUrl);
    const displayRank = scope === 'frontPage' ? story.rank : index + 1;
    const domainPart = story.domain ? ` (${story.domain})` : '';
    const subtext = formatSubtextParts(story, commentsUrl).text;
    textLines.push(`${displayRank}. ${story.title}${domainPart}`);
    textLines.push(`   ${storyUrl}`);
    if (subtext.length > 0) {
      textLines.push(`   ${subtext}`);
    }
    textLines.push(`   ${commentsUrl}`);
    textLines.push('');
  });

  if (remainingCount > 0) {
    textLines.push(`View ${moreStoriesLabel} in JOBBOARD: ${portalUrl}`);
  } else if (hasPortalUrl) {
    textLines.push(`Open in JOBBOARD: ${portalUrl}`);
  }

  return {
    subject,
    html,
    text: textLines.join('\n').trimEnd()
  };
}

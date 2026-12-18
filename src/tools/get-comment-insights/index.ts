import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import type { UnwatchedApi } from '../../api/contract.js';
import { CREDIT_PRICES } from '../pricing.js';
import { API_DOCS_NOTE, SPENDS_CREDITS } from '../shared/annotations.js';
import { getCommentInsightsHandler } from './handler.js';
import { getCommentInsightsInputSchema } from './schema.js';

export function registerGetCommentInsightsTool(server: McpServer, api: UnwatchedApi, _meta?: Tool['_meta']): void {
	server.registerTool('get_comment_insights', {
		title: 'Get comment insights',
		description:
			'Get an aggregate analysis of a YouTube video\'s comments: tone, intent and language shares, '
			+ 'most discussed moments, themes, questions, criticisms and top comments. '
			+ 'An existing cached analysis is returned for free (the GET is checked first). '
			+ 'Starting or refreshing a new analysis costs '
			+ `${CREDIT_PRICES.commentAnalysisPer100} credit per started 100 analysed comments (minimum 1): `
			+ 'up to 5 credits in standard mode (up to 500 comments) or up to 50 credits in extended mode (up to 5 000 comments). '
			+ 'A fresh paid analysis runs when none exists, when extended is requested and only a standard one is stored, or when it failed (cooldown permitting); a stored extended analysis also answers standard requests; it polls until ready or returns the running state.'
			+ ` ${API_DOCS_NOTE}`,
		inputSchema: getCommentInsightsInputSchema,
		annotations: { ...SPENDS_CREDITS, title: 'Get comment insights' },
		_meta,
	}, (input, extra) => getCommentInsightsHandler(input, api, { signal: extra.signal }));
}

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import type { UnwatchedApi } from '../../api/contract.js';
import { CREDIT_PRICES } from '../pricing.js';
import { API_DOCS_NOTE, SPENDS_CREDITS } from '../shared/annotations.js';
import { getVideoCommentsHandler } from './handler.js';
import { getVideoCommentsInputSchema } from './schema.js';

export function registerGetVideoCommentsTool(server: McpServer, api: UnwatchedApi, _meta?: Tool['_meta']): void {
	server.registerTool('get_video_comments', {
		title: 'Get YouTube comments',
		description:
			'Fetch YouTube comments for a video live from YouTube, not from stored data. '
			+ `Credits are reserved for the requested amount (${CREDIT_PRICES.commentsPer1000} credit per started 1 000 of limit; 1 credit per call for limit up to 1 000) `
			+ 'and the final charge is by delivered top-level comments; nothing is charged when no comments are returned. '
			+ 'Use it to read what viewers say; for aggregate sentiment, use the comment insights tool.'
			+ ` ${API_DOCS_NOTE}`,
		inputSchema: getVideoCommentsInputSchema,
		annotations: { ...SPENDS_CREDITS, title: 'Get YouTube comments' },
		_meta,
	}, (input) => getVideoCommentsHandler(input, api));
}

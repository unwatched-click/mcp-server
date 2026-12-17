import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import type { UnwatchedApi } from '../../api/contract.js';
import { READ_OWN } from '../shared/annotations.js';
import { searchArticlesHandler } from './handler.js';
import { searchArticlesInputSchema } from './schema.js';

export function registerSearchArticlesTool(server: McpServer, api: UnwatchedApi, _meta?: Tool['_meta']): void {
	server.registerTool('search_articles', {
		title: 'Search generated articles',
		description:
			'Search existing Unwatched articles by video title, category and language. Free. '
			+ 'Results show whether an article already exists for a video.',
		inputSchema: searchArticlesInputSchema,
		annotations: { ...READ_OWN, title: 'Search generated articles' },
		_meta,
	}, (input) => searchArticlesHandler(input, api));
}

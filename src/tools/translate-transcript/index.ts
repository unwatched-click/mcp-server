import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import type { UnwatchedApi } from '../../api/contract.js';
import { CREDIT_PRICES } from '../pricing.js';
import { API_DOCS_NOTE, SPENDS_CREDITS } from '../shared/annotations.js';
import { translateTranscriptHandler } from './handler.js';
import { translateTranscriptInputSchema } from './schema.js';

export function registerTranslateTranscriptTool(
	server: McpServer,
	api: UnwatchedApi,
	pollShutdownSignal?: AbortSignal,
	_meta?: Tool['_meta'],
): void {
	server.registerTool('translate_transcript', {
		title: 'Translate a transcript',
		description:
			'Translate a stored transcript into another language, keeping timestamps. '
			+ 'The result is the transcript itself, line by line. A summary in another language does not need this translation: '
			+ 'summaries are written in any language directly from the original transcript. '
			+ 'Works on transcripts already fetched as subtitles for sourceLang; '
			+ 'a transcript that was never fetched returns an error. '
			+ `Costs ${CREDIT_PRICES.translatePerHour} credits per hour of video with a 1-credit minimum. `
			+ 'Cached translations are free. Translation may take several minutes and reports progress.'
			+ ` ${API_DOCS_NOTE}`,
		inputSchema: translateTranscriptInputSchema,
		annotations: { ...SPENDS_CREDITS, title: 'Translate a transcript' },
		_meta,
	}, (input, extra) => translateTranscriptHandler(input, api, { ...extra, pollShutdownSignal }));
}

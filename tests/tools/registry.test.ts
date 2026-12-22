import { describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { VideoInfo } from '../../src/api/types.js';
import { createServer } from '../../src/server.js';
import { registerAllTools } from '../../src/tools/index.js';
import { createFakeApi } from './fake-api.js';

/** Minimal structural view of the JSON schema `tools/list` reports. */
interface JsonSchemaShape {
	properties?: Record<string, { type?: string; maxItems?: number; description?: string }>;
	required?: string[];
}

async function startServer() {
	const server = new McpServer({ name: 'unwatched-click-mcp', version: '0.1.0' });
	const api = createFakeApi();
	registerAllTools(server, api);
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
	await server.connect(serverTransport);
	const client = new Client({ name: 'registry-test-client', version: '0.0.0' });
	await client.connect(clientTransport);
	return { server, api, client };
}

const VIDEO_INFO_JSON = `{
  "videoId": "dQw4w9WgXcQ",
  "title": "Never Gonna Give You Up",
  "durationSeconds": 213,
  "thumbnailUrl": "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
  "publishedAt": "2009-10-25T06:57:33.000Z"
}`;

describe('registerAllTools', () => {
	it('exposes exactly the eleven Unwatched tools', async () => {
		const { server, client } = await startServer();

		const { tools } = await client.listTools();

		expect(tools.map(tool => tool.name)).toEqual([
			'get_video_subtitles',
			'list_subtitle_tracks',
			'get_video_info',
			'get_video_frame',
			'transcribe_video',
			'translate_transcript',
			'summarize_video',
			'search_articles',
			'get_video_comments',
			'get_comment_insights',
			'get_credit_balance',
		]);
		await client.close();
		await server.close();
	});

	it('gives every tool a title annotation that matches its title', async () => {
		const { server, client } = await startServer();

		const { tools } = await client.listTools();

		for (const tool of tools) {
			expect(tool.title, tool.name).toBeTruthy();
			expect(tool.annotations?.title, tool.name).toBe(tool.title);
			expect(typeof tool.annotations?.readOnlyHint, tool.name).toBe('boolean');
			expect(typeof tool.annotations?.destructiveHint, tool.name).toBe('boolean');
		}
		await client.close();
		await server.close();
	});

	it('keeps descriptions free of directions about other tools or the model', async () => {
		const { server, client } = await startServer();

		const { tools } = await client.listTools();
		const names = tools.map(tool => tool.name);

		for (const tool of tools) {
			const texts = [
				tool.description ?? '',
				...Object.values((tool.inputSchema as JsonSchemaShape).properties ?? {}).map(p => p.description ?? ''),
			];
			for (const text of texts) {
				for (const other of names) expect(text, tool.name).not.toContain(other);
				expect(text, tool.name).not.toMatch(/\b(ask the user|call this|try .* first|before calling)\b/i);
			}
		}
		await client.close();
		await server.close();
	});

	it('cites the Unwatched API docs in every open-world tool description', async () => {
		const { server, client } = await startServer();

		const { tools } = await client.listTools();

		for (const tool of tools.filter(t => t.annotations?.openWorldHint)) {
			expect(tool.description, tool.name).toContain('https://unwatched.click/en/api-docs');
		}
		await client.close();
		await server.close();
	});

	it('sends no server instructions', async () => {
		const server = createServer(createFakeApi());
		const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
		await server.connect(serverTransport);
		const client = new Client({ name: 'registry-test-client', version: '0.0.0' });
		await client.connect(clientTransport);

		expect(client.getInstructions()).toBeUndefined();
		await client.close();
		await server.close();
	});

	it('reports input schemas for the tools', async () => {
		const { server, client } = await startServer();

		const { tools } = await client.listTools();
		const byName = new Map(tools.map(tool => [tool.name, tool]));

		const subtitlesSchema = byName.get('get_video_subtitles')!.inputSchema as JsonSchemaShape;
		expect(Object.keys(subtitlesSchema.properties ?? {})).toEqual(['url', 'videoId', 'lang']);
		expect(subtitlesSchema.required).toBeUndefined();

		const frameSchema = byName.get('get_video_frame')!.inputSchema as JsonSchemaShape;
		expect(Object.keys(frameSchema.properties ?? {})).toEqual(['url', 'videoId', 'timestamps', 'width']);
		expect(frameSchema.required).toEqual(['timestamps']);
		expect(frameSchema.properties?.timestamps?.maxItems).toBe(5);

		const transcribeTool = byName.get('transcribe_video')!;
		expect(transcribeTool.description).toContain('no subtitles');
		expect(transcribeTool.description).toContain('20 credits per hour');
		expect(transcribeTool.description).toContain('not refunded');
		expect(transcribeTool.description).toContain('kind: "visual"');
		const transcribeSchema = transcribeTool.inputSchema as JsonSchemaShape;
		expect(Object.keys(transcribeSchema.properties ?? {})).toEqual(['url', 'videoId', 'lang']);
		expect(transcribeSchema.required).toBeUndefined();

		const translateTool = byName.get('translate_transcript')!;
		expect(translateTool.description).toContain('several minutes');
		expect(translateTool.description).toContain('progress');
		expect(translateTool.description).toContain('A summary in another language does not need this translation');
		const translateSchema = translateTool.inputSchema as JsonSchemaShape;
		expect(translateSchema.required).toEqual(['videoId', 'sourceLang', 'targetLang']);

		const summarizeTool = byName.get('summarize_video')!;
		expect(summarizeTool.description).toContain('several minutes');
		expect(summarizeTool.description).toContain('progress');
		expect(summarizeTool.description).toContain('a translated transcript is not needed');
		const summarizeSchema = summarizeTool.inputSchema as JsonSchemaShape;
		expect(summarizeSchema.required).toEqual(['lang']);
		expect(summarizeSchema.properties?.aiTranscript).toMatchObject({
			type: 'boolean',
			description: expect.stringContaining('non-refundable credits'),
		});

		const commentsTool = byName.get('get_video_comments')!;
		expect(commentsTool.description).toContain('1 credit per started 1 000');
		expect(commentsTool.description).toContain('Credits are reserved for the requested amount');
		expect(commentsTool.description).toContain('final charge is by delivered top-level comments');
		expect(commentsTool.description).toContain('nothing is charged when no comments are returned');
		const commentsSchema = commentsTool.inputSchema as JsonSchemaShape;
		expect(Object.keys(commentsSchema.properties ?? {})).toEqual(['video', 'sort', 'limit', 'replies', 'since', 'min_likes', 'contains']);
		expect(commentsSchema.required).toEqual(['video']);

		const insightsTool = byName.get('get_comment_insights')!;
		expect(insightsTool.description).toContain('returned for free');
		expect(insightsTool.description).toContain('up to 5 credits in standard mode');
		expect(insightsTool.description).toContain('up to 50 credits in extended mode');
		expect(insightsTool.description).toContain('when extended is requested and only a standard one is stored, or when it failed (cooldown permitting)');
		const insightsSchema = insightsTool.inputSchema as JsonSchemaShape;
		expect(Object.keys(insightsSchema.properties ?? {})).toEqual(['video', 'lang', 'mode', 'start_if_missing']);
		expect(insightsSchema.properties?.mode?.description).toContain('Defaults to "standard"');
		expect(insightsSchema.required).toEqual(['video']);

		const balanceSchema = byName.get('get_credit_balance')!.inputSchema as JsonSchemaShape;
		expect(balanceSchema.properties).toEqual({});
		await client.close();
		await server.close();
	});

	it('reports a title and explicit annotations for every tool without OAuth metadata', async () => {
		const { server, client } = await startServer();
		try {
			const { tools } = await client.listTools();
			expect(tools).toHaveLength(11);

			for (const tool of tools) {
				const spendsCredits = ['get_video_subtitles', 'get_video_frame', 'summarize_video', 'translate_transcript', 'transcribe_video', 'get_video_comments', 'get_comment_insights'].includes(tool.name);
				expect(tool.title).toMatch(/\S/);
				expect(tool.annotations).toEqual({
					title: tool.title,
					readOnlyHint: !spendsCredits,
					destructiveHint: spendsCredits,
					openWorldHint: !['search_articles', 'get_credit_balance'].includes(tool.name),
				});
				expect(tool._meta?.securitySchemes).toBeUndefined();
			}
		} finally {
			await client.close();
			await server.close();
		}
	});

	it('serves a tools/call end to end through the in-memory transport', async () => {
		const { server, api, client } = await startServer();
		api.getVideoInfo.mockResolvedValue({
			videoId: 'dQw4w9WgXcQ',
			title: 'Never Gonna Give You Up',
			durationSeconds: 213,
			thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg',
			publishedAt: '2009-10-25T06:57:33.000Z',
		} satisfies VideoInfo);

		const result = await client.callTool({ name: 'get_video_info', arguments: { videoId: 'dQw4w9WgXcQ' } });

		expect(api.getVideoInfo).toHaveBeenCalledWith('dQw4w9WgXcQ');
		expect(result.isError).toBeUndefined();
		expect(result.content).toEqual([{ type: 'text', text: VIDEO_INFO_JSON }]);
		await client.close();
		await server.close();
	});
});

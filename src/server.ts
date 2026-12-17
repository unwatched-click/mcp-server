import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import type { UnwatchedApi } from './api/contract.js';
import { registerAllTools } from './tools/index.js';
import { version } from './utils/version.js';

export function createServer(api: UnwatchedApi, pollShutdownSignal?: AbortSignal, toolMeta?: Tool['_meta']): McpServer {
	// No server `instructions`: directory policies forbid steering the model
	// outside tool descriptions.
	const server = new McpServer({ name: 'unwatched', version });
	registerAllTools(server, api, pollShutdownSignal, toolMeta);
	return server;
}

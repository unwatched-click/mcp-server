import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { UnwatchedApi } from '../../api/contract.js';
import type { Comment, CommentsResult } from '../../api/types.js';
import { guard } from '../shared/errors.js';
import { resolveVideoId } from '../shared/video-ref.js';
import type { GetVideoCommentsInput } from './schema.js';

export async function getVideoCommentsHandler(
	input: GetVideoCommentsInput,
	api: UnwatchedApi,
): Promise<CallToolResult> {
	return guard(async () => {
		const videoId = resolveVideoId({ url: input.video });
		const result = await api.getVideoComments(videoId, {
			sort: input.sort ?? 'top',
			limit: input.limit ?? 100,
			replies: input.replies ?? 'none',
			since: input.since,
			minLikes: input.min_likes,
			q: input.contains,
		});
		return {
			content: [{ type: 'text', text: formatComments(result) }],
			structuredContent: { ...result },
		};
	});
}

function formatComments(result: CommentsResult): string {
	const header = `Video: ${result.videoId}  ·  Source: ${result.source}  ·  Count: ${result.count}${result.partial ? ' (partial)' : ''}`;
	if (result.comments.length === 0) return `${header}\n\n(no comments)`;

	const topLevelIds = new Set(result.comments.filter(c => c.parentId === null).map(c => c.id));
	const repliesByParent = new Map<string, Comment[]>();
	for (const comment of result.comments) {
		if (comment.parentId === null) continue;
		const list = repliesByParent.get(comment.parentId) ?? [];
		list.push(comment);
		repliesByParent.set(comment.parentId, list);
	}

	const lines = [header];
	for (const comment of result.comments) {
		if (comment.parentId === null) {
			lines.push(commentLine(comment));
			for (const reply of repliesByParent.get(comment.id) ?? []) lines.push(`  ${commentLine(reply)}`);
		} else if (!topLevelIds.has(comment.parentId)) {
			lines.push(commentLine(comment));
		}
	}
	return lines.join('\n');
}

function commentLine(comment: Comment): string {
	const text = comment.text.replace(/\s+/g, ' ').trim();
	return `[${comment.likeCount}] ${comment.author}: ${text}`;
}

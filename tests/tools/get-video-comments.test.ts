import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/errors.js';
import type { CommentsResult } from '../../src/api/types.js';
import { getVideoCommentsHandler } from '../../src/tools/get-video-comments/handler.js';
import { createFakeApi } from './fake-api.js';

const VIDEO_ID = 'dQw4w9WgXcQ';

const commentsResult: CommentsResult = {
	videoId: VIDEO_ID,
	source: 'data-api',
	partial: false,
	fetchedAt: '2026-12-17T12:00:00.000Z',
	count: 2,
	comments: [
		{
			id: 'UgxCommentTop1',
			text: 'Never gonna give you up!',
			author: 'Alice',
			likeCount: 42,
			replyCount: 1,
			publishedAt: '2026-12-01T10:00:00.000Z',
			isPinned: false,
			authorIsUploader: false,
			parentId: null,
		},
		{
			id: 'UgxCommentReply1',
			text: 'Classic.',
			author: 'Bob',
			likeCount: 3,
			replyCount: 0,
			publishedAt: '2026-12-01T11:00:00.000Z',
			isPinned: null,
			authorIsUploader: false,
			parentId: 'UgxCommentTop1',
		},
	],
};

describe('get_video_comments handler', () => {
	it('resolves a URL, forwards defaults and formats comments with indented replies', async () => {
		const api = createFakeApi();
		api.getVideoComments.mockResolvedValue(commentsResult);

		const result = await getVideoCommentsHandler({ video: `https://youtu.be/${VIDEO_ID}` }, api);

		expect(api.getVideoComments).toHaveBeenCalledWith(VIDEO_ID, {
			sort: 'top',
			limit: 100,
			replies: 'none',
			since: undefined,
			minLikes: undefined,
			q: undefined,
		});
		expect(result.isError).toBeUndefined();
		expect(result.content).toEqual([{
			type: 'text',
			text: [
				'Video: dQw4w9WgXcQ  ·  Source: data-api  ·  Count: 2',
				'[42] Alice: Never gonna give you up!',
				'  [3] Bob: Classic.',
			].join('\n'),
		}]);
		expect(result.structuredContent).toEqual(commentsResult);
	});

	it('maps filters and collapses multi-line comment text to one line', async () => {
		const api = createFakeApi();
		api.getVideoComments.mockResolvedValue({
			...commentsResult,
			count: 1,
			comments: [{ ...commentsResult.comments[0], text: 'line one\n  line two' }],
		});

		const result = await getVideoCommentsHandler({
			video: VIDEO_ID,
			sort: 'newest',
			limit: 50,
			replies: 'top5',
			since: '2026-12-01',
			min_likes: 10,
			contains: 'never',
		}, api);

		expect(api.getVideoComments).toHaveBeenCalledWith(VIDEO_ID, {
			sort: 'newest',
			limit: 50,
			replies: 'top5',
			since: '2026-12-01',
			minLikes: 10,
			q: 'never',
		});
		expect(result.content).toEqual([{
			type: 'text',
			text: 'Video: dQw4w9WgXcQ  ·  Source: data-api  ·  Count: 1\n[42] Alice: line one line two',
		}]);
	});

	it('renders an empty partial result with header metadata', async () => {
		const api = createFakeApi();
		api.getVideoComments.mockResolvedValue({
			videoId: VIDEO_ID,
			source: 'yt-dlp',
			partial: true,
			fetchedAt: '2026-12-17T12:00:00.000Z',
			count: 0,
			comments: [],
		});

		const result = await getVideoCommentsHandler({ video: VIDEO_ID }, api);

		expect(result.content).toEqual([{
			type: 'text',
			text: 'Video: dQw4w9WgXcQ  ·  Source: yt-dlp  ·  Count: 0 (partial)\n\n(no comments)',
		}]);
		expect(result.structuredContent).toEqual({
			videoId: VIDEO_ID,
			source: 'yt-dlp',
			partial: true,
			fetchedAt: '2026-12-17T12:00:00.000Z',
			count: 0,
			comments: [],
		});
	});

	it('maps COMMENTS_DISABLED to clear guidance', async () => {
		const api = createFakeApi();
		api.getVideoComments.mockRejectedValue(new ApiError('COMMENTS_DISABLED', 'Comments are off', 409));

		const result = await getVideoCommentsHandler({ video: VIDEO_ID }, api);

		expect(result).toEqual({
			content: [{ type: 'text', text: 'Comments are turned off for this video, so they cannot be fetched or analyzed.' }],
			isError: true,
		});
	});

	it('maps INSUFFICIENT_CREDITS to the top-up URL', async () => {
		const api = createFakeApi();
		api.getVideoComments.mockRejectedValue(new ApiError('INSUFFICIENT_CREDITS', 'Insufficient credits', 402));

		const result = await getVideoCommentsHandler({ video: VIDEO_ID }, api);

		expect(result).toEqual({
			content: [{ type: 'text', text: 'Not enough Unwatched credits for this operation. See pricing at https://unwatched.click/en/pricing' }],
			isError: true,
		});
	});

	it('rejects an invalid video reference before calling the API', async () => {
		const api = createFakeApi();

		const result = await getVideoCommentsHandler({ video: 'not a url' }, api);

		expect(result.isError).toBe(true);
		expect(api.getVideoComments).not.toHaveBeenCalled();
	});
});

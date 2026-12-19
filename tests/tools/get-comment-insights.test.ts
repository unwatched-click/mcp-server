import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/errors.js';
import type { CommentAnalysis, CommentInsightsResult, CommentInsightsStarted } from '../../src/api/types.js';
import { getCommentInsightsHandler } from '../../src/tools/get-comment-insights/handler.js';
import { createFakeApi } from './fake-api.js';

const VIDEO_ID = 'dQw4w9WgXcQ';

function share(count: number, value: number, likes = 0, likeShare = value) {
	return { count, share: value, likes, likeShare };
}

const readyAnalysis: CommentAnalysis = {
	videoId: VIDEO_ID,
	videoTitle: 'Never Gonna Give You Up',
	videoDuration: 213,
	status: 'ready',
	mode: 'standard',
	sampleSize: 10,
	sourceCommentCount: 5230,
	firstAnalyzedAt: '2026-12-10T08:00:00.000Z',
	refreshedAt: '2026-12-17T08:00:00.000Z',
	nextRefreshAt: '2026-12-24T08:00:00.000Z',
	canRefresh: false,
	stats: {
		version: 2,
		sampleSize: 10,
		classified: 10,
		failed: 0,
		lowEffort: 0,
		duplicates: 0,
		tone: {
			positive: share(6, 0.6, 100, 0.8),
			negative: share(2, 0.2, 25, 0.25),
			neutral: share(2, 0.2, 15, 0.15),
			mixed: share(0, 0),
		},
		intent: {
			praise: share(7, 0.7),
			question: share(1, 0.1),
			criticism: share(1, 0.1),
			experience: share(1, 0.1),
		},
		languages: {},
	},
	moments: {
		bucketSec: 30,
		buckets: [],
		top: [
			{
				start: 30,
				end: 60,
				comments: 27,
				likes: 120,
				label: 'Praise for the chorus',
				examples: [],
			},
		],
	},
	topComments: {
		overall: [
			{
				id: 'UgxCommentTop1',
				text: 'The chorus still slaps.',
				author: 'Alice',
				likeCount: 42,
				replyCount: 1,
				publishedAt: '2026-12-01T10:00:00.000Z',
				isPinned: false,
				authorIsUploader: false,
				tone: 'positive',
				flags: ['praise'],
			},
			...Array.from({ length: 5 }, (_, index) => ({
				id: `UgxComment${index + 2}`,
				text: `Extra comment ${index + 2}`,
				author: `User ${index + 2}`,
				likeCount: 40 - index,
				replyCount: 0,
				publishedAt: '2026-12-01T10:00:00.000Z',
				isPinned: false,
				authorIsUploader: false,
				tone: 'positive' as const,
				flags: [],
			})),
		],
		byFlag: {},
	},
	apiDataExpired: false,
	insights: {
		version: 1,
		summary: 'Viewers overwhelmingly enjoy the song.',
		themes: [
			{
				title: 'Nostalgia',
				description: 'Many viewers recall the song from childhood.',
				share: 0.42,
				tone: 'positive',
				exampleCommentIds: ['UgxCommentTop1'],
			},
		],
		questions: [
			{
				question: 'When was the video released?',
				askedBy: 4,
				exampleCommentIds: ['UgxCommentTop1'],
			},
			{
				question: 'Which camera was used?',
				askedBy: 1,
				likes: 310,
				replies: 12,
				exampleCommentIds: ['UgxCommentTop1'],
			},
		],
		criticisms: [
			{
				point: 'The audio mix is quiet.',
				isCorrection: false,
				exampleCommentIds: [],
			},
			{
				point: 'The date in the intro is wrong.',
				isCorrection: true,
				raisedBy: 3,
				likes: 45,
				replies: 2,
				exampleCommentIds: [],
			},
		],
		moments: [{ start: 30, label: 'Praise for the chorus' }],
	},
	insightsPending: false,
	insightsUnavailable: false,
	progress: null,
	error: null,
};

const pendingInsightsAnalysis: CommentAnalysis = {
	...readyAnalysis,
	insights: null,
	insightsPending: true,
};

const runningAnalysis: CommentAnalysis = {
	...readyAnalysis,
	status: 'running',
	refreshedAt: null,
	stats: null,
	moments: null,
	topComments: null,
	insights: null,
	insightsPending: true,
	progress: { stage: 'collecting', done: 0, total: 2 },
};

describe('get_comment_insights handler', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('returns an existing analysis with shares, moments, insights, top 5 comments and dashboard URL', async () => {
		const api = createFakeApi();
		api.getCommentInsights.mockResolvedValue({ analysis: readyAnalysis } satisfies CommentInsightsResult);

		const result = await getCommentInsightsHandler({ video: `https://www.youtube.com/watch?v=${VIDEO_ID}`, lang: 'en' }, api);

		expect(api.getCommentInsights).toHaveBeenCalledWith(VIDEO_ID, 'en');
		expect(api.startCommentInsights).not.toHaveBeenCalled();
		expect(result.isError).toBeUndefined();
		const text = (result.content[0] as { type: 'text'; text: string }).text;
		expect(text).toContain('Analysis as of 2026-12-17T08:00:00.000Z, sample 10 of 5230');
		expect(text).toContain('Tone: positive 60% (likes-weighted 80%), negative 20%, neutral 20%');
		expect(text).toContain('Intent: praise 70%, question 10%, criticism 10%, experience 10%');
		expect(text).not.toContain('Target:');
		expect(text).not.toContain('Toxicity:');
		expect(text).toContain('- [00:30–01:00] Praise for the chorus (27 comments, 120 likes)');
		expect(text).toContain('Themes:');
		expect(text).toContain('- Nostalgia (42%, positive): Many viewers recall the song from childhood.');
		expect(text).toContain('Questions:');
		expect(text).toContain('- When was the video released? (asked by 4 comments)');
		expect(text).toContain('Criticisms:');
		expect(text).toContain('- Which camera was used? (asked by 1 comment, 310 likes, 12 replies)');
		expect(text).toContain('- The audio mix is quiet.\n');
		expect(text).toContain('- The date in the intro is wrong. (correction) (raised by 3 comments, 45 likes, 2 replies)');
		expect(text).toContain('[42] Alice: The chorus still slaps.');
		expect(text).not.toContain('Extra comment 6');
		expect(text).toContain(`Dashboard: https://articles.unwatched.click/en/comments/${VIDEO_ID}`);
		expect(result.structuredContent).toEqual(readyAnalysis);
	});

	it('starts an analysis on 404 and polls every pollAfterSeconds (at least 3s) until ready', async () => {
		vi.useFakeTimers();
		const api = createFakeApi();
		api.getCommentInsights
			.mockRejectedValueOnce(new ApiError('ANALYSIS_NOT_FOUND', 'No analysis yet', 404))
			.mockResolvedValueOnce({ analysis: runningAnalysis })
			.mockResolvedValueOnce({ analysis: readyAnalysis });
		api.startCommentInsights.mockResolvedValue({
			analysis: runningAnalysis,
			pollAfterSeconds: 1,
		} satisfies CommentInsightsStarted);

		const promise = getCommentInsightsHandler({ video: VIDEO_ID, lang: 'uk' }, api);
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(2_999);
		expect(api.getCommentInsights).toHaveBeenCalledTimes(1);
		expect(api.startCommentInsights).toHaveBeenCalledWith(VIDEO_ID, { lang: 'uk', mode: 'standard' });
		await vi.advanceTimersByTimeAsync(1);
		await vi.advanceTimersByTimeAsync(3_000);
		const result = await promise;

		expect(api.getCommentInsights).toHaveBeenCalledTimes(3);
		expect(api.getCommentInsights).toHaveBeenNthCalledWith(1, VIDEO_ID, 'uk');
		expect(result.isError).toBeUndefined();
		expect(result.structuredContent).toEqual(readyAnalysis);
		const text = (result.content[0] as { type: 'text'; text: string }).text;
		expect(text).toContain(`Dashboard: https://articles.unwatched.click/uk/comments/${VIDEO_ID}`);
	});

	it('returns the running state with a check-again-later note after 120s', async () => {
		vi.useFakeTimers();
		const api = createFakeApi();
		api.getCommentInsights
			.mockRejectedValueOnce(new ApiError('ANALYSIS_NOT_FOUND', 'No analysis yet', 404))
			.mockResolvedValue({ analysis: runningAnalysis });
		api.startCommentInsights.mockResolvedValue({
			analysis: runningAnalysis,
			pollAfterSeconds: 5,
		} satisfies CommentInsightsStarted);

		const promise = getCommentInsightsHandler({ video: VIDEO_ID }, api);
		await vi.advanceTimersByTimeAsync(120_000);
		const result = await promise;

		expect(result.isError).toBeUndefined();
		const text = (result.content[0] as { type: 'text'; text: string }).text;
		expect(text).toContain('Status: running');
		expect(text).toContain('Progress: collecting (0/2)');
		expect(text).toContain('check again later');
		expect(result.structuredContent).toEqual(runningAnalysis);
	});

	it('waits for pending insights on a ready analysis and returns them when they arrive', async () => {
		vi.useFakeTimers();
		const api = createFakeApi();
		api.getCommentInsights
			.mockResolvedValueOnce({ analysis: pendingInsightsAnalysis })
			.mockResolvedValueOnce({ analysis: pendingInsightsAnalysis })
			.mockResolvedValueOnce({ analysis: readyAnalysis });

		const promise = getCommentInsightsHandler({ video: VIDEO_ID, lang: 'uk' }, api);
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(3_000);
		expect(api.getCommentInsights).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(3_000);
		const result = await promise;

		expect(api.getCommentInsights).toHaveBeenCalledTimes(3);
		expect(api.getCommentInsights).toHaveBeenNthCalledWith(1, VIDEO_ID, 'uk');
		expect(result.isError).toBeUndefined();
		expect(result.structuredContent).toEqual(readyAnalysis);
		const text = (result.content[0] as { type: 'text'; text: string }).text;
		expect(text).toContain('Summary: Viewers overwhelmingly enjoy the song.');
		expect(text).toContain('Themes:');
		expect(text).not.toContain('still being generated');
	});

	it('returns the existing analysis with a pending-insights note after 45s', async () => {
		vi.useFakeTimers();
		const api = createFakeApi();
		api.getCommentInsights.mockResolvedValue({ analysis: pendingInsightsAnalysis });

		const promise = getCommentInsightsHandler({ video: VIDEO_ID, lang: 'uk' }, api);
		await vi.advanceTimersByTimeAsync(45_000);
		const result = await promise;

		expect(api.getCommentInsights).toHaveBeenCalledTimes(16);
		expect(result.isError).toBeUndefined();
		expect(result.structuredContent).toEqual(pendingInsightsAnalysis);
		const text = (result.content[0] as { type: 'text'; text: string }).text;
		expect(text).toContain('Tone: positive 60%');
		expect(text).toContain("The written summary for 'uk' is still being generated — call again in a minute.");
	});

	it('notes when the written summary is unavailable for the language', async () => {
		const api = createFakeApi();
		const unavailableAnalysis: CommentAnalysis = {
			...readyAnalysis,
			insights: null,
			insightsPending: false,
			insightsUnavailable: true,
		};
		api.getCommentInsights.mockResolvedValue({ analysis: unavailableAnalysis });

		const result = await getCommentInsightsHandler({ video: VIDEO_ID, lang: 'uk' }, api);

		expect(api.getCommentInsights).toHaveBeenCalledTimes(1);
		expect(result.isError).toBeUndefined();
		expect(result.structuredContent).toEqual(unavailableAnalysis);
		const text = (result.content[0] as { type: 'text'; text: string }).text;
		expect(text).toContain('No written summary is available for this language.');
		expect(text).not.toContain('still being generated');
	});

	it('passes mode extended in the POST body', async () => {
		const api = createFakeApi();
		api.getCommentInsights.mockRejectedValueOnce(new ApiError('ANALYSIS_NOT_FOUND', 'No analysis yet', 404));
		api.startCommentInsights.mockResolvedValue({
			analysis: readyAnalysis,
			pollAfterSeconds: 5,
		} satisfies CommentInsightsStarted);

		const result = await getCommentInsightsHandler({ video: VIDEO_ID, mode: 'extended' }, api);

		expect(api.startCommentInsights).toHaveBeenCalledWith(VIDEO_ID, { lang: 'en', mode: 'extended' });
		expect(result.isError).toBeUndefined();
	});

	it('starts a fresh analysis when the stored mode differs and canRefresh is true', async () => {
		const api = createFakeApi();
		const refreshableAnalysis: CommentAnalysis = { ...readyAnalysis, canRefresh: true };
		const extendedAnalysis: CommentAnalysis = { ...readyAnalysis, mode: 'extended', canRefresh: false };
		api.getCommentInsights.mockResolvedValueOnce({ analysis: refreshableAnalysis });
		api.startCommentInsights.mockResolvedValue({
			analysis: extendedAnalysis,
			pollAfterSeconds: 5,
		} satisfies CommentInsightsStarted);

		const result = await getCommentInsightsHandler({ video: VIDEO_ID, mode: 'extended' }, api);

		expect(api.startCommentInsights).toHaveBeenCalledWith(VIDEO_ID, { lang: 'en', mode: 'extended' });
		expect(result.isError).toBeUndefined();
		expect(result.structuredContent).toEqual(extendedAnalysis);
	});

	it('does not downgrade a stored extended analysis when standard is requested', async () => {
		const api = createFakeApi();
		const extendedReady: CommentAnalysis = { ...readyAnalysis, mode: 'extended', canRefresh: true };
		api.getCommentInsights.mockResolvedValueOnce({ analysis: extendedReady });

		const result = await getCommentInsightsHandler({ video: VIDEO_ID, mode: 'standard' }, api);

		expect(api.startCommentInsights).not.toHaveBeenCalled();
		expect(result.structuredContent).toEqual(extendedReady);
	});

	it('does not start paid work for a failed analysis when start_if_missing is false', async () => {
		const api = createFakeApi();
		const failedAnalysis: CommentAnalysis = { ...readyAnalysis, status: 'failed', canRefresh: true };
		api.getCommentInsights.mockResolvedValueOnce({ analysis: failedAnalysis });

		await getCommentInsightsHandler({ video: VIDEO_ID, start_if_missing: false }, api);

		expect(api.startCommentInsights).not.toHaveBeenCalled();
	});

	it('starts a fresh analysis when the stored analysis failed and canRefresh is true', async () => {
		const api = createFakeApi();
		const failedAnalysis: CommentAnalysis = {
			...readyAnalysis,
			status: 'failed',
			canRefresh: true,
			error: 'Analysis failed',
		};
		api.getCommentInsights.mockResolvedValueOnce({ analysis: failedAnalysis });
		api.startCommentInsights.mockResolvedValue({
			analysis: readyAnalysis,
			pollAfterSeconds: 5,
		} satisfies CommentInsightsStarted);

		const result = await getCommentInsightsHandler({ video: VIDEO_ID }, api);

		expect(api.startCommentInsights).toHaveBeenCalledWith(VIDEO_ID, { lang: 'en', mode: 'standard' });
		expect(result.isError).toBeUndefined();
		expect(result.structuredContent).toEqual(readyAnalysis);
	});

	it('returns the existing result with a cooldown note and does not start when canRefresh is false', async () => {
		const api = createFakeApi();
		api.getCommentInsights.mockResolvedValue({ analysis: readyAnalysis });

		const result = await getCommentInsightsHandler({ video: VIDEO_ID, mode: 'extended' }, api);

		expect(api.startCommentInsights).not.toHaveBeenCalled();
		expect(result.isError).toBeUndefined();
		expect(result.structuredContent).toEqual(readyAnalysis);
		const text = (result.content[0] as { type: 'text'; text: string }).text;
		expect(text).toContain(
			'A new extended analysis can be started after 2026-12-24T08:00:00.000Z; showing the existing standard result.',
		);
	});

	it('maps INSUFFICIENT_CREDITS to the top-up URL', async () => {
		const api = createFakeApi();
		api.getCommentInsights.mockRejectedValue(new ApiError('ANALYSIS_NOT_FOUND', 'No analysis yet', 404));
		api.startCommentInsights.mockRejectedValue(new ApiError('INSUFFICIENT_CREDITS', 'Insufficient credits', 402));

		const result = await getCommentInsightsHandler({ video: VIDEO_ID }, api);

		expect(result).toEqual({
			content: [{ type: 'text', text: 'Not enough Unwatched credits for this operation. See pricing at https://unwatched.click/en/pricing' }],
			isError: true,
		});
	});

	it('maps COOLDOWN to a message with nextRefreshAt and retry delay', async () => {
		const api = createFakeApi();
		api.getCommentInsights.mockRejectedValue(new ApiError('ANALYSIS_NOT_FOUND', 'No analysis yet', 404));
		api.startCommentInsights.mockRejectedValue(
			new ApiError('COOLDOWN', 'Cooldown active', 429, 3600, undefined, undefined, '2026-12-24T08:00:00.000Z'),
		);

		const result = await getCommentInsightsHandler({ video: VIDEO_ID }, api);

		expect(result).toEqual({
			content: [{
				type: 'text',
				text: 'Comment analysis for this video is on cooldown until 2026-12-24T08:00:00.000Z. Retry after 3600 seconds.',
			}],
			isError: true,
		});
	});

	it('maps INSUFFICIENT_COMMENTS and COMMENTS_DISABLED to clear messages', async () => {
		for (const [code, status, expected] of [
			['INSUFFICIENT_COMMENTS', 409, 'fewer than 20 comments'],
			['COMMENTS_DISABLED', 409, 'Comments are turned off'],
		] as const) {
			const api = createFakeApi();
			api.getCommentInsights.mockRejectedValue(new ApiError('ANALYSIS_NOT_FOUND', 'No analysis yet', 404));
			api.startCommentInsights.mockRejectedValue(new ApiError(code, 'backend message', status));

			const result = await getCommentInsightsHandler({ video: VIDEO_ID }, api);

			expect(result.isError).toBe(true);
			expect(result.content).toEqual([{ type: 'text', text: expect.stringContaining(expected) }]);
		}
	});

	it('does not start an analysis when start_if_missing is false', async () => {
		const api = createFakeApi();
		api.getCommentInsights.mockRejectedValue(new ApiError('ANALYSIS_NOT_FOUND', 'No analysis yet', 404));

		const result = await getCommentInsightsHandler({ video: VIDEO_ID, start_if_missing: false }, api);

		expect(api.startCommentInsights).not.toHaveBeenCalled();
		expect(result.isError).toBe(true);
		expect(result.content).toEqual([{
			type: 'text',
			text: 'No comment analysis exists for this video in the requested language yet. Set start_if_missing: true to start one.',
		}]);
	});
});

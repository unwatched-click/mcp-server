import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { UnwatchedApi } from '../../api/contract.js';
import { ApiError } from '../../api/errors.js';
import type { CommentAnalysis } from '../../api/types.js';
import { guard } from '../shared/errors.js';
import { stamp } from '../shared/format.js';
import { defaultSleep } from '../shared/jobs.js';
import { resolveVideoId } from '../shared/video-ref.js';
import type { GetCommentInsightsInput } from './schema.js';

export interface CommentInsightsWaitOptions {
	signal?: AbortSignal;
	sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
	maxWaitMs?: number;
	minPollMs?: number;
	now?: () => number;
}

interface ShareStat {
	count: number;
	share: number;
	likes: number;
	likeShare: number;
}

export async function getCommentInsightsHandler(
	input: GetCommentInsightsInput,
	api: UnwatchedApi,
	options?: CommentInsightsWaitOptions,
): Promise<CallToolResult> {
	return guard(async () => {
		const videoId = resolveVideoId({ url: input.video });
		const lang = input.lang ?? 'en';
		const mode = input.mode ?? 'standard';
		const startIfMissing = input.start_if_missing ?? true;
		const apiOpts = options?.signal ? { signal: options.signal } : undefined;

		const startAnalysis = async (): Promise<{ analysis: CommentAnalysis; timedOut: boolean }> => {
			const started = apiOpts
				? await api.startCommentInsights(videoId, { lang, mode }, apiOpts)
				: await api.startCommentInsights(videoId, { lang, mode });
			let startedAnalysis = started.analysis;
			if (startedAnalysis.status === 'running') {
				const suggestedMs = Number.isFinite(started.pollAfterSeconds) && started.pollAfterSeconds > 0
					? started.pollAfterSeconds * 1000
					: 5_000;
				const polled = await pollAnalysis(api, videoId, lang, startedAnalysis, {
					intervalMs: Math.max(suggestedMs, options?.minPollMs ?? 3_000),
					maxWaitMs: options?.maxWaitMs ?? 120_000,
					isDone: (current) => current.status !== 'running',
				}, options);
				startedAnalysis = polled.analysis;
				return { analysis: startedAnalysis, timedOut: polled.timedOut };
			}
			return { analysis: startedAnalysis, timedOut: false };
		};

		let analysis: CommentAnalysis;
		let timedOut = false;
		let cooldownNote: string | null = null;
		try {
			const response = apiOpts
				? await api.getCommentInsights(videoId, lang, apiOpts)
				: await api.getCommentInsights(videoId, lang);
			analysis = response.analysis;
			// Extended covers standard: only an upgrade to extended (or a failed run) starts paid work.
			const modeDiffers = mode === 'extended' && analysis.mode !== 'extended';
			const failed = analysis.status === 'failed';
			if (startIfMissing && (modeDiffers || failed)) {
				if (analysis.canRefresh) {
					const started = await startAnalysis();
					analysis = started.analysis;
					timedOut = started.timedOut;
				} else {
					cooldownNote = `A new ${mode} analysis can be started after ${analysis.nextRefreshAt}; showing the existing ${analysis.mode} result.`;
				}
			}
		} catch (err) {
			if (!(err instanceof ApiError) || err.code !== 'ANALYSIS_NOT_FOUND') throw err;
			if (!startIfMissing) throw err;
			const started = await startAnalysis();
			analysis = started.analysis;
			timedOut = started.timedOut;
		}

		if (analysis.status === 'ready' && analysis.insightsPending && !analysis.insights && !analysis.insightsUnavailable) {
			const polled = await pollAnalysis(api, videoId, lang, analysis, {
				intervalMs: options?.minPollMs ?? 3_000,
				maxWaitMs: 45_000,
				isDone: (current) =>
					!(current.status === 'ready' && current.insightsPending && !current.insights && !current.insightsUnavailable),
			}, options);
			analysis = polled.analysis;
		}

		const text = formatAnalysis(analysis, lang, videoId, timedOut)
			+ (cooldownNote ? `\n${cooldownNote}` : '');
		return {
			content: [{ type: 'text', text }],
			structuredContent: { ...analysis },
		};
	});
}

interface PollConfig {
	intervalMs: number;
	maxWaitMs: number;
	isDone: (analysis: CommentAnalysis) => boolean;
}

async function pollAnalysis(
	api: UnwatchedApi,
	videoId: string,
	lang: string,
	initial: CommentAnalysis,
	config: PollConfig,
	options?: CommentInsightsWaitOptions,
): Promise<{ analysis: CommentAnalysis; timedOut: boolean }> {
	const sleep = options?.sleep ?? defaultSleep;
	const now = options?.now ?? Date.now;
	const { intervalMs, maxWaitMs, isDone } = config;

	let current = initial;
	const startedAt = now();
	let sleptMs = 0;
	while (true) {
		const elapsed = Math.max(now() - startedAt, sleptMs);
		if (elapsed >= maxWaitMs) return { analysis: current, timedOut: true };
		const delay = Math.min(intervalMs, maxWaitMs - elapsed);
		sleptMs += delay;
		await sleep(delay, options?.signal);
		if (options?.signal?.aborted) throw createAbortError(options.signal.reason);
		const response = options?.signal
			? await api.getCommentInsights(videoId, lang, { signal: options.signal })
			: await api.getCommentInsights(videoId, lang);
		current = response.analysis;
		if (isDone(current)) return { analysis: current, timedOut: false };
	}
}

function formatAnalysis(analysis: CommentAnalysis, lang: string, videoId: string, timedOut: boolean): string {
	const lines: string[] = [];
	const sourceCount = analysis.sourceCommentCount === null ? 'unknown' : String(analysis.sourceCommentCount);
	lines.push(`Analysis as of ${analysis.refreshedAt ?? 'unknown'}, sample ${analysis.sampleSize} of ${sourceCount}`);

	if (analysis.status !== 'ready') {
		lines.push(`Status: ${analysis.status}${analysis.error ? ` — ${analysis.error}` : ''}`);
	}
	if (analysis.status === 'running' || timedOut) {
		if (analysis.progress) {
			lines.push(`Progress: ${analysis.progress.stage} (${analysis.progress.done}/${analysis.progress.total})`);
		}
		lines.push('Analysis is still running — check again later.');
	}

	if (analysis.insights?.summary) lines.push(`Summary: ${analysis.insights.summary}`);
	else if (analysis.insightsUnavailable) lines.push('No written summary is available for this language.');
	else if (analysis.status === 'ready' && analysis.insightsPending && !analysis.insights) {
		lines.push(`The written summary for '${lang}' is still being generated — call again in a minute.`);
	}

	if (analysis.stats) {
		lines.push(
			'',
			formatShares('Tone', analysis.stats.tone),
			formatShares('Intent', analysis.stats.intent),
		);
	}

	const moments = analysis.moments?.top ?? [];
	if (moments.length > 0) {
		lines.push('', 'Most discussed moments:');
		for (const moment of moments) {
			lines.push(
				`- [${stamp(moment.start)}–${stamp(moment.end)}] ${moment.label ?? 'Moment'} `
				+ `(${moment.comments} comments, ${moment.likes} likes)`,
			);
		}
	} else if (analysis.insights?.moments?.length) {
		lines.push('', 'Most discussed moments:');
		for (const moment of analysis.insights.moments) {
			lines.push(`- [${stamp(moment.start)}] ${moment.label}`);
		}
	}

	if (analysis.insights) {
		const { themes, questions, criticisms } = analysis.insights;
		if (themes.length > 0) {
			lines.push('', 'Themes:');
			for (const theme of themes) {
				lines.push(`- ${theme.title} (${Math.round(theme.share * 100)}%, ${theme.tone}): ${theme.description}`);
			}
		}
		if (questions.length > 0) {
			lines.push('', 'Questions:');
			for (const question of questions) {
				const stats = engagement(question.likes, question.replies, question.askedBy, 'asked by');
				lines.push(`- ${question.question}${stats}`);
			}
		}
		if (criticisms.length > 0) {
			lines.push('', 'Criticisms:');
			for (const criticism of criticisms) {
				const stats = engagement(criticism.likes, criticism.replies, criticism.raisedBy, 'raised by');
				lines.push(`- ${criticism.point}${criticism.isCorrection ? ' (correction)' : ''}${stats}`);
			}
		}
	}

	const topComments = analysis.topComments?.overall.slice(0, 5) ?? [];
	if (topComments.length > 0) {
		lines.push('', 'Top comments:');
		for (const comment of topComments) {
			lines.push(`[${comment.likeCount}] ${comment.author}: ${comment.text.replace(/\s+/g, ' ').trim()}`);
		}
	}

	lines.push(
		'',
		`Dashboard: https://articles.unwatched.click/${encodeURIComponent(lang)}/comments/${encodeURIComponent(videoId)}`,
	);
	return lines.join('\n');
}

function formatShares(label: string, distribution: Record<string, ShareStat>): string {
	const entries = Object.entries(distribution)
		.filter(([, stat]) => stat.count > 0 || stat.share > 0)
		.sort((a, b) => b[1].share - a[1].share);
	if (entries.length === 0) return `${label}: none`;
	const parts = entries.map(([key, stat]) => {
		const share = Math.round(stat.share * 100);
		const likeShare = Math.round(stat.likeShare * 100);
		const weighted = Math.abs(likeShare - share) >= 10 ? ` (likes-weighted ${likeShare}%)` : '';
		return `${key} ${share}%${weighted}`;
	});
	return `${label}: ${parts.join(', ')}`;
}

function createAbortError(reason?: unknown): Error {
	if (reason instanceof Error && reason.name === 'AbortError') return reason;
	const err = new Error(typeof reason === 'string' && reason ? reason : 'The operation was aborted');
	err.name = 'AbortError';
	return err;
}

/** " (asked by 4 comments, 120 likes, 8 replies)"; counts and engagement are absent on analyses stored before 2026-12-18. */
function engagement(likes: number | undefined, replies: number | undefined, count: number | undefined, verb: string): string {
	const parts: string[] = [];
	if (typeof count === 'number' && count > 0) parts.push(`${verb} ${count} comment${count === 1 ? '' : 's'}`);
	if (typeof likes === 'number') parts.push(`${likes} likes`);
	if (typeof replies === 'number') parts.push(`${replies} replies`);
	return parts.length > 0 ? ` (${parts.join(', ')})` : '';
}

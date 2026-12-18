import { z } from 'zod';

export const getVideoCommentsInputSchema = z.object({
	video: z.string().describe('YouTube video URL or 11-character video id.'),
	sort: z.enum(['top', 'newest']).optional().describe('Sort order. Defaults to "top".'),
	limit: z.number().int().min(1).max(1000).optional().describe('Max top-level comments to return, 1-1000. Defaults to 100.'),
	replies: z.enum(['none', 'top5']).optional().describe('Reply handling: "none" (default) or "top5" (up to 5 replies per thread).'),
	since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Only comments published on or after this date (YYYY-MM-DD, UTC).'),
	min_likes: z.number().int().min(0).optional().describe('Only comments with at least this many likes.'),
	contains: z.string().max(100).optional().describe('Filter comments containing this text (max 100 characters).'),
});

export type GetVideoCommentsInput = z.infer<typeof getVideoCommentsInputSchema>;

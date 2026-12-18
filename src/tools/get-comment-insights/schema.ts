import { z } from 'zod';

export const getCommentInsightsInputSchema = z.object({
	video: z.string().describe('YouTube video URL or 11-character video id.'),
	lang: z.string().optional().describe('Insights language code, e.g. "en". Defaults to "en".'),
	mode: z.enum(['standard', 'extended']).optional().describe('Analysis depth: "standard" samples up to 500 comments, "extended" up to 5 000. Defaults to "standard".'),
	start_if_missing: z.boolean().optional().describe('Start a comment analysis when none exists yet. Defaults to true; may spend up to 5 credits (standard) or 50 credits (extended).'),
});

export type GetCommentInsightsInput = z.infer<typeof getCommentInsightsInputSchema>;

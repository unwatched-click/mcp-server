import type { components, operations } from './generated/openapi.js';

type Schemas = components['schemas'];

/**
 * Wire types of the Unwatched public REST API (`/api/v1`), aliased from the
 * generated OpenAPI schema (`openapi/openapi.json`).
 */

export type ErrorCode = Schemas['ErrorCode'];

export type UsageInfo = Schemas['Usage'];

export type VideoInfo = Schemas['VideoInfo'];

export type Segment = Schemas['Segment'];

export type SubtitleTrack = Schemas['SubtitleTrack'];

/** Either a full YouTube URL or an 11-character video id must be set. */
export type VideoRef = Pick<Schemas['SubtitlesRequest'], 'url' | 'videoId'>;

export type SubtitlesResult = Schemas['SubtitlesResult'];

export type TracksResult = Schemas['TracksResponse'];

export type Frame = Schemas['Frame'];

export type FramesResult = Schemas['FramesResult'];

export type TranslateResult = Schemas['TranslateResult'];

// The API applies defaults when lang or aiTranscript are omitted on input.
export type TranscriptionRequest = VideoRef & Partial<Pick<Schemas['TranscriptionRequest'], 'lang'>>;

export type TranscriptionResult = Schemas['TranscriptionResult'];

export type SummaryRequest = VideoRef
	& Pick<Schemas['SummaryRequest'], 'lang' | 'length' | 'sourceLang'>
	& Partial<Pick<Schemas['SummaryRequest'], 'aiTranscript'>>;

export type SummaryArticle = Schemas['SummaryArticle'];

export type SummaryResult = Schemas['SummaryResult'];

export type ArticleSearchItem = Schemas['ArticleSearchItem'];

export type ArticleSearchResult = Schemas['ArticlesResponse'];

export type CreditSnapshot = Schemas['CreditSnapshot'];

export type ApiErrorBody = Schemas['ErrorResponse'];

export type ApiErrorDetails = ApiErrorBody['error']['details'];

export type SummaryJob = Schemas['SummaryJob'];

export type TranslationJob = Schemas['TranslationJob'];

export type TranscriptionJob = Schemas['TranscriptionJob'];

export type ApiJob = Schemas['ApiJob'];

export type ApiJobKind = ApiJob['kind'];

export type ApiJobStatus = ApiJob['status'];

export type ApiJobProgress = Schemas['JobProgress'];

export type ApiJobStage = ApiJobProgress['stage'];

export type Comment = Schemas['Comment'];

export type CommentsQuery = NonNullable<operations['getVideoComments']['parameters']['query']>;

export type CommentsResult = Schemas['CommentsResponse'];

export type CommentAnalysis = Schemas['CommentAnalysis'];

export type CommentInsightsResult = Schemas['CommentInsightsResponse'];

export type CommentInsightsStarted = Schemas['CommentInsightsStartedResponse'];

export type CommentInsightsRequest = Schemas['CommentInsightsRequest'];

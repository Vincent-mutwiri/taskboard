import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { formatErrorResponse, AuthenticationError } from '@/lib/utils/errors';
import { RoadmapGenerationService } from '@/lib/services/roadmap-generation.service';
import { isGeminiConfigured } from '@/lib/services/gemini-assistant.service';
import { GenerateRoadmapSchema } from '@/lib/schemas/roadmap.schema';

const generationService = new RoadmapGenerationService();

/**
 * POST /api/roadmaps/generate
 * Generate a new AI-powered roadmap from a feature description.
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) throw new AuthenticationError();

        await validateCsrfFromRequest(request);

        if (!isGeminiConfigured()) {
            return NextResponse.json(
                { error: 'AI roadmap generation is not configured. Please set GOOGLE_API_KEY or GEMINI_API_KEY.' },
                { status: 503 }
            );
        }

        const body = await request.json();
        const input = GenerateRoadmapSchema.parse(body);

        const roadmap = await generationService.generateRoadmap({
            featureDescription: input.featureDescription,
            userId: session.userId,
            title: input.title,
            additionalContext: input.additionalContext,
        });

        return NextResponse.json({ roadmap }, { status: 201 });
    } catch (error) {
        console.error('Error generating roadmap:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

import { UserRepository } from './repositories/user.repository';
import { ItemRepository } from './repositories/item.repository';
import { ProjectRepository } from './repositories/project.repository';
import { ResourceRepository } from './repositories/resource.repository';
import { NotificationRepository } from './repositories/notification.repository';
import { ActivityRepository } from './repositories/activity.repository';
import {
    AllowedUserRepository,
    DEFAULT_ALLOWED_EMAILS,
} from './repositories/allowed-user.repository';
import { ConversationRepository } from './repositories/conversation.repository';
import { ChatMessageRepository } from './repositories/chat-message.repository';
import { GamificationRepository } from './repositories/gamification.repository';
import { CommentRepository } from './repositories/comment.repository';
import { CommentNotificationDigestRepository } from './repositories/comment-notification-digest.repository';
import { PlatformSettingsRepository } from './repositories/platform-settings.repository';
import { DocRepository } from './repositories/doc.repository';
import { InvitationRepository } from './repositories/invitation.repository';
import { DeletionRequestRepository } from './repositories/deletion-request.repository';
import { RoadmapRepository } from './repositories/roadmap.repository';
import { DocAiProposalRepository } from './repositories/doc-ai-proposal.repository';
import { ChatService } from '../services/chat.service';
import { validateEnvironment } from '../utils/env';

let indexesInitialized = false;
let environmentValidated = false;

/**
 * Validate environment variables
 * This should be called before any other initialization
 */
export function initializeEnvironment(): void {
    if (environmentValidated) {
        return;
    }

    try {
        console.log('Validating environment variables...');
        validateEnvironment();
        environmentValidated = true;
        console.log('✓ Environment variables validated successfully');
    } catch (error) {
        console.error('Environment validation failed:');
        console.error(error instanceof Error ? error.message : error);
        throw error;
    }
}

/**
 * Initialize all database indexes
 * This should be called once during application startup
 */
export async function initializeIndexes(): Promise<void> {
    if (indexesInitialized) {
        console.log('Database indexes already initialized');
        return;
    }

    try {
        console.log('Initializing database indexes...');

        const userRepo = new UserRepository();
        const itemRepo = new ItemRepository();
        const projectRepo = new ProjectRepository();
        const resourceRepo = new ResourceRepository();
        const notificationRepo = new NotificationRepository();
        const activityRepo = new ActivityRepository();
        const allowedUserRepo = new AllowedUserRepository();
        const conversationRepo = new ConversationRepository();
        const chatMessageRepo = new ChatMessageRepository();
        const gamificationRepo = new GamificationRepository();
        const commentRepo = new CommentRepository();
        const commentDigestRepo = new CommentNotificationDigestRepository();
        const platformSettingsRepo = new PlatformSettingsRepository();
        const docRepo = new DocRepository();
        const invitationRepo = new InvitationRepository();
        const deletionRequestRepo = new DeletionRequestRepository();
        const roadmapRepo = new RoadmapRepository();
        const docAiProposalRepo = new DocAiProposalRepository();

        const indexJobs: Array<[string, () => Promise<void>]> = [
            ['users', () => userRepo.createIndexes()],
            ['items', () => itemRepo.createIndexes()],
            ['projects', () => projectRepo.createIndexes()],
            ['resources', () => resourceRepo.createIndexes()],
            ['notifications', () => notificationRepo.createIndexes()],
            ['activity', () => activityRepo.createIndexes()],
            ['allowed users', () => allowedUserRepo.createIndexes()],
            ['conversations', () => conversationRepo.createIndexes()],
            ['chat messages', () => chatMessageRepo.createIndexes()],
            ['gamification', () => gamificationRepo.createIndexes()],
            ['comments', () => commentRepo.createIndexes()],
            ['comment digests', () => commentDigestRepo.createIndexes()],
            ['platform settings', () => platformSettingsRepo.createIndexes()],
            ['docs', () => docRepo.createIndexes()],
            ['invitations', () => invitationRepo.createIndexes()],
            ['deletion requests', () => deletionRequestRepo.createIndexes()],
            ['roadmaps', () => roadmapRepo.createIndexes()],
            ['doc AI proposals', () => docAiProposalRepo.createIndexes()],
        ];
        // One collection's index conflict must not skip the seeding steps below.
        const results = await Promise.allSettled(indexJobs.map(([, run]) => run()));
        results.forEach((r, i) => {
            if (r.status === 'rejected') {
                const reason = r.reason instanceof Error ? r.reason.message : String(r.reason);
                console.warn(`[DB] Index setup for ${indexJobs[i][0]} failed: ${reason}`);
            }
        });

        try {
            const hashed = await docRepo.backfillContentHashes();
            if (hashed > 0) console.log(`[DB] Backfilled contentHash on ${hashed} docs`);
        } catch (e) {
            console.warn('[DB] Could not backfill doc content hashes:', e);
        }

        await allowedUserRepo.seedEmails(DEFAULT_ALLOWED_EMAILS);
        await userRepo.ensureSuspendedDefault();
        await userRepo.ensureRoleDefault();
        await platformSettingsRepo.ensureDefault();

        try {
            await new ChatService().ensureTeamConversation();
        } catch (e) {
            console.warn('[DB] Could not ensure team chat conversation:', e);
        }

        indexesInitialized = true;
        console.log('Database indexes initialized successfully');
    } catch (error) {
        // Rethrow so the caller can decide whether to warn or crash.
        throw error;
    }
}

/**
 * Check if indexes have been initialized
 */
export function areIndexesInitialized(): boolean {
    return indexesInitialized;
}

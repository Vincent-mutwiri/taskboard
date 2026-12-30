import { z } from 'zod';

export const CreateInvitationSchema = z.object({
    email: z.string().email('Enter a valid email address'),
    name: z.string().min(1, 'Name is required').max(120, 'Name must be less than 120 characters'),
});

export type CreateInvitationSchemaType = z.infer<typeof CreateInvitationSchema>;

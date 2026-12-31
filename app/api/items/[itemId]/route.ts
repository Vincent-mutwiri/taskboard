import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { ItemService } from '@/lib/services/item.service';
import { UpdateItemInput } from '@/lib/types/item.types';
import { formatErrorResponse, AuthenticationError, ValidationError, NotFoundError } from '@/lib/utils/errors';
import { validateCsrfFromRequest } from '@/lib/utils/csrf-middleware';
import { GamificationService } from '@/lib/services/gamification.service';

const itemService = new ItemService();
const gamificationService = new GamificationService();

/**
 * GET /api/items/[itemId]
 * Get a specific item by ID
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ itemId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        const { itemId } = await params;
        const item = await itemService.getItemById(itemId, session.userId);

        if (!item) {
            throw new NotFoundError('Item');
        }

        return NextResponse.json({ item });
    } catch (error) {
        console.error('Error fetching item:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * PATCH /api/items/[itemId]
 * Update a specific item
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ itemId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const { itemId } = await params;
        const contentType = request.headers.get('content-type') || '';

        let input: UpdateItemInput;
        let imageFiles: File[] = [];

        // Handle multipart form data for item images
        if (contentType.includes('multipart/form-data')) {
            const formData = await request.formData();

            // Extract item data
            const itemDataStr = formData.get('itemData') as string;
            if (!itemDataStr) {
                throw new ValidationError('Missing item data');
            }

            input = JSON.parse(itemDataStr);

            // Extract image files
            const images = formData.getAll('images');
            imageFiles = images.filter((file): file is File => file instanceof File);
        } else {
            // Handle JSON data
            input = await request.json();
        }

        const item = await itemService.updateItem(itemId, input, session.userId);

        console.log('Item updated:', { 
            itemId, 
            newProjectId: input.projectId,
            updatedItemProjectId: item.projectId 
        });

        if (input.status === 'done') {
            gamificationService.awardPoints(session.userId, 'item_completed');
        }

        // Handle image uploads for tasks/bugs if present
        if (imageFiles.length > 0) {
            const { UploadService } = await import('@/lib/services/upload.service');
            const { ItemRepository } = await import('@/lib/db/repositories/item.repository');

            const uploadService = new UploadService();
            const itemRepository = new ItemRepository();

            for (const imageFile of imageFiles) {
                const imageUrl = await uploadService.uploadItemImage(imageFile, item._id);
                await itemRepository.addImage(item._id, imageUrl);
            }

            // Refresh item to get updated images
            const updatedItem = await itemService.getItemById(itemId, session.userId);
            if (updatedItem) {
                return NextResponse.json({ item: updatedItem });
            }
        }

        return NextResponse.json({ item });
    } catch (error) {
        console.error('Error updating item:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

/**
 * DELETE /api/items/[itemId]
 * Delete a specific item
 */
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ itemId: string }> }
) {
    try {
        const session = await getSession();
        if (!session.isAuthenticated) {
            throw new AuthenticationError();
        }

        await validateCsrfFromRequest(request);

        const { itemId } = await params;
        await itemService.deleteItem(itemId, session.userId);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting item:', error);
        const { status, body } = formatErrorResponse(error);
        return NextResponse.json(body, { status });
    }
}

'use client';

import { useState } from 'react';

export type ContentType = 'document' | 'image' | 'video' | 'file' | 'folder' | 'subfolder';

interface ContentTypeOption {
    type: ContentType;
    icon: string;
    label: string;
    description: string;
    accepts?: string;
}

interface ContentTypeSelectorProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (type: ContentType) => void;
    depth: number; // 0 = root, 1 = folder, 2+ = subfolder
}

export function ContentTypeSelector({ isOpen, onClose, onSelect, depth }: ContentTypeSelectorProps) {
    if (!isOpen) return null;

    // Define available content types based on depth
    const getAvailableTypes = (): ContentTypeOption[] => {
        const baseTypes: ContentTypeOption[] = [
            {
                type: 'document',
                icon: 'description',
                label: 'Document',
                description: 'Markdown doc with rich editor',
                accepts: '.md, .txt, .pdf, .docx'
            },
            {
                type: 'image',
                icon: 'image',
                label: 'Image',
                description: 'Photo, diagram, or screenshot',
                accepts: '.jpg, .jpeg, .png, .gif, .svg, .webp'
            },
            {
                type: 'video',
                icon: 'video_library',
                label: 'Video',
                description: 'Video file or recording',
                accepts: '.mp4, .webm, .mov, .avi'
            },
            {
                type: 'file',
                icon: 'attach_file',
                label: 'File',
                description: 'Any file type (PDF, ZIP, etc.)',
                accepts: '*'
            },
        ];

        // Root level (depth 0): can add folders and subfolders
        if (depth === 0) {
            return [
                {
                    type: 'folder',
                    icon: 'folder',
                    label: 'Folder',
                    description: 'Organize content in sections',
                },
                ...baseTypes
            ];
        }

        // First level (depth 1): can add subfolders and content
        if (depth === 1) {
            return [
                {
                    type: 'subfolder',
                    icon: 'folder_open',
                    label: 'Sub-folder',
                    description: 'Group related content',
                },
                ...baseTypes
            ];
        }

        // Deeper levels (depth 2+): only content, no folders
        return baseTypes;
    };

    const availableTypes = getAvailableTypes();

    return (
        <div 
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: 'rgba(0, 0, 0, 0.6)' }}
            onClick={onClose}
        >
            <div
                className="w-full max-w-2xl rounded-lg border shadow-xl"
                style={{
                    background: 'var(--oil-lowest)',
                    borderColor: 'var(--gb-1)',
                    boxShadow: 'var(--g-shadow-3)'
                }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div 
                    className="flex items-center justify-between border-b px-6 py-4"
                    style={{ borderColor: 'var(--gb-1)' }}
                >
                    <div>
                        <h2 className="text-lg font-bold" style={{ color: 'var(--g-on-surface)' }}>
                            Add New Item
                        </h2>
                        <p className="mt-0.5 text-sm" style={{ color: 'var(--g-on-surface-variant)' }}>
                            Choose the type of content you want to add
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="hover:opacity-70"
                        style={{ color: 'var(--g-on-surface-variant)' }}
                    >
                        <span className="material-symbols-outlined text-[24px]">close</span>
                    </button>
                </div>

                {/* Content Types Grid */}
                <div className="grid gap-3 p-6 sm:grid-cols-2">
                    {availableTypes.map((option) => (
                        <button
                            key={option.type}
                            type="button"
                            onClick={() => {
                                onSelect(option.type);
                                onClose();
                            }}
                            className="group flex gap-4 rounded-lg border p-4 text-left transition-all hover:scale-[1.02]"
                            style={{
                                background: 'var(--oil-low)',
                                borderColor: 'var(--gb-1)',
                                boxShadow: 'var(--g-shadow-1)'
                            }}
                        >
                            {/* Icon */}
                            <div 
                                className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg"
                                style={{ 
                                    background: 'var(--oil-mid)',
                                    color: 'var(--g-accent)'
                                }}
                            >
                                <span className="material-symbols-outlined text-[28px]">
                                    {option.icon}
                                </span>
                            </div>

                            {/* Text */}
                            <div className="flex-1 min-w-0">
                                <h3 
                                    className="font-semibold group-hover:underline"
                                    style={{ color: 'var(--g-on-surface)' }}
                                >
                                    {option.label}
                                </h3>
                                <p 
                                    className="mt-0.5 text-sm"
                                    style={{ color: 'var(--g-on-surface-variant)' }}
                                >
                                    {option.description}
                                </p>
                                {option.accepts && (
                                    <p 
                                        className="mt-1 font-mono text-xs"
                                        style={{ color: 'var(--g-on-surface-variant)', opacity: 0.7 }}
                                    >
                                        {option.accepts}
                                    </p>
                                )}
                            </div>

                            {/* Arrow */}
                            <span 
                                className="material-symbols-outlined flex-shrink-0 self-center text-[20px] opacity-0 transition-opacity group-hover:opacity-100"
                                style={{ color: 'var(--g-accent)' }}
                            >
                                arrow_forward
                            </span>
                        </button>
                    ))}
                </div>

                {/* Footer */}
                <div 
                    className="border-t px-6 py-3"
                    style={{ 
                        borderColor: 'var(--gb-1)',
                        background: 'var(--oil-low)'
                    }}
                >
                    <p className="text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                        {depth === 0 && '💡 Folders can contain sub-folders and files'}
                        {depth === 1 && '💡 Sub-folders can only contain files (no nesting)'}
                        {depth >= 2 && '💡 You can only add files at this level'}
                    </p>
                </div>
            </div>
        </div>
    );
}

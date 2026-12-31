'use client';

import { useState, FormEvent, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { Project } from '@/lib/types/project.types';
import { CreateProjectSchema, UpdateProjectSchema } from '@/lib/schemas/project.schema';
import { z } from 'zod';
import TagInput from '@/components/ui/TagInput';
import { useToast } from '@/components/providers/ToastProvider';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';

export interface ProjectFormProps {
    initialData?: Project;
    parentProjectId?: string;
    onSuccess?: (project: Project) => void;
    onCancel?: () => void;
}

interface FormData {
    name: string;
    description: string;
    tags: string[];
    imageUrl: string;
    imageFile: File | null;
}

export function ProjectForm({ initialData, parentProjectId, onSuccess, onCancel }: ProjectFormProps) {
    const router = useRouter();
    const toast = useToast();
    const queryClient = useQueryClient();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [allTags, setAllTags] = useState<string[]>([]);

    const [formData, setFormData] = useState<FormData>({
        name: initialData?.name || '',
        description: initialData?.description || '',
        tags: initialData?.tags || [],
        imageUrl: initialData?.imageUrl || '',
        imageFile: null,
    });

    useEffect(() => {
        const fetchTags = async () => {
            try {
                const response = await fetch('/api/projects');
                if (response.ok) {
                    const { projects } = await response.json();
                    const tags = new Set<string>();
                    projects.forEach((p: Project) => p.tags?.forEach(tag => tags.add(tag)));
                    setAllTags(Array.from(tags));
                }
            } catch (error) {
                console.error('Failed to fetch tags:', error);
            }
        };
        fetchTags();
    }, []);

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            if (file.size > 5 * 1024 * 1024) {
                setErrors(prev => ({ ...prev, image: 'Image must be less than 5MB' }));
                return;
            }
            setFormData(prev => ({ ...prev, imageFile: file }));
            if (errors.image) {
                setErrors(prev => {
                    const newErrors = { ...prev };
                    delete newErrors.image;
                    return newErrors;
                });
            }
        }
    };

    const handleRemoveImage = () => {
        setFormData(prev => ({ ...prev, imageFile: null, imageUrl: '' }));
    };

    const handleInputChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));

        // Clear error for this field
        if (errors[name]) {
            setErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[name];
                return newErrors;
            });
        }
    };

    const validateForm = (): boolean => {
        try {
            const schema = initialData ? UpdateProjectSchema : CreateProjectSchema;

            const dataToValidate = {
                name: formData.name,
                description: formData.description,
                tags: formData.tags,
            };

            schema.parse(dataToValidate);
            setErrors({});
            return true;
        } catch (error) {
            if (error instanceof z.ZodError) {
                const newErrors: Record<string, string> = {};
                error.issues.forEach(err => {
                    if (err.path[0]) {
                        newErrors[err.path[0].toString()] = err.message;
                    }
                });
                setErrors(newErrors);
            }
            return false;
        }
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();

        if (!validateForm()) {
            return;
        }

        setIsSubmitting(true);

        try {
            let imageUrl = formData.imageUrl;

            // Upload image if new file selected
            if (formData.imageFile) {
                const uploadFormData = new FormData();
                uploadFormData.append('image', formData.imageFile);

                const uploadResponse = await fetchWithCsrf('/api/upload/project-image', {
                    method: 'POST',
                    body: uploadFormData,
                });

                if (!uploadResponse.ok) {
                    throw new Error('Failed to upload image');
                }

                const { imageUrl: uploadedUrl } = await uploadResponse.json();
                imageUrl = uploadedUrl;
            }

            const projectData = {
                name: formData.name,
                description: formData.description,
                tags: formData.tags,
                imageUrl: imageUrl || undefined,
                parentProjectId: parentProjectId || undefined,
            };

            const url = initialData ? `/api/projects/${initialData._id}` : '/api/projects';
            const method = initialData ? 'PATCH' : 'POST';

            const response = await fetchWithCsrf(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(projectData),
            });

            if (!response.ok) {
                const errorData = await response.json();

                // Handle validation errors from API
                if (errorData.error?.details && Array.isArray(errorData.error.details)) {
                    const apiErrors: Record<string, string> = {};
                    errorData.error.details.forEach((err: any) => {
                        if (err.path && err.path[0]) {
                            apiErrors[err.path[0]] = err.message;
                        }
                    });
                    setErrors(apiErrors);
                    return;
                }

                throw new Error(errorData.error?.message || errorData.error || 'Failed to save project');
            }

            const { project } = await response.json();
            toast(initialData ? 'Project updated successfully' : 'Project created successfully', 'success');
            notifyGamificationChanged();
            await queryClient.invalidateQueries({ queryKey: ['projects'] });

            if (onSuccess) {
                onSuccess(project);
            } else {
                // If creating a subproject, go to parent project page
                if (parentProjectId) {
                    router.push(`/projects/${parentProjectId}`);
                } else {
                    router.push('/projects');
                }
                router.refresh();
            }
        } catch (error) {
            console.error('Error saving project:', error);
            toast(error instanceof Error ? error.message : 'Failed to save project', 'error');
            setErrors({
                submit: error instanceof Error ? error.message : 'Failed to save project. Please try again.',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Name */}
            <div>
                <label htmlFor="name" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Project Name <span className="text-red-500">*</span>
                </label>
                <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    className={`w-full rounded-md border bg-white px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-500 ${errors.name ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                        }`}
                    placeholder="Enter project name"
                />
                {errors.name && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.name}</p>
                )}
            </div>

            {/* Description */}
            <div>
                <label htmlFor="description" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Description <span className="text-red-500">*</span>
                </label>
                <textarea
                    id="description"
                    name="description"
                    value={formData.description}
                    onChange={handleInputChange}
                    rows={4}
                    className={`w-full rounded-md border bg-white px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-500 ${errors.description ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                        }`}
                    placeholder="Describe the project"
                />
                {errors.description && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.description}</p>
                )}
            </div>

            {/* Image Upload */}
            <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Project Image (Optional)
                </label>
                {(formData.imageUrl || formData.imageFile) ? (
                    <div className="relative w-full h-48 rounded-lg overflow-hidden border border-gray-300 dark:border-gray-600">
                        <img
                            src={formData.imageFile ? URL.createObjectURL(formData.imageFile) : formData.imageUrl}
                            alt="Project preview"
                            className="w-full h-full object-cover"
                        />
                        <button
                            type="button"
                            onClick={handleRemoveImage}
                            className="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                ) : (
                    <div className="flex items-center justify-center w-full">
                        <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-700">
                            <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                <svg className="w-10 h-10 mb-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                                </svg>
                                <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">
                                    <span className="font-semibold">Click to upload</span> or drag and drop
                                </p>
                                <p className="text-xs text-gray-500 dark:text-gray-400">PNG, JPG or WEBP (MAX. 5MB)</p>
                            </div>
                            <input
                                type="file"
                                className="hidden"
                                accept="image/png,image/jpeg,image/jpg,image/webp"
                                onChange={handleImageChange}
                            />
                        </label>
                    </div>
                )}
                {errors.image && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.image}</p>
                )}
            </div>

            {/* Tags */}
            <div>
                <label htmlFor="tags" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Tags
                </label>
                <TagInput
                    value={formData.tags}
                    onChange={(tags) => setFormData(prev => ({ ...prev, tags }))}
                    suggestions={allTags}
                    placeholder="Add tags..."
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Select existing tags or create new ones</p>
            </div>

            {/* Submit Error */}
            {errors.submit && (
                <div className="rounded-md bg-red-50 p-4 dark:bg-red-950/40 dark:ring-1 dark:ring-red-900">
                    <div className="flex">
                        <svg
                            className="h-5 w-5 text-red-400"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                        >
                            <path
                                fillRule="evenodd"
                                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                                clipRule="evenodd"
                            />
                        </svg>
                        <p className="ml-3 text-sm text-red-700 dark:text-red-300">{errors.submit}</p>
                    </div>
                </div>
            )}

            {/* Form Actions */}
            <div className="flex justify-end space-x-3 border-t border-gray-200 pt-4 dark:border-gray-800">
                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={isSubmitting}
                        className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800 dark:focus:ring-offset-gray-950"
                    >
                        Cancel
                    </button>
                )}
                <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus:ring-offset-gray-950"
                >
                    {isSubmitting ? (
                        <span className="flex items-center">
                            <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            {initialData ? 'Updating...' : 'Creating...'}
                        </span>
                    ) : (
                        initialData ? 'Update Project' : 'Create Project'
                    )}
                </button>
            </div>
        </form>
    );
}

'use client';

import { useState, useEffect, FormEvent, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { fetchWithCsrf, postFormDataWithProgress } from '@/lib/utils/client-fetch';
import { useToast } from '@/components/providers/ToastProvider';
import { Item, ItemType, ItemStatus, ItemPriority } from '@/lib/types/item.types';
import { Project } from '@/lib/types/project.types';
import { User } from '@/lib/types/user.types';
import { ImageUpload } from './ImageUpload';
import { CreateItemSchema, UpdateItemSchema } from '@/lib/schemas/item.schema';
import { z } from 'zod';
import TagInput from '@/components/ui/TagInput';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';

export interface ItemFormProps {
    type: ItemType;
    projectId?: string;
    initialData?: Item;
    /** Pre-selects a status when creating a new item (ignored when editing) */
    defaultStatus?: ItemStatus;
    onSuccess?: (item: Item) => void;
    onCancel?: () => void;
}

interface FormData {
    title: string;
    description: string;
    projectId: string;
    status: ItemStatus;
    priority: ItemPriority;
    assigneeId: string;
    tags: string[];
    dueDate: string;
}

export function ItemForm({ type, projectId, initialData, defaultStatus, onSuccess, onCancel }: ItemFormProps) {
    const router = useRouter();
    const toast = useToast();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<number | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [projects, setProjects] = useState<Project[]>([]);
    const [users, setUsers] = useState<User[]>([]);
    const [images, setImages] = useState<File[]>([]);
    const [isLoadingData, setIsLoadingData] = useState(true);
    const [allTags, setAllTags] = useState<string[]>([]);
    const [selectedParentId, setSelectedParentId] = useState('');
    const [selectedSubprojectId, setSelectedSubprojectId] = useState('');

    const [formData, setFormData] = useState<FormData>({
        title: initialData?.title || '',
        description: initialData?.description || '',
        projectId: initialData?.projectId || projectId || '',
        status: initialData?.status || defaultStatus || 'backlog',
        priority: initialData?.priority || 'medium',
        assigneeId: initialData?.assigneeId || '',
        tags: initialData?.tags || [],
        dueDate: initialData?.dueDate ? new Date(initialData.dueDate).toISOString().slice(0, 16) : '',
    });

    // Fetch projects and users
    useEffect(() => {
        const fetchData = async () => {
            try {
                setIsLoadingData(true);

                const [projectsRes, usersRes] = await Promise.all([
                    fetch('/api/projects'),
                    fetch('/api/users'),
                ]);

                if (projectsRes.ok) {
                    const projectsData = (await projectsRes.json()) as { data?: Project[]; projects?: Project[] };
                    const allProjects = projectsData.data ?? projectsData.projects ?? [];
                    setProjects(allProjects);
                }

                if (usersRes.ok) {
                    const usersData = await usersRes.json();
                    setUsers(usersData.users || []);
                }
            } catch (error) {
                console.error('Error fetching data:', error);
            } finally {
                setIsLoadingData(false);
            }
        };

        fetchData();
    }, []);

    const projectMap = useMemo(() => new Map(projects.map(project => [project._id, project])), [projects]);
    const parentProjects = useMemo(
        () => projects.filter(project => !project.parentProjectId || !projectMap.has(project.parentProjectId)),
        [projectMap, projects]
    );
    const availableSubprojects = useMemo(
        () => selectedParentId
            ? projects.filter(project => project.parentProjectId === selectedParentId)
            : [],
        [projects, selectedParentId]
    );
    const selectedParentProject = selectedParentId ? projectMap.get(selectedParentId) : undefined;
    const selectedAssignedProject = formData.projectId ? projectMap.get(formData.projectId) : undefined;
    const lockedProject = projectId ? projectMap.get(projectId) : undefined;
    const hasSubprojects = availableSubprojects.length > 0;
    const isProjectSelectionLocked = !!projectId && !initialData;
    const isLockedToSubproject = isProjectSelectionLocked && !!lockedProject?.parentProjectId;

    useEffect(() => {
        if (projects.length === 0 || selectedParentId) {
            return;
        }

        const selectedProject = projects.find(p => p._id === formData.projectId);
        if (!selectedProject) {
            return;
        }

        if (selectedProject.parentProjectId && projectMap.has(selectedProject.parentProjectId)) {
            setSelectedParentId(selectedProject.parentProjectId);
            setSelectedSubprojectId(selectedProject._id);
        } else {
            setSelectedParentId(selectedProject._id);
            setSelectedSubprojectId('');
        }
    }, [formData.projectId, projectMap, projects, selectedParentId]);

    // Update tag suggestions whenever the selected assigned project changes
    useEffect(() => {
        setAllTags(selectedAssignedProject?.tags ?? []);
    }, [selectedAssignedProject]);

    const clearFieldError = (fieldName: string) => {
        if (errors[fieldName]) {
            setErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[fieldName];
                return newErrors;
            });
        }
    };

    const handleInputChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
    ) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        clearFieldError(name);
    };

    const handleParentProjectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const parentId = e.target.value;
        setSelectedParentId(parentId);
        setSelectedSubprojectId('');
        setFormData(prev => ({ ...prev, projectId: parentId }));
        clearFieldError('projectId');
    };

    const handleSubprojectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const subprojectId = e.target.value;
        setSelectedSubprojectId(subprojectId);
        setFormData(prev => ({ ...prev, projectId: subprojectId || selectedParentId }));
        clearFieldError('projectId');
    };

    const parseDueDate = (raw: string): string | undefined => {
        if (!raw) return undefined;
        // datetime-local gives "YYYY-MM-DDTHH:MM" — no seconds or timezone.
        // Convert to a full ISO string so Zod's z.string().datetime() accepts it.
        const d = new Date(raw);
        return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
    };

    const validateForm = (): boolean => {
        try {
            const schema = initialData ? UpdateItemSchema : CreateItemSchema;

            const dataToValidate = {
                title: formData.title,
                description: formData.description,
                type,
                status: formData.status,
                priority: formData.priority,
                projectId: formData.projectId,
                assigneeId: formData.assigneeId || undefined,
                tags: formData.tags,
                dueDate: parseDueDate(formData.dueDate),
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
        setUploadProgress(null);

        try {
            const submitData = new FormData();

            const itemData = {
                title: formData.title,
                description: formData.description,
                type,
                status: formData.status,
                priority: formData.priority,
                projectId: formData.projectId,
                assigneeId: formData.assigneeId || undefined,
                tags: formData.tags,
                dueDate: parseDueDate(formData.dueDate),
            };

            const url = initialData ? `/api/items/${initialData._id}` : '/api/items';
            const method = initialData ? 'PATCH' : 'POST';

            let response: Response;

            if (images.length > 0) {
                submitData.append('itemData', JSON.stringify(itemData));
                images.forEach(image => {
                    submitData.append('images', image);
                });
                setUploadProgress(0);
                response = await postFormDataWithProgress(url, submitData, pct => setUploadProgress(pct), method);
            } else {
                response = await fetchWithCsrf(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(itemData),
                });
            }

            if (!response.ok) {
                const errorData = await response.json();

                // Handle validation errors from API
                if (errorData.error?.details && Array.isArray(errorData.error.details)) {
                    const apiErrors: Record<string, string> = {};
                    errorData.error.details.forEach((err: { path?: Array<string | number>; message?: string }) => {
                        if (err.path?.[0] && err.message) {
                            apiErrors[String(err.path[0])] = err.message;
                        }
                    });
                    setErrors(apiErrors);
                    return;
                }

                throw new Error(errorData.error?.message || errorData.error || 'Failed to save item');
            }

            const { item } = await response.json();

            toast(`${initialData ? 'Updated' : 'Created'} ${type === 'task' ? 'task' : 'bug'}`, 'success');
            notifyGamificationChanged();

            if (onSuccess) {
                onSuccess(item);
            } else {
                router.push('/dashboard');
                router.refresh();
            }
        } catch (error) {
            console.error('Error saving item:', error);
            setErrors({
                submit: error instanceof Error ? error.message : 'Failed to save item. Please try again.',
            });
            toast(error instanceof Error ? error.message : 'Failed to save item', 'error');
        } finally {
            setIsSubmitting(false);
            setUploadProgress(null);
        }
    };

    if (isLoadingData) {
        return (
            <div className="flex items-center justify-center p-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Title */}
            <div>
                <label htmlFor="title" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Title <span className="text-red-500">*</span>
                </label>
                <input
                    type="text"
                    id="title"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    className={`w-full rounded-md border bg-white px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-900 dark:text-white dark:placeholder:text-gray-500 ${errors.title ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                        }`}
                    placeholder={`Enter ${type} title`}
                />
                {errors.title && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.title}</p>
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
                    placeholder={`Describe the ${type} in detail`}
                />
                {errors.description && (
                    <p className="mt-1 text-sm text-red-600 dark:text-red-400">{errors.description}</p>
                )}
            </div>

            {/* Project */}
            <div className="space-y-3">
                <div>
                    <label htmlFor="parentProjectId" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Project <span className="text-red-500">*</span>
                    </label>
                    <select
                        id="parentProjectId"
                        name="parentProjectId"
                        value={selectedParentId}
                        onChange={handleParentProjectChange}
                        className={`w-full rounded-md border bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-900 dark:text-white ${errors.projectId ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                            }`}
                        disabled={isProjectSelectionLocked}
                    >
                        <option value="">Select a project</option>
                        {parentProjects.map(project => (
                            <option key={project._id} value={project._id}>
                                {project.name}
                            </option>
                        ))}
                    </select>
                </div>

                {hasSubprojects && selectedParentProject && (
                    <div>
                        <label htmlFor="subprojectId" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Subproject <span className="text-xs font-normal text-gray-500 dark:text-gray-400">(optional)</span>
                        </label>
                        <select
                            id="subprojectId"
                            name="subprojectId"
                            value={selectedSubprojectId}
                            onChange={handleSubprojectChange}
                            className={`w-full rounded-md border px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60 dark:text-white ${selectedSubprojectId
                                ? 'border-blue-300 bg-blue-50 dark:border-blue-700 dark:bg-blue-950/30'
                                : 'border-gray-300 bg-white dark:border-gray-600 dark:bg-gray-900'
                                }`}
                            disabled={isLockedToSubproject}
                        >
                            <option value="">Assign to {selectedParentProject.name} (parent)</option>
                            {availableSubprojects.map(subproject => (
                                <option key={subproject._id} value={subproject._id}>
                                    {selectedSubprojectId === subproject._id ? '✓ ' : ''}↳ {subproject.name}
                                </option>
                            ))}
                        </select>
                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            {selectedAssignedProject
                                ? `${type === 'task' ? 'Task' : 'Bug'} will be assigned to ${selectedAssignedProject.name}.`
                                : 'Choose a parent project or one of its subprojects.'}
                        </p>
                    </div>
                )}

                {errors.projectId && (
                    <p className="text-sm text-red-600 dark:text-red-400">{errors.projectId}</p>
                )}
            </div>

            {/* Status and Priority Row */}
            <div className="grid grid-cols-2 gap-4">
                {/* Status */}
                <div>
                    <label htmlFor="status" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Status
                    </label>
                    <select
                        id="status"
                        name="status"
                        value={formData.status}
                        onChange={handleInputChange}
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                    >
                        <option value="backlog">Backlog</option>
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="done">Done</option>
                    </select>
                </div>

                {/* Priority */}
                <div>
                    <label htmlFor="priority" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                        Priority
                    </label>
                    <select
                        id="priority"
                        name="priority"
                        value={formData.priority}
                        onChange={handleInputChange}
                        className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                    >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                    </select>
                </div>
            </div>

            {/* Assignee */}
            <div>
                <label htmlFor="assigneeId" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Assignee
                </label>
                <select
                    id="assigneeId"
                    name="assigneeId"
                    value={formData.assigneeId}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                >
                    <option value="">Unassigned</option>
                    {users.map(user => (
                        <option key={user._id} value={user._id}>
                            {user.name} ({user.email})
                        </option>
                    ))}
                </select>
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

            {/* Due Date */}
            <div>
                <label htmlFor="dueDate" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Due Date
                </label>
                <input
                    type="datetime-local"
                    id="dueDate"
                    name="dueDate"
                    value={formData.dueDate}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-white"
                />
            </div>

            {/* Image Upload — available for tasks and bugs on create/edit */}
            <div>
                <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                    Attach Images
                    <span className="ml-1 text-xs font-normal text-gray-400 dark:text-gray-500">(optional)</span>
                </label>
                <ImageUpload onImagesChange={setImages} />
            </div>

            {uploadProgress !== null && (
                <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                        <div
                            className="h-full bg-blue-600 transition-all duration-300"
                            style={{ width: `${uploadProgress}%` }}
                        />
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400">Uploading… {uploadProgress}%</p>
                </div>
            )}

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
                        initialData ? 'Update' : 'Create'
                    )} {type === 'task' ? 'Task' : 'Bug'}
                </button>
            </div>
        </form>
    );
}

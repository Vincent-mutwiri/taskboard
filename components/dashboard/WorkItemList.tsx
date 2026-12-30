'use client';

import { Item } from '@/lib/types/item.types';
import { useState } from 'react';

interface WorkItemListProps {
    items: Item[];
    projects: Record<string, string>; // projectId -> projectName mapping
    onItemClick: (item: Item) => void;
}

export function WorkItemList({ items, projects, onItemClick }: WorkItemListProps) {
    if (items.length === 0) {
        return (
            <div className="rounded-lg border border-gray-200 bg-white p-8 text-center dark:border-gray-800 dark:bg-gray-900/50">
                <p className="text-gray-500 dark:text-gray-400">No work items assigned to you</p>
            </div>
        );
    }

    return (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900/50">
            <div className="border-b border-gray-200 px-6 py-4 dark:border-gray-800">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">My Work Items</h2>
            </div>

            <div className="divide-y divide-gray-200 dark:divide-gray-800">
                {items.map((item) => (
                    <WorkItemRow
                        key={item._id}
                        item={item}
                        projectName={projects[item.projectId] || 'Unknown Project'}
                        onClick={() => onItemClick(item)}
                    />
                ))}
            </div>
        </div>
    );
}

interface WorkItemRowProps {
    item: Item;
    projectName: string;
    onClick: () => void;
}

function WorkItemRow({ item, projectName, onClick }: WorkItemRowProps) {
    const statusColors = {
        backlog: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-200',
        todo: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
        in_progress: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-200',
        blocked: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
        done: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
    };

    const priorityColors = {
        low: 'text-gray-600 dark:text-gray-400',
        medium: 'text-blue-600 dark:text-blue-400',
        high: 'text-orange-600 dark:text-orange-400',
        critical: 'text-red-600 dark:text-red-400',
    };

    const typeIcons = {
        task: '✓',
        bug: '🐛',
    };

    const formatDate = (date?: Date) => {
        if (!date) return null;
        const d = new Date(date);
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    };

    const isOverdue = item.dueDate && new Date(item.dueDate) < new Date() && item.status !== 'done';

    return (
        <div
            onClick={onClick}
            className="cursor-pointer px-6 py-4 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/80"
        >
            <div className="flex items-start justify-between">
                <div className="min-w-0 flex-1">
                    <div className="mb-2 flex items-center space-x-3">
                        <span className="text-lg">{typeIcons[item.type]}</span>
                        <h3 className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                            {item.title}
                        </h3>
                    </div>

                    <div className="flex items-center space-x-4 text-sm text-gray-500 dark:text-gray-400">
                        <span className="flex items-center">
                            <span className="font-medium text-gray-700 dark:text-gray-300">{projectName}</span>
                        </span>

                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[item.status]}`}>
                            {item.status.replace('_', ' ')}
                        </span>

                        <span className={`font-medium ${priorityColors[item.priority]}`}>
                            {item.priority}
                        </span>

                        {item.dueDate && (
                            <span className={isOverdue ? 'font-medium text-red-600 dark:text-red-400' : ''}>
                                Due: {formatDate(item.dueDate)}
                                {isOverdue && ' (Overdue)'}
                            </span>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

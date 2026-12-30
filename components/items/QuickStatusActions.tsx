'use client';

import { ItemStatus } from '@/lib/types/item.types';
import { Check, Circle, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';

interface QuickStatusActionsProps {
    currentStatus: ItemStatus;
    onStatusChange: (newStatus: ItemStatus) => Promise<void>;
    className?: string;
}

const STATUS_CONFIG: Record<ItemStatus, {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    color: string;
    bgColor: string;
    hoverBg: string;
}> = {
    backlog: {
        icon: Circle,
        label: 'Backlog',
        color: 'text-gray-600 dark:text-gray-400',
        bgColor: 'bg-gray-100 dark:bg-gray-800',
        hoverBg: 'hover:bg-gray-200 dark:hover:bg-gray-700'
    },
    todo: {
        icon: Circle,
        label: 'To Do',
        color: 'text-sky-600 dark:text-sky-400',
        bgColor: 'bg-sky-100 dark:bg-sky-950',
        hoverBg: 'hover:bg-sky-200 dark:hover:bg-sky-900'
    },
    in_progress: {
        icon: Clock,
        label: 'In Progress',
        color: 'text-blue-600 dark:text-blue-400',
        bgColor: 'bg-blue-100 dark:bg-blue-950',
        hoverBg: 'hover:bg-blue-200 dark:hover:bg-blue-900'
    },
    blocked: {
        icon: AlertCircle,
        label: 'Blocked',
        color: 'text-red-600 dark:text-red-400',
        bgColor: 'bg-red-100 dark:bg-red-950',
        hoverBg: 'hover:bg-red-200 dark:hover:bg-red-900'
    },
    done: {
        icon: CheckCircle2,
        label: 'Done',
        color: 'text-green-600 dark:text-green-400',
        bgColor: 'bg-green-100 dark:bg-green-950',
        hoverBg: 'hover:bg-green-200 dark:hover:bg-green-900'
    },
};

export function QuickStatusActions({ currentStatus, onStatusChange, className = '' }: QuickStatusActionsProps) {
    const [isUpdating, setIsUpdating] = useState(false);

    // Define quick actions based on current status
    const getQuickActions = (): ItemStatus[] => {
        switch (currentStatus) {
            case 'backlog':
                return ['todo', 'in_progress'];
            case 'todo':
                return ['in_progress', 'done'];
            case 'in_progress':
                return ['blocked', 'done'];
            case 'blocked':
                return ['in_progress', 'todo'];
            case 'done':
                return ['in_progress', 'todo'];
            default:
                return [];
        }
    };

    const quickActions = getQuickActions();

    const handleQuickAction = async (newStatus: ItemStatus, e: React.MouseEvent) => {
        e.stopPropagation();
        if (isUpdating || newStatus === currentStatus) return;

        setIsUpdating(true);
        try {
            await onStatusChange(newStatus);
        } finally {
            setIsUpdating(false);
        }
    };

    if (quickActions.length === 0) return null;

    return (
        <div className={`flex items-center gap-1 ${className}`} onClick={(e) => e.stopPropagation()}>
            {quickActions.map((status) => {
                const config = STATUS_CONFIG[status];
                const Icon = config.icon;
                
                return (
                    <button
                        key={status}
                        onClick={(e) => handleQuickAction(status, e)}
                        disabled={isUpdating}
                        title={`Mark as ${config.label}`}
                        className={`
                            flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium
                            transition-all duration-200
                            ${config.color} ${config.bgColor} ${config.hoverBg}
                            disabled:opacity-50 disabled:cursor-not-allowed
                            hover:scale-105 active:scale-95
                        `}
                    >
                        {isUpdating ? (
                            <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                            </svg>
                        ) : (
                            <Icon className="h-3.5 w-3.5" />
                        )}
                        <span className="hidden sm:inline">{config.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

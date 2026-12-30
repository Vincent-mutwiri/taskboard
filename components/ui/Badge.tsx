import React from 'react';

export type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'info';
export type BadgeSize = 'sm' | 'md' | 'lg';

export interface BadgeProps {
    children: React.ReactNode;
    variant?: BadgeVariant;
    size?: BadgeSize;
    className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
    default: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200',
    success: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    warning: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    danger: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    info: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
};

const sizeStyles: Record<BadgeSize, string> = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-sm',
    lg: 'px-3 py-1.5 text-base',
};

export function Badge({
    children,
    variant = 'default',
    size = 'md',
    className = '',
}: BadgeProps) {
    const baseStyles = 'inline-flex items-center font-medium rounded-full';
    const combinedClassName = `${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`;

    return (
        <span className={combinedClassName}>
            {children}
        </span>
    );
}

// Helper functions for common badge use cases
export function StatusBadge({ status }: { status: string }) {
    const statusVariants: Record<string, BadgeVariant> = {
        backlog: 'default',
        todo: 'info',
        in_progress: 'warning',
        blocked: 'danger',
        done: 'success',
    };

    const statusLabels: Record<string, string> = {
        backlog: 'Backlog',
        todo: 'To Do',
        in_progress: 'In Progress',
        blocked: 'Blocked',
        done: 'Done',
    };

    return (
        <Badge variant={statusVariants[status] || 'default'}>
            {statusLabels[status] || status}
        </Badge>
    );
}

export function PriorityBadge({ priority }: { priority: string }) {
    const priorityVariants: Record<string, BadgeVariant> = {
        low: 'default',
        medium: 'info',
        high: 'warning',
        critical: 'danger',
    };

    const priorityLabels: Record<string, string> = {
        low: 'Low',
        medium: 'Medium',
        high: 'High',
        critical: 'Critical',
    };

    return (
        <Badge variant={priorityVariants[priority] || 'default'}>
            {priorityLabels[priority] || priority}
        </Badge>
    );
}

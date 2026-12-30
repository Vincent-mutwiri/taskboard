'use client';

import { useState, useEffect } from 'react';
import { fetchWithCsrf } from '@/lib/utils/client-fetch';
import { Comment } from '@/lib/types/comment.types';
import { useToast } from '@/components/providers/ToastProvider';
import { notifyGamificationChanged } from '@/lib/utils/gamification-client';

interface CommentSectionProps {
    itemId: string;
    currentUserId: string;
}

export function CommentSection({ itemId, currentUserId }: CommentSectionProps) {
    const toast = useToast();
    const [comments, setComments] = useState<Comment[]>([]);
    const [newComment, setNewComment] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        fetchComments();
    }, [itemId]);

    const fetchComments = async () => {
        try {
            const res = await fetch(`/api/comments?itemId=${itemId}`, { credentials: 'same-origin' });
            if (res.ok) {
                const data = await res.json();
                setComments(data.comments || []);
            }
        } catch (error) {
            console.error('Failed to fetch comments:', error);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        if (!newComment.trim()) return;

        setIsSubmitting(true);
        try {
            const res = await fetchWithCsrf('/api/comments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId, content: newComment }),
            });

            if (res.ok) {
                const data = await res.json();
                setComments(prev => [...prev, data.comment]);
                setNewComment('');
                toast('Comment added', 'success');
                notifyGamificationChanged();
                window.dispatchEvent(new CustomEvent('activity:refresh'));
            } else {
                toast('Failed to add comment', 'error');
            }
        } catch (error) {
            toast('Failed to add comment', 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async (commentId: string) => {
        try {
            const res = await fetchWithCsrf(`/api/comments?commentId=${commentId}`, {
                method: 'DELETE',
            });

            if (res.ok) {
                setComments(comments.filter(c => c._id !== commentId));
                toast('Comment deleted', 'success');
            } else {
                toast('Failed to delete comment', 'error');
            }
        } catch (error) {
            toast('Failed to delete comment', 'error');
        }
    };

    const formatDate = (date: Date) => {
        const d = new Date(date);
        const now = new Date();
        const diffMs = now.getTime() - d.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;
        if (diffHours < 24) return `${diffHours}h ago`;
        if (diffDays < 7) return `${diffDays}d ago`;
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };

    return (
        <div className="space-y-4">
            <h3 className="text-sm font-semibold" style={{ color: 'var(--g-on-surface)' }}>
                Comments ({comments.length})
            </h3>

            {/* Comment list */}
            <div className="space-y-3 max-h-96 overflow-y-auto">
                {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                        <div 
                            className="animate-spin rounded-full h-6 w-6 border-2"
                            style={{ 
                                borderColor: 'var(--oil-highest)',
                                borderTopColor: 'var(--g-accent)',
                            }}
                        />
                    </div>
                ) : comments.length === 0 ? (
                    <p className="text-sm py-4 text-center" style={{ color: 'var(--g-on-surface-variant)' }}>
                        No comments yet. Be the first to comment!
                    </p>
                ) : (
                    comments.map(comment => (
                        <div
                            key={comment._id}
                            className={`flex gap-3 rounded-lg p-3 ${
                                comment.userSuspended ? 'opacity-60' : ''
                            }`}
                            style={{
                                background: 'var(--oil-low)',
                                border: '1px solid var(--oil-highest)',
                            }}
                        >
                            {/* Avatar */}
                            <div className="flex-shrink-0">
                                {comment.userAvatar ? (
                                    <img
                                        src={comment.userAvatar}
                                        alt={comment.userName}
                                        className={`h-8 w-8 rounded-full object-cover ${comment.userSuspended ? 'grayscale opacity-60' : ''}`}
                                    />
                                ) : (
                                    <div 
                                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${comment.userSuspended ? 'opacity-70' : ''}`}
                                        style={{
                                            background: comment.userSuspended ? 'var(--g-outline)' : 'var(--g-accent)',
                                            color: comment.userSuspended ? 'var(--g-on-surface-variant)' : 'var(--g-on-primary)',
                                        }}
                                    >
                                        {comment.userName.charAt(0).toUpperCase()}
                                    </div>
                                )}
                            </div>

                            {/* Content */}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                    <span 
                                        className={`text-sm font-medium ${comment.userSuspended ? 'line-through' : ''}`}
                                        style={{ color: comment.userSuspended ? 'var(--g-outline)' : 'var(--g-on-surface)' }}
                                    >
                                        {comment.userName}
                                    </span>
                                    {comment.userSuspended && (
                                        <span className="mr-auto text-xs" style={{ color: 'var(--g-outline)' }}>
                                            suspended
                                        </span>
                                    )}
                                    <span className="text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                                        {formatDate(comment.createdAt)}
                                    </span>
                                </div>
                                <p className="text-sm whitespace-pre-wrap break-words" style={{ color: 'var(--g-on-surface-variant)' }}>
                                    {comment.content}
                                </p>
                            </div>

                            {/* Delete button (only for comment author) */}
                            {comment.userId === currentUserId && (
                                <button
                                    onClick={() => handleDelete(comment._id)}
                                    className="flex-shrink-0 transition-colors"
                                    style={{ color: 'var(--g-on-surface-variant)' }}
                                    onMouseEnter={(e) => e.currentTarget.style.color = 'var(--g-error)'}
                                    onMouseLeave={(e) => e.currentTarget.style.color = 'var(--g-on-surface-variant)'}
                                    title="Delete comment"
                                >
                                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                </button>
                            )}
                        </div>
                    ))
                )}
            </div>

            {/* Add comment form */}
            <form onSubmit={handleSubmit} className="space-y-2">
                <textarea
                    value={newComment}
                    onChange={e => setNewComment(e.target.value)}
                    placeholder="Add a comment..."
                    rows={3}
                    maxLength={2000}
                    className="w-full rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 resize-none"
                    style={{
                        background: 'var(--oil-low)',
                        border: '1px solid var(--oil-highest)',
                        color: 'var(--g-on-surface)',
                    }}
                />
                <div className="flex items-center justify-between">
                    <span className="text-xs" style={{ color: 'var(--g-on-surface-variant)' }}>
                        {newComment.length}/2000
                    </span>
                    <button
                        type="submit"
                        disabled={!newComment.trim() || isSubmitting}
                        className="rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2"
                        style={{
                            background: 'var(--g-accent)',
                            color: 'var(--g-on-primary)',
                            border: '1px solid var(--g-accent)',
                        }}
                    >
                        {isSubmitting ? 'Posting...' : 'Post Comment'}
                    </button>
                </div>
            </form>
        </div>
    );
}

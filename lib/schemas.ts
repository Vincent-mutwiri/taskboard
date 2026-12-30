import { z } from 'zod';
import { ObjectId } from 'mongodb';

// User schema
export const UserSchema = z.object({
  _id: z.instanceof(ObjectId).optional(),
  name: z.string().min(1),
  email: z.string().email(),
  avatar_url: z.string().url().optional(),
  google_id: z.string(),
  notification_enabled: z.boolean().default(true),
  suspended: z.boolean().default(false),
  created_at: z.date().default(() => new Date()),
  updated_at: z.date().default(() => new Date()),
});

export type User = z.infer<typeof UserSchema>;

// Project schema
export const ProjectSchema = z.object({
  _id: z.instanceof(ObjectId).optional(),
  name: z.string().min(1),
  description: z.string().default(''),
  created_by_user_id: z.string(),
  created_at: z.date().default(() => new Date()),
  updated_at: z.date().default(() => new Date()),
});

export type Project = z.infer<typeof ProjectSchema>;

// Item (task/bug) schema
export const ItemStatusEnum = z.enum(['backlog', 'todo', 'in_progress', 'blocked', 'done']);
export const ItemTypeEnum = z.enum(['task', 'bug']);
export const ItemPriorityEnum = z.enum(['low', 'medium', 'high', 'critical']);

export const ItemSchema = z.object({
  _id: z.instanceof(ObjectId).optional(),
  title: z.string().min(1),
  description: z.string().default(''),
  type: ItemTypeEnum,
  status: ItemStatusEnum.default('todo'),
  priority: ItemPriorityEnum.default('medium'),
  project_id: z.string(),
  assignee_id: z.string().optional(),
  created_by_user_id: z.string(),
  due_date: z.string().optional(), // ISO date string
  tags: z.array(z.string()).default([]),
  created_at: z.date().default(() => new Date()),
  updated_at: z.date().default(() => new Date()),
});

export type Item = z.infer<typeof ItemSchema>;

// Bug image schema
export const BugImageSchema = z.object({
  _id: z.instanceof(ObjectId).optional(),
  item_id: z.string(),
  image_url: z.string().url(),
  uploaded_at: z.date().default(() => new Date()),
});

export type BugImage = z.infer<typeof BugImageSchema>;

// Resource schema
export const ResourceSchema = z.object({
  _id: z.instanceof(ObjectId).optional(),
  file_name: z.string().min(1),
  file_type: z.string(),
  file_size: z.number(),
  s3_url: z.string().url(),
  project_id: z.string().optional(),
  uploaded_by_user_id: z.string(),
  uploaded_at: z.date().default(() => new Date()),
});

export type Resource = z.infer<typeof ResourceSchema>;

// Notification log schema
export const NotificationEventTypeEnum = z.enum(['assigned', 'status_changed', 'comment_added']);
export const NotificationStatusEnum = z.enum(['success', 'failed', 'skipped']);

export const NotificationLogSchema = z.object({
  _id: z.instanceof(ObjectId).optional(),
  user_id: z.string(),
  item_id: z.string(),
  event_type: NotificationEventTypeEnum,
  sent_at: z.date().default(() => new Date()),
  status: NotificationStatusEnum,
  error_message: z.string().optional(),
});

export type NotificationLog = z.infer<typeof NotificationLogSchema>;

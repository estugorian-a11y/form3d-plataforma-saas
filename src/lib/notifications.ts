import { z } from "zod";

export const NOTIFICATIONS = {
  projectPublished: { label: "Project published", description: "Someone publishes a project you can open." },
  memberJoined: { label: "Member joined", description: "Someone accepts an invitation to a workspace you manage." },
  shareCreated: { label: "Link created", description: "Someone creates a public or private link to a project you own." },
} as const;

export type NotificationKey = keyof typeof NOTIFICATIONS;

export const notificationPreferencesSchema = z.object({
  projectPublished: z.boolean().default(true),
  memberJoined: z.boolean().default(true),
  shareCreated: z.boolean().default(false),
});

export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;
export const readPreferences = (value: unknown): NotificationPreferences =>
  notificationPreferencesSchema.catch(notificationPreferencesSchema.parse({})).parse(value ?? {});

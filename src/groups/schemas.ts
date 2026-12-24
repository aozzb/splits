import { z } from "zod";

export const GROUP_NAME_MAX = 60;

export const groupIdSchema = z.uuid();

export const groupNameSchema = z
  .string("Enter a group name.")
  .trim()
  .min(1, "Enter a group name.")
  .max(GROUP_NAME_MAX, `Use ${GROUP_NAME_MAX} characters or fewer.`);

/** 32 random bytes in base64url. */
export const inviteTokenSchema = z.string().regex(/^[\w-]{43}$/);

/** Accepts a whole invite link or just its token, and returns the token. */
export const inviteLinkSchema = z
  .string("Paste an invite link.")
  .trim()
  .min(1, "Paste an invite link.")
  .transform((value) => value.match(/(?:^|\/invite\/)([\w-]{43})\/?(?:[?#].*)?$/)?.[1])
  .pipe(z.string("That is not a Splits invite link. Copy the whole link and try again."));

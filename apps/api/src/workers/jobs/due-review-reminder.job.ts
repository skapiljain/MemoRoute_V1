import { addDays, calendarDay, dayDate } from '../../shared/utils/calendar-day.js'
import { Note } from '../../models/Note.js'
import { User } from '../../models/User.js'
import { createNotificationProvider } from '../../shared/ports/index.js'
import { toPublicUserId } from '../../shared/utils/user-id.js'
import { createInAppNotification } from '../../modules/notifications/notifications.service.js'

export interface DueReviewReminderResult {
  usersNotified: number
  notificationsCreated: number
}

export async function runDueReviewReminderJob(
  referenceDate = new Date(),
): Promise<DueReviewReminderResult> {
  // Read the widest possible local day, then filter using each user's timezone.
  const todayEnd = dayDate(addDays(calendarDay(referenceDate, 'UTC'), 1))
  const dueNotes = await Note.find({
    nextReviewDate: { $lte: todayEnd },
  })

  const notesByUser = new Map<string, typeof dueNotes>()

  for (const note of dueNotes) {
    const userKey = note.userId.toString()
    const existing = notesByUser.get(userKey) ?? []
    existing.push(note)
    notesByUser.set(userKey, existing)
  }

  const notifier = createNotificationProvider()
  let usersNotified = 0
  let notificationsCreated = 0

  for (const [userObjectId, candidates] of notesByUser.entries()) {
    const user = await User.findById(userObjectId)
    if (!user) continue
    const today = calendarDay(referenceDate, user.calendarSettings?.timeZone ?? 'UTC')
    const notes = candidates.filter(note => note.nextReviewDate && note.nextReviewDate <= dayDate(today))
    if (!notes.length) continue

    const preferences = user.notificationSettings
    if (preferences && !preferences.inAppEnabled && !preferences.emailEnabled) {
      continue
    }

    const publicUserId = toPublicUserId(user._id)
    const title = 'Review due today'
    const firstNote = notes[0]
    const message =
      notes.length === 1 && firstNote
        ? `Your note "${firstNote.title}" is due for review today.`
        : `You have ${notes.length} notes due for review today.`

    if (preferences?.inAppEnabled ?? true) {
      await createInAppNotification({
        userId: user._id,
        type: 'due_review',
        title,
        message,
        metadata: { dueCount: notes.length },
      })
      notificationsCreated += 1
    }

    if (preferences?.emailEnabled ?? false) {
      await notifier.send({
        userId: publicUserId,
        email: user.email,
        title,
        message,
        type: 'due_review',
      })
    }

    usersNotified += 1
  }

  return { usersNotified, notificationsCreated }
}

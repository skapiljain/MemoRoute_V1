import { Schema, model, type InferSchemaType, type Types } from 'mongoose'

const calendarSettingsSchema = new Schema(
  {
    studyMode: { type: String, enum: ['exam', 'skill'], default: 'exam' },
    examTargetDate: { type: Date },
    examTitle: { type: String },
    timeZone: { type: String },
  },
  { _id: false },
)

const notificationSettingsSchema = new Schema(
  {
    emailEnabled: { type: Boolean, default: false },
    pushEnabled: { type: Boolean, default: false },
    inAppEnabled: { type: Boolean, default: true },
  },
  { _id: false },
)

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    demoAccount: { type: Boolean, default: false },
    calendarSettings: {
      type: calendarSettingsSchema,
      default: () => ({ studyMode: 'exam' }),
    },
    notificationSettings: {
      type: notificationSettingsSchema,
      default: () => ({ emailEnabled: false, pushEnabled: false, inAppEnabled: true }),
    },
  },
  { timestamps: true },
)

export type UserDocument = InferSchemaType<typeof userSchema> & {
  _id: Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

export const User = model('User', userSchema)

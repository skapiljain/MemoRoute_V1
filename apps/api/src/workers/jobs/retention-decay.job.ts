/** Retained compatibility entry point. Estimates are calculated from immutable anchors on read. */
export interface RetentionDecayResult { notesUpdated: number }
export async function runRetentionDecayJob(_referenceDate = new Date()): Promise<RetentionDecayResult> {
  return { notesUpdated: 0 }
}

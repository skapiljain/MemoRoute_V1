module.exports = {
  async up(db) {
    const collection = db.collection('studymaterials')
    await collection.createIndex({ userId: 1 })
    await collection.createIndex({ noteId: 1 })
    await collection.createIndex({ subject: 1 })
    await collection.createIndex({ included: 1 })
    await collection.createIndex({ userId: 1, noteId: 1, createdAt: -1 })
    await collection.createIndex(
      { userId: 1, noteId: 1, sha256: 1 },
      { unique: true },
    )
  },

  async down(db) {
    const collection = db.collection('studymaterials')
    await collection.dropIndex('userId_1')
    await collection.dropIndex('noteId_1')
    await collection.dropIndex('subject_1')
    await collection.dropIndex('included_1')
    await collection.dropIndex('userId_1_noteId_1_createdAt_-1')
    await collection.dropIndex('userId_1_noteId_1_sha256_1')
  },
}

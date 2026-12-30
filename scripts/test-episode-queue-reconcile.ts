import assert from 'node:assert/strict';
import type { AutopilotRunDoc } from '../src/data/autopilotFirestore';
import {
  normalizeEpisodeTitleKey,
  reconcileEpisodeQueue,
  type ServerReadyRunLike,
} from '../src/utils/episodeQueueReconcile';

const episode = (patch: Partial<AutopilotRunDoc>): AutopilotRunDoc => ({
  id: 'episode-1',
  ownerId: 'owner',
  channelId: 'channel',
  topic: 'Topic',
  title: 'Untitled',
  script: '',
  sceneCount: 6,
  durationSec: 45,
  status: 'failed',
  videoUrl: '',
  coverUrl: '',
  platforms: ['TikTok'],
  errorMessage: 'Video file missing',
  ...patch,
});

const server = (patch: Partial<ServerReadyRunLike>): ServerReadyRunLike => ({
  id: 'server-1',
  title: 'Untitled',
  status: 'completed',
  mp4_url: 'https://media.example/renders/server-1.mp4',
  cover_url: 'https://media.example/covers/server-1.jpg',
  media_id: 'media-1',
  size_bytes: 123456,
  downloadable: true,
  media_status: 'ready',
  shared_platforms: [],
  completed_at: '2026-12-25T20:00:00.000Z',
  ...patch,
});

assert.equal(
  normalizeEpisodeTitleKey("India's 9,000-Year-Old Sunken City!"),
  normalizeEpisodeTitleKey('India 9000 Year Old Sunken City')
);

// Live shape: five Ready server titles repair stale Firestore duplicates.
const titles = [
  "India's 9,000-Year-Old Sunken City",
  'The Whiteout Trench: 200 Feet Under',
  '133 Days Alone on a Raft in the Atlantic',
  'The Underground City Built for Doomsday',
  'Sub-Zero',
];
const live = reconcileEpisodeQueue(
  titles.map((title, i) => episode({ id: `old-${i}`, title })),
  titles.map((title, i) =>
    server({
      id: `ready-${i}`,
      title,
      media_id: `media-${i}`,
      mp4_url: `https://media.example/renders/media-${i}.mp4`,
    })
  ),
  '2026-12-25T21:00:00.000Z'
);
assert.equal(live.runs.length, 5);
assert.equal(live.backfills.length, 5);
assert.ok(live.runs.every((r) => r.mediaStatus === 'ready' && r.videoUrl && !r.errorMessage));
assert.ok(live.runs.every((r) => r.status === 'awaiting_approval'));

// Sent History match becomes published, so no second approval/post path.
const sent = reconcileEpisodeQueue(
  [episode({ id: 'night-old', title: 'The Night Bus Driver Who Waited' })],
  [
    server({
      id: 'night-server',
      title: 'The Night Bus Driver Who Waited',
      make_dispatch_status: 'sent',
      shared_platforms: ['Make/Buffer'],
    }),
  ]
);
assert.equal(sent.runs[0].status, 'published');
assert.equal(sent.runs[0].serverRunId, 'night-server');

// Identity match wins even if titles drifted.
const byMedia = reconcileEpisodeQueue(
  [
    episode({
      id: 'old-media',
      title: 'Old title',
      videoUrl: '/api/download-mp4?id=media-9',
    }),
  ],
  [server({ id: 'server-9', title: 'New title', media_id: 'media-9' })]
);
assert.equal(byMedia.runs[0].serverRunId, 'server-9');
assert.equal(byMedia.runs[0].mediaStatus, 'ready');

// Genuine missing: failed/dry/missing/zero-byte server records do not repair
// or hide the Episode Queue record, preserving Re-Render FREE.
for (const bad of [
  server({ status: 'failed', title: 'Genuine Missing' }),
  server({ dry_run: true, title: 'Genuine Missing' }),
  server({ media_status: 'missing', title: 'Genuine Missing' }),
  server({ size_bytes: 0, title: 'Genuine Missing' }),
  server({ downloadable: false, title: 'Genuine Missing' }),
]) {
  const result = reconcileEpisodeQueue(
    [episode({ id: 'genuine', title: 'Genuine Missing' })],
    [bad]
  );
  assert.equal(result.runs.length, 1);
  assert.equal(result.runs[0].status, 'failed');
  assert.equal(result.runs[0].videoUrl, '');
  assert.equal(result.backfills.length, 0);
  assert.equal(result.hiddenDuplicateIds.length, 0);
}

// Duplicate stale missing sibling is hidden only when a ready sibling exists.
const duplicate = reconcileEpisodeQueue(
  [
    episode({ id: 'ready-episode', title: 'Same Title', status: 'awaiting_approval', videoUrl: 'https://media.example/renders/a.mp4', errorMessage: '' }),
    episode({ id: 'missing-duplicate', title: 'Same Title!' }),
    episode({ id: 'genuine-a', title: 'Only Missing' }),
    episode({ id: 'genuine-b', title: 'Only Missing' }),
  ],
  []
);
assert.deepEqual(
  duplicate.runs.map((r) => r.id),
  ['ready-episode', 'genuine-a', 'genuine-b']
);
assert.deepEqual(duplicate.hiddenDuplicateIds, ['missing-duplicate']);

// Already reconciled records are stable and do not repeatedly backfill.
const stable = reconcileEpisodeQueue(live.runs, titles.map((title, i) =>
  server({
    id: `ready-${i}`,
    title,
    media_id: `media-${i}`,
    mp4_url: `https://media.example/renders/media-${i}.mp4`,
    cover_url: '',
  })
));
assert.equal(stable.backfills.length, 0);

// Live partial shape: Episode Queue has Underground/India, a genuine missing,
// and Night Bus media mislabeled as a second Underground City (identity match
// must correct its title). Whiteout/133/Sub-Zero exist only on the server and
// must be synthesized Ready with serverRunId (no duplicate Approve path).
const partial = reconcileEpisodeQueue(
  [
    episode({ id: 'ep-under', title: 'The Underground City Built for Doomsday', videoUrl: '/api/download-mp4?id=under-media' }),
    episode({ id: 'ep-india', title: "India's 9,000-Year-Old Sunken City", videoUrl: '/api/download-mp4?id=india-media' }),
    episode({ id: 'ep-genuine', title: 'Genuine Missing Episode' }),
    episode({
      id: 'ep-mislabeled',
      title: 'The Underground City Built for Doomsday',
      status: 'published',
      videoUrl: '/api/download-mp4?id=night-media',
      errorMessage: '',
    }),
  ],
  [
    server({ id: 'srv-under', title: 'The Underground City Built for Doomsday', media_id: 'under-media', mp4_url: '/api/download-mp4?id=under-media', size_bytes: 6200000 }),
    server({ id: 'srv-india', title: "India's 9,000-Year-Old Sunken City", media_id: 'india-media', mp4_url: '/api/download-mp4?id=india-media' }),
    server({ id: 'srv-whiteout', title: 'The Whiteout Trench: 200 Feet Under', media_id: 'white-media', mp4_url: '/api/download-mp4?id=white-media' }),
    server({ id: 'srv-133', title: '133 Days Alone on a Raft in the Atlantic', media_id: 'raft-media', mp4_url: '/api/download-mp4?id=raft-media' }),
    server({ id: 'srv-subzero', title: 'Sub-Zero', media_id: 'sub-media', mp4_url: '/api/download-mp4?id=sub-media', size_bytes: 14000000 }),
    server({ id: 'srv-night', title: 'The Night Bus Driver Who Waited', media_id: 'night-media', mp4_url: '/api/download-mp4?id=night-media', size_bytes: 11200000, make_dispatch_status: 'sent', shared_platforms: ['Make/Buffer'] }),
    // Ready+History duplicate copy of same server run must not double-synthesize.
    server({ id: 'srv-subzero', title: 'Sub-Zero', media_id: 'sub-media', mp4_url: '/api/download-mp4?id=sub-media' }),
  ],
  '2026-12-25T21:30:00.000Z',
  { ownerId: 'owner', channelId: 'channel' }
);
const byTitle = new Map(partial.runs.map((r) => [r.title, r]));
assert.equal(byTitle.get('The Night Bus Driver Who Waited')?.status, 'published');
assert.equal(byTitle.get('The Night Bus Driver Who Waited')?.id, 'ep-mislabeled');
assert.equal(partial.runs.filter((r) => r.title.includes('Underground')).length, 1);
for (const t of ['The Whiteout Trench: 200 Feet Under', '133 Days Alone on a Raft in the Atlantic', 'Sub-Zero']) {
  const doc = byTitle.get(t);
  assert.ok(doc, t);
  assert.equal(doc.synthesizedFromServer, true);
  assert.ok(doc.serverRunId);
  assert.equal(doc.mediaStatus, 'ready');
  assert.ok(doc.videoUrl);
  assert.equal(doc.status, 'awaiting_approval');
}
assert.equal(partial.synthesizedIds.length, 3);
assert.equal(byTitle.get('Genuine Missing Episode')?.status, 'failed');
assert.equal(byTitle.get('Genuine Missing Episode')?.videoUrl, '');

// Generic URL segments never identity-match; ambiguous titles never guess.
const generic = reconcileEpisodeQueue(
  [episode({ id: 'ep-x', title: 'Something Else', videoUrl: '/api/download-mp4?id=unknown-media' })],
  [server({ id: 'srv-y', title: 'Other', media_id: 'other-media', mp4_url: '/api/download-mp4?id=other-media' })]
);
assert.equal(generic.runs.find((r) => r.id === 'ep-x')?.mediaStatus, undefined);
assert.equal(generic.synthesizedIds.length, 1);
const ambiguous = reconcileEpisodeQueue(
  [episode({ id: 'ep-a', title: 'Same' }), episode({ id: 'ep-b', title: 'Same' })],
  [server({ id: 'srv-same', title: 'Same', media_id: 'same-media', mp4_url: '/api/download-mp4?id=same-media' })]
);
assert.equal(ambiguous.synthesizedIds.length, 1);
assert.ok(ambiguous.runs.filter((r) => r.id.startsWith('ep-')).every((r) => !r.serverRunId));

// Underground twice: Ready sibling + Failed/Replaced duplicate that still
// carries an old videoUrl => exactly one display. Genuine failed alone stays.
const replaced = reconcileEpisodeQueue(
  [
    episode({ id: 'under-ready', title: 'The Underground City Built for Doomsday', status: 'awaiting_approval', videoUrl: 'https://media.example/renders/under-ready.mp4', errorMessage: '', mediaStatus: 'ready' }),
    episode({ id: 'under-replaced', title: 'The Underground City Built for Doomsday', status: 'failed', videoUrl: 'https://media.example/renders/under-old.mp4', errorMessage: 'Replaced by Ready Autopilot record.' }),
    episode({ id: 'genuine-failed', title: 'Genuine Failed Alone', status: 'failed', videoUrl: '', errorMessage: 'Video file missing' }),
  ],
  []
);
assert.deepEqual(replaced.runs.map((r) => r.id), ['under-ready', 'genuine-failed']);
assert.deepEqual(replaced.hiddenDuplicateIds, ['under-replaced']);
assert.equal(replaced.runs.filter((r) => r.title.includes('Underground')).length, 1);

console.log('episode queue reconcile: ALL PASS');

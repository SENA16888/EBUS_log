import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

async function source(path) {
  const result = await build({ entryPoints: [path], bundle: true, platform: 'node', format: 'esm', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
}

const svc = await source('services/websiteJourneys.ts');

test('normalizeJourney trims, keeps only allowlisted keys and defaults category', () => {
  const j = svc.normalizeJourney({ id: ' a1 ', title: '  Trường A ', client: 'SECRET', price: 1, category: 'bogus',
    albumUrl: '  https://drive.google.com/drive/folders/x  ', published: true });
  assert.equal(j.id, 'a1');
  assert.equal(j.title, 'Trường A');
  assert.equal(j.category, 'school');
  assert.equal(j.albumUrl, 'https://drive.google.com/drive/folders/x');
  assert.equal('client' in j, false);
  assert.equal('price' in j, false);
  assert.deepEqual(Object.keys(j).sort(), ['albumUrl', 'category', 'coverImageUrl', 'description', 'endDate', 'id',
    'locationLabel', 'published', 'startDate', 'title', 'updatedAt']);
});

test('normalizeJourney rejects non-https links and bad dates', () => {
  const j = svc.normalizeJourney({ id: 'x', title: 'T', albumUrl: 'javascript:alert(1)', coverImageUrl: 'http://a/b.jpg',
    startDate: '31/12/2026', endDate: '2026-12-31' });
  assert.equal(j.albumUrl, '');
  assert.equal(j.coverImageUrl, '');
  assert.equal(j.startDate, '');
  assert.equal(j.endDate, '2026-12-31');
});

test('normalizeJourney keeps eventId only when present', () => {
  assert.equal(svc.normalizeJourney({ id: 'event-1', title: 'T', eventId: 'e1' }).eventId, 'e1');
  assert.equal('eventId' in svc.normalizeJourney({ id: 'l', title: 'T' }), false);
});

test('journeyFromEvent copies public fields only', () => {
  const draft = svc.journeyFromEvent({ id: 'ev9', name: 'Ngày hội STEM', client: 'Ông A 0909', location: 'Hà Nội',
    startDate: '2026-12-20', endDate: '2026-12-21', thumbnailUrl: 'https://x/y.jpg', items: [], staff: [{ name: 'B' }],
    status: 'PLANNING' });
  assert.equal(draft.id, 'event-ev9');
  assert.equal(draft.eventId, 'ev9');
  assert.equal(draft.title, 'Ngày hội STEM');
  assert.equal(draft.locationLabel, 'Hà Nội');
  assert.equal(draft.startDate, '2026-12-20');
  assert.equal(draft.coverImageUrl, 'https://x/y.jpg');
  const json = JSON.stringify(draft);
  assert.equal(json.includes('Ông A'), false);
  assert.equal(json.includes('staff'), false);
});

test('journeyFromEvent cuts ISO timestamps down to dates', () => {
  const draft = svc.journeyFromEvent({ id: 'e', name: 'N', location: '', startDate: '2026-12-20T08:00:00.000Z', endDate: '' });
  assert.equal(draft.startDate, '2026-12-20');
});

test('legacy journeys have stable unique ids and absolute https images', () => {
  const ids = svc.LEGACY_WEB_JOURNEYS.map(j => j.id);
  assert.equal(ids.length, 19);
  assert.equal(new Set(ids).size, 19);
  ids.forEach(id => assert.match(id, /^legacy-[a-z0-9-]+$/));
  svc.LEGACY_WEB_JOURNEYS.forEach(j => assert.match(j.coverImageUrl, /^https:\/\/einsteinbus\.vn\/images\//));
});

test('journeyStage splits upcoming and past by end date', () => {
  const today = '2026-12-10';
  assert.equal(svc.journeyStage({ startDate: '2026-12-10', endDate: '' }, today), 'upcoming');
  assert.equal(svc.journeyStage({ startDate: '2026-12-01', endDate: '2026-12-09' }, today), 'past');
  assert.equal(svc.journeyStage({ startDate: '', endDate: '' }, today), 'past');
});

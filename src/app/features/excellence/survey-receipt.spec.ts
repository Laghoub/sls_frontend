import { SurveyReceiptStore } from './survey-receipt';

describe('SurveyReceiptStore', () => {
  const store = new SurveyReceiptStore();
  const id = -Math.floor(Date.now()); // test-only keys, must not overlap campaigns

  beforeEach(async () => {
    await store.mark(id, null);
    await store.mark(id - 1, null);
  });
  afterEach(async () => {
    await store.mark(id, null);
    await store.mark(id - 1, null);
  });

  it('reserves one single submission even with concurrent instances', async () => {
    const otherTab = new SurveyReceiptStore();
    const reservations = await Promise.all([store.reserve(id), otherTab.reserve(id), store.reserve(id)]);
    expect(reservations.filter(Boolean).length).toBe(1);
    expect(await otherTab.read(id)).toBe('pending');
    await store.mark(id, 'submitted');
    expect(await new SurveyReceiptStore().read(id)).toBe('submitted');
    expect(await otherTab.reserve(id)).toBeFalse();
  });

  it('keeps distinct campaigns independent', async () => {
    expect(await store.reserve(id)).toBeTrue();
    expect(await store.reserve(id - 1)).toBeTrue();
  });

  it('permits a retry only after a confirmed rejection releases the reservation', async () => {
    expect(await store.reserve(id)).toBeTrue();
    expect(await store.reserve(id)).toBeFalse();
    await store.mark(id, null);
    expect(await store.reserve(id)).toBeTrue();
  });
});

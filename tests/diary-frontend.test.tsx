import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  entries: [] as Array<Record<string, unknown>>,
  fetchJournalEntries: vi.fn(),
  fetchJournalStats: vi.fn(),
  createJournalEntry: vi.fn(),
  deleteJournalEntry: vi.fn(),
  updateJournalEntry: vi.fn(),
  searchSuggest: vi.fn(),
}));

vi.mock('../src/lib/journalApi', () => ({
  fetchJournalEntries: mocks.fetchJournalEntries,
  fetchJournalStats: mocks.fetchJournalStats,
  createJournalEntry: mocks.createJournalEntry,
  deleteJournalEntry: mocks.deleteJournalEntry,
  updateJournalEntry: mocks.updateJournalEntry,
}));

vi.mock('../src/lib/mediaApi', () => ({ searchSuggest: mocks.searchSuggest }));

import { DiaryHome } from '../src/routes/diary/DiaryApp';
import { nightKey } from '../src/lib/diaryTime';

beforeEach(() => {
  mocks.entries = [];
  mocks.fetchJournalEntries.mockImplementation(async () => mocks.entries);
  mocks.fetchJournalStats.mockResolvedValue({ entries: 0, songs: 0, averageRating: 0, streakDays: 0, moodCounts: [] });
  mocks.createJournalEntry.mockResolvedValue({ id: 'j-test', entryDate: nightKey(), date: 'Today' });
  mocks.searchSuggest.mockResolvedValue([]);
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderDiary() {
  return render(<MemoryRouter initialEntries={['/diary']}><DiaryHome /></MemoryRouter>);
}

describe('Song Diary page', () => {
  it('uses one H1 with a live local date and no hardcoded headline date', async () => {
    renderDiary();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeTruthy());
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toContain('Some nights deserve');
    expect(screen.queryByText(/September 30/i)).toBeNull();
    expect(screen.getAllByText(new RegExp(String(new Date().getFullYear()))).length).toBeGreaterThan(0);
  });

  it('supports radio-style moods, arrow keys and a character counter', async () => {
    const user = userEvent.setup();
    renderDiary();
    await waitFor(() => expect(screen.getByRole('radiogroup')).toBeTruthy());

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(5);
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    await user.click(radios[3]);
    expect(radios[3].getAttribute('aria-checked')).toBe('true');

    fireEvent.keyDown(radios[3], { key: 'ArrowRight' });
    expect(radios[4].getAttribute('aria-checked')).toBe('true');

    const note = screen.getByPlaceholderText(/Where were you/i);
    await user.type(note, 'hello');
    expect(screen.getByText('5/800 characters')).toBeTruthy();
  });

  it('shows a friendly disabled year preview on an empty diary and a primary empty action', async () => {
    renderDiary();
    await waitFor(() => expect(screen.getByText('Your diary is still a blank page.')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Leave tonight’s song/i })).toBeTruthy();
    expect(screen.getByText(/See your year/i).getAttribute('aria-disabled')).toBe('true');
  });

  it('shows one entry per night with Edit and Delete instead of a duplicate form', async () => {
    mocks.entries = [{
      id: 'j-tonight',
      entryDate: nightKey(),
      date: 'Tonight',
      mood: 'quiet',
      song: 'Room Tone',
      artist: 'Halden',
      note: 'A small truth',
      rating: 5,
    }];
    mocks.fetchJournalStats.mockResolvedValue({ entries: 1, songs: 1, averageRating: 5, streakDays: 1, moodCounts: [{ mood: 'quiet', count: 1 }] });
    renderDiary();
    await waitFor(() => expect(screen.getByText(/One entry per night/i)).toBeTruthy());
    expect(screen.getByRole('button', { name: /Edit/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Delete/i })).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});

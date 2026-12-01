import { render, screen, within } from '@testing-library/react';
import i18n from 'i18next';
import ICU from 'i18next-icu';
import { createRef } from 'react';
import { initReactI18next } from 'react-i18next';
import { beforeAll, expect, it } from 'vitest';
import { ImportResult } from '@/features/data-import/components/import-result';
import { EMPTY_VALUE } from '@/lib/empty-value';
import en from '../../../../public/locales/en.json';

beforeAll(async () => {
  await i18n
    .use(ICU)
    .use(initReactI18next)
    .init({
      lng: 'en',
      keySeparator: false,
      nsSeparator: false,
      resources: { en: { translation: en } },
    });
});

it('lists each row error on its own line and marks a missing username', () => {
  render(
    <ImportResult
      headingRef={createRef()}
      results={[
        {
          fileName: 'roleAssignment.csv',
          totalEntriesCount: 1,
          successfulEntriesCount: 0,
          failedEntriesCount: 1,
          errors: [
            {
              role: 'Program Supervisor',
              errors: ['referenceData.error.user.import.program.notFound', 'Contact the admin'],
            },
          ],
        },
      ]}
    />,
  );

  const rowErrors = screen.getByRole('region', { name: 'Errors In roleAssignment.csv' });
  const card = within(rowErrors).getByRole('listitem');
  expect(within(card).getByText(EMPTY_VALUE)).toBeVisible();
  expect(within(card).getByText('No program has this code.')).toBeVisible();
  expect(within(card).getByText('Contact the admin')).toBeVisible();
});

it('warns that users may have lost roles although none of their rows imported', () => {
  render(
    <ImportResult
      headingRef={createRef()}
      results={[
        {
          fileName: 'roleAssignment.csv',
          totalEntriesCount: 1,
          successfulEntriesCount: 0,
          failedEntriesCount: 1,
          errors: [{ username: 'jdoe', errors: ['referenceData.error.user.import.role.notFound'] }],
        },
      ]}
    />,
  );

  expect(screen.getByRole('heading', { name: 'No Entries Imported' })).toBeVisible();
  expect(
    screen.getByText(
      'roleAssignment.csv: users whose rows failed may already have lost their current roles.',
    ),
  ).toBeVisible();
});

it('shows row errors ten at a time', () => {
  const errors = Array.from({ length: 11 }, (_, index) => ({
    username: `user${index + 1}`,
    errors: ['Home facility is missing'],
  }));
  render(
    <ImportResult
      headingRef={createRef()}
      results={[
        {
          fileName: 'user.csv',
          totalEntriesCount: 11,
          successfulEntriesCount: 0,
          failedEntriesCount: 11,
          errors,
        },
      ]}
    />,
  );

  const rowErrors = screen.getByRole('region', { name: 'Errors In user.csv' });
  expect(within(rowErrors).getByText('user10')).toBeVisible();
  expect(within(rowErrors).queryByText('user11')).not.toBeInTheDocument();
  expect(within(rowErrors).getByRole('button', { name: 'Next Page' })).toBeEnabled();
});

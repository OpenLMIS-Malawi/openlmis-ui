import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FacilityProgramSelector } from '@/components/pickers/facility-program-selector/facility-program-selector';
import {
  type FacilityProgramSelection,
  facilityProgramOptions,
} from '@/lib/facility-program-selection';

const named = (id: string, name: string) => ({ id, code: id.toUpperCase(), name });

const activeFacility = (id: string, name: string) => ({ ...named(id, name), active: true });

const options = facilityProgramOptions({
  homeFacilityId: 'home',
  programs: [named('fp', 'Family Planning'), named('em', 'Essential Meds')],
  facilities: [
    activeFacility('home', 'Comfort Health Clinic'),
    activeFacility('bal', 'Balaka District Hospital'),
  ],
  grants: [
    { facilityId: 'home', programId: 'fp' },
    { facilityId: 'home', programId: 'em' },
    { facilityId: 'bal', programId: 'em' },
    { facilityId: 'bal', programId: 'fp' },
  ],
});

function renderSelector(
  applied: FacilityProgramSelection = {},
  pickerOptions = options,
  programUnavailable?: (programId: string) => string | undefined,
) {
  const onSearch = vi.fn();
  const onDraftChange = vi.fn();
  const view = render(
    <FacilityProgramSelector
      applied={applied}
      onDraftChange={onDraftChange}
      onSearch={onSearch}
      options={pickerOptions}
      programUnavailable={programUnavailable}
    />,
  );
  return { onSearch, onDraftChange, ...view };
}

describe('FacilityProgramSelector', () => {
  it('starts on the home facility and searches with a program granted there', async () => {
    const user = userEvent.setup();
    const { onSearch } = renderSelector();

    expect(screen.getByRole('radio', { name: /facility-program.my-facility/ })).toBeChecked();
    expect(screen.getByRole('combobox', { name: /facility-program.facility/ })).toHaveTextContent(
      'Comfort Health Clinic',
    );
    await user.click(screen.getByRole('combobox', { name: /facility-program.program/ }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Essential Meds',
      'Family Planning',
    ]);
    await user.click(screen.getByRole('option', { name: 'Family Planning' }));
    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));

    expect(onSearch).toHaveBeenCalledWith({ mode: 'my', programId: 'fp', facilityId: 'home' });
  });

  it('starts fresh after a search, so switching mode marks nothing as missing', async () => {
    const user = userEvent.setup();
    renderSelector();

    await user.click(screen.getByRole('combobox', { name: /facility-program.program/ }));
    await user.click(screen.getByRole('option', { name: 'Family Planning' }));
    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));
    await user.click(screen.getByRole('radio', { name: /facility-program.supervised-facility/ }));
    await user.click(screen.getByRole('combobox', { name: /facility-program.program/ }));
    await user.click(screen.getByRole('option', { name: 'Essential Meds' }));

    expect(screen.getByRole('combobox', { name: /facility-program.facility/ })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.queryByText('facility-program.facility-required')).not.toBeInTheDocument();
  });

  it('picks the only program the home facility offers, so Search works at once, as legacy', async () => {
    const user = userEvent.setup();
    const { onSearch } = renderSelector(
      {},
      facilityProgramOptions({
        homeFacilityId: 'home',
        programs: [named('fp', 'Family Planning')],
        facilities: [activeFacility('home', 'Comfort Health Clinic')],
        grants: [{ facilityId: 'home', programId: 'fp' }],
      }),
    );

    expect(screen.getByRole('combobox', { name: /facility-program.program/ })).toHaveValue(
      'Family Planning',
    );
    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));

    expect(onSearch).toHaveBeenCalledWith({ mode: 'my', programId: 'fp', facilityId: 'home' });
  });

  it('warns about an unavailable program only once one is picked', async () => {
    const user = userEvent.setup();
    const unavailable = (programId: string) => (programId === 'em' ? 'Not here' : undefined);
    const { rerender } = renderSelector({}, options, () => 'Not here');

    expect(screen.queryByRole('button', { name: /About/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Not here')).not.toBeInTheDocument();

    rerender(
      <FacilityProgramSelector
        applied={{ mode: 'my', programId: 'em', facilityId: 'home' }}
        onDraftChange={vi.fn()}
        onSearch={vi.fn()}
        options={options}
        programUnavailable={unavailable}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'About facility-program.program' }));
    expect(await screen.findByText('Not here')).toBeVisible();
  });

  it('asks for a program before searching, picking none of several itself', async () => {
    const user = userEvent.setup();
    const { onSearch } = renderSelector();

    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));

    expect(await screen.findByText('facility-program.program-required')).toBeInTheDocument();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('searches every program by name and keeps the choice as a draft until Search', async () => {
    const user = userEvent.setup();
    const programs = Array.from({ length: 60 }, (_, index) =>
      named(`p${index}`, `Program ${String(index).padStart(2, '0')}`),
    );
    const { onSearch, onDraftChange } = renderSelector(
      {},
      facilityProgramOptions({
        homeFacilityId: 'home',
        programs,
        facilities: [activeFacility('home', 'Comfort Health Clinic')],
        grants: programs.map((program) => ({ facilityId: 'home', programId: program.id })),
      }),
    );
    const program = screen.getByRole('combobox', { name: /facility-program.program/ });
    expect(program).toHaveAttribute('placeholder', 'facility-program.program-placeholder');
    await user.click(program);
    expect(await screen.findAllByRole('option')).toHaveLength(60);
    await user.type(program, '59');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Program 59',
    ]);
    await user.click(screen.getByRole('option', { name: 'Program 59' }));

    expect(onDraftChange).toHaveBeenLastCalledWith({
      mode: 'my',
      programId: 'p59',
      facilityId: 'home',
    });
    expect(onSearch).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));
    expect(onSearch).toHaveBeenCalledWith({ mode: 'my', programId: 'p59', facilityId: 'home' });
  });

  it('clears the only home program by name and requires it again on Search', async () => {
    const user = userEvent.setup();
    const { onSearch, onDraftChange } = renderSelector(
      {},
      facilityProgramOptions({
        homeFacilityId: 'home',
        programs: [named('fp', 'Family Planning')],
        facilities: [activeFacility('home', 'Comfort Health Clinic')],
        grants: [{ facilityId: 'home', programId: 'fp' }],
      }),
    );

    await user.click(screen.getByRole('button', { name: 'facility-program.clear-program' }));

    expect(screen.getByRole('combobox', { name: /facility-program.program/ })).toHaveValue('');
    expect(onDraftChange).toHaveBeenLastCalledWith({ mode: 'my', facilityId: 'home' });
    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));
    expect(await screen.findByText('facility-program.program-required')).toBeInTheDocument();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('clears a supervised program and its facility without committing a search', async () => {
    const user = userEvent.setup();
    const { onSearch, onDraftChange } = renderSelector({
      mode: 'supervised',
      programId: 'em',
      facilityId: 'bal',
    });

    await user.click(screen.getByRole('button', { name: 'facility-program.clear-program' }));

    expect(screen.getByRole('combobox', { name: /facility-program.program/ })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: /facility-program.facility/ })).toHaveValue('');
    expect(screen.getByRole('combobox', { name: /facility-program.facility/ })).toBeDisabled();
    expect(onDraftChange).toHaveBeenLastCalledWith({ mode: 'supervised' });
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('clears a supervised facility by name and requires it again on Search', async () => {
    const user = userEvent.setup();
    const { onSearch, onDraftChange } = renderSelector({
      mode: 'supervised',
      programId: 'em',
      facilityId: 'bal',
    });

    await user.click(screen.getByRole('button', { name: 'facility-program.clear-facility' }));

    expect(screen.getByRole('combobox', { name: /facility-program.facility/ })).toHaveValue('');
    expect(onDraftChange).toHaveBeenLastCalledWith({ mode: 'supervised', programId: 'em' });
    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));
    expect(await screen.findByText('facility-program.facility-required')).toBeInTheDocument();
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('offers supervised facilities once a program is picked, and tells the page of each change', async () => {
    const user = userEvent.setup();
    const { onSearch, onDraftChange } = renderSelector();

    await user.click(screen.getByRole('radio', { name: /facility-program.supervised-facility/ }));
    const facility = screen.getByRole('combobox', { name: /facility-program.facility/ });
    expect(facility).toBeDisabled();
    expect(facility).toHaveAttribute('placeholder', 'facility-program.facility-after-program');
    expect(onDraftChange).toHaveBeenLastCalledWith({ mode: 'supervised' });

    await user.click(screen.getByRole('combobox', { name: /facility-program.program/ }));
    await user.click(screen.getByRole('option', { name: 'Essential Meds' }));
    await waitFor(() => expect(facility).toBeEnabled());
    expect(facility).toHaveAttribute('placeholder', 'facility-program.facility-placeholder');
    await user.click(facility);
    await user.click(await screen.findByRole('option', { name: /Balaka District Hospital/ }));
    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));

    expect(onSearch).toHaveBeenCalledWith({
      mode: 'supervised',
      programId: 'em',
      facilityId: 'bal',
    });
  });

  it('starts from the selection last searched for', () => {
    renderSelector({ mode: 'supervised', programId: 'em', facilityId: 'bal' });

    expect(
      screen.getByRole('radio', { name: /facility-program.supervised-facility/ }),
    ).toBeChecked();
    expect(screen.getByRole('combobox', { name: /facility-program.facility/ })).toHaveValue(
      'Balaka District Hospital',
    );
  });

  it('follows a new selection from the address, such as after Back', async () => {
    const { rerender, onDraftChange, onSearch } = renderSelector();

    rerender(
      <FacilityProgramSelector
        applied={{ mode: 'supervised', programId: 'em', facilityId: 'bal' }}
        onDraftChange={onDraftChange}
        onSearch={onSearch}
        options={options}
      />,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('radio', { name: /facility-program.supervised-facility/ }),
      ).toBeChecked(),
    );
  });

  it('turns off my facility without a home, and starts supervised', () => {
    renderSelector({}, facilityProgramOptions({ ...sourcesWithoutHome() }));

    expect(screen.getByRole('radio', { name: /facility-program.my-facility/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(
      screen.getByRole('radio', { name: /facility-program.supervised-facility/ }),
    ).toBeChecked();
  });

  it('lists every supervised facility, as legacy does, however many there are', async () => {
    const user = userEvent.setup();
    const facilities = Array.from({ length: 120 }, (_, index) =>
      activeFacility(
        `f${String(index).padStart(3, '0')}`,
        `Facility ${String(index).padStart(3, '0')}`,
      ),
    );
    renderSelector(
      { mode: 'supervised', programId: 'em' },
      facilityProgramOptions({
        homeFacilityId: null,
        programs: [named('em', 'Essential Meds')],
        facilities,
        grants: facilities.map((facility) => ({ facilityId: facility.id, programId: 'em' })),
      }),
    );

    await user.click(screen.getByRole('combobox', { name: /facility-program.facility/ }));

    expect(await screen.findAllByRole('option')).toHaveLength(120);
  });

  it('moves focus to the field to fix when Search is pressed too soon', async () => {
    const user = userEvent.setup();
    renderSelector();

    await user.click(screen.getByRole('button', { name: 'facility-program.search' }));

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: /facility-program.program/ })).toHaveFocus(),
    );
  });

  it('says so when the home facility has no program for the page', () => {
    renderSelector(
      {},
      facilityProgramOptions({
        homeFacilityId: 'home',
        programs: [named('em', 'Essential Meds')],
        facilities: [
          activeFacility('home', 'Comfort Health Clinic'),
          activeFacility('bal', 'Balaka'),
        ],
        grants: [{ facilityId: 'bal', programId: 'em' }],
      }),
    );

    expect(screen.getByText('facility-program.no-home-programs')).toBeInTheDocument();
  });

  it('submits with Enter from an extra field inside the picker form', async () => {
    const onSearch = vi.fn();
    render(
      <FacilityProgramSelector
        applied={{ mode: 'my', programId: 'fp', facilityId: 'home' }}
        onDraftChange={vi.fn()}
        onSearch={onSearch}
        options={options}
      >
        <label>
          Extra field
          <input aria-label="Extra field" />
        </label>
      </FacilityProgramSelector>,
    );
    await userEvent.type(screen.getByRole('textbox', { name: 'Extra field' }), 'value{Enter}');
    await waitFor(() =>
      expect(onSearch).toHaveBeenCalledWith({
        mode: 'my',
        programId: 'fp',
        facilityId: 'home',
      }),
    );
  });
});

function sourcesWithoutHome() {
  return {
    homeFacilityId: null,
    programs: [named('em', 'Essential Meds')],
    facilities: [activeFacility('bal', 'Balaka District Hospital')],
    grants: [{ facilityId: 'bal', programId: 'em' }],
  };
}

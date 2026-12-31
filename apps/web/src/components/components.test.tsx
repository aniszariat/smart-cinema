import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from '../i18n';
import { Button } from './Button';
import { Chip, RemovableChip } from './Chip';
import { ConfirmDialog } from './Dialog';
import { PasswordField, TextField } from './Field';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { RatingStars } from './RatingStars';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';
import { ToastProvider } from './Toast';
import { useToast } from './toastContext';
import { TooltipProvider } from './Tooltip';

function renderUi(ui: ReactNode) {
  return render(
    <TooltipProvider>
      <ToastProvider>{ui}</ToastProvider>
    </TooltipProvider>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
});
afterEach(cleanup);

describe('buttons', () => {
  it('are plain buttons by default and can take a link’s place', () => {
    renderUi(
      <>
        <Button>Choose seats</Button>
        <Button asChild variant="primary">
          <a href="/fr/films">Book now</a>
        </Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Choose seats' })).toHaveProperty('type', 'button');
    const link = screen.getByRole('link', { name: 'Book now' });
    expect(link.className).toContain('bg-primary');
  });

  it('block clicks while their action runs', () => {
    const onClick = vi.fn();
    renderUi(
      <Button loading onClick={onClick}>
        Pay 24 TND
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Pay 24 TND' });
    expect(button).toHaveProperty('disabled', true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('with only an icon are named by their label', () => {
    renderUi(<IconButton icon="search" label="Search films" />);
    expect(screen.getByRole('button', { name: 'Search films' })).toBeDefined();
  });
});

describe('icons', () => {
  it('mirror arrows in right-to-left languages, never the play triangle', () => {
    const { container } = render(
      <>
        <Icon name="chevron-end" />
        <Icon name="play" />
      </>,
    );
    const [chevron, play] = container.querySelectorAll('svg');
    expect(chevron?.getAttribute('class')).toContain('flip-rtl');
    expect(play?.getAttribute('class')).not.toContain('flip-rtl');
    expect(play?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('fields', () => {
  it('link their label, hint and error to the input', () => {
    renderUi(
      <TextField label="Email" hint="We send your tickets here." error="Fill in this field." />,
    );
    const input = screen.getByLabelText('Email');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = (input.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(['We send your tickets here.', 'Fill in this field.']);
  });

  it('show and hide a password', () => {
    renderUi(<PasswordField label="Password" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveProperty('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveProperty('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});

describe('selection', () => {
  it('chips say whether they are on, and active filters name what they remove', () => {
    const onRemove = vi.fn();
    renderUi(
      <>
        <Chip pressed>IMAX</Chip>
        <RemovableChip name="4DX" onRemove={onRemove}>
          4DX
        </RemovableChip>
      </>,
    );
    expect(screen.getByRole('button', { name: 'IMAX' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter: 4DX' }));
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('segmented controls always keep one choice', () => {
    function Demo() {
      const [value, setValue] = useState<'now' | 'soon'>('now');
      return (
        <SegmentedControl
          label="Films"
          value={value}
          onValueChange={setValue}
          items={[
            { value: 'now', label: 'Now showing' },
            { value: 'soon', label: 'Coming soon' },
          ]}
        />
      );
    }
    renderUi(<Demo />);
    const now = screen.getByRole('radio', { name: 'Now showing' });
    const soon = screen.getByRole('radio', { name: 'Coming soon' });
    fireEvent.click(soon);
    expect(soon.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(soon);
    expect(soon.getAttribute('aria-checked')).toBe('true');
    expect(now.getAttribute('aria-checked')).toBe('false');
  });
});

describe('ratings', () => {
  it('read out the score and the number of ratings in the page language', async () => {
    renderUi(<RatingStars average={4.6} count={2345} />);
    expect(screen.getByRole('img', { name: 'Rated 4.6 out of 5, 2,345 ratings' })).toBeDefined();
    cleanup();
    await act(() => i18n.changeLanguage('ar'));
    renderUi(<RatingStars average={4} count={2} />);
    expect(screen.getByRole('img', { name: 'التقييم 4,0 من 5، تقييمان' })).toBeDefined();
  });
});

describe('overlays', () => {
  it('ask a question that Escape answers like the cancel button', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    renderUi(
      <ConfirmDialog
        open
        title="Release your seats?"
        description="You're holding 2 seats for another showtime."
        confirmLabel="Release and continue"
        onConfirm={onConfirm}
        cancelLabel="Keep my seats"
        onCancel={onCancel}
      />,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Release your seats?' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Release and continue' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('open sheets as named dialogs with a close button', () => {
    const onOpenChange = vi.fn();
    renderUi(
      <Sheet open onOpenChange={onOpenChange} title="Filters">
        <p>Genres</p>
      </Sheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('announce toasts', () => {
    function Demo() {
      const toast = useToast();
      return (
        <Button
          onClick={() => {
            toast('Someone just took F7. Pick another seat.', { tone: 'danger' });
          }}
        >
          Pick F7
        </Button>
      );
    }
    renderUi(<Demo />);
    expect(screen.getByRole('region', { name: 'Notifications (F8)' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Pick F7' }));
    expect(screen.getAllByText('Someone just took F7. Pick another seat.').length).toBeGreaterThan(
      0,
    );
  });
});

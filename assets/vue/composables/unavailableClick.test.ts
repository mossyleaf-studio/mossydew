import { expect, test, vi } from 'vitest';
import { ignoreWhenUnavailable } from './unavailableClick.ts';

function click(ariaDisabled: string | null) {
    const event = { currentTarget: { getAttribute: () => ariaDisabled }, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
    ignoreWhenUnavailable(event);
    return [event.preventDefault, event.stopImmediatePropagation].map((stop) => stop.mock.calls.length);
}

test('a click on an unavailable button does nothing, not even submit its form', () => {
    expect(click('true')).toEqual([1, 1]);
});

test('a click on an available button goes through', () => {
    expect(click(null)).toEqual([0, 0]);
});

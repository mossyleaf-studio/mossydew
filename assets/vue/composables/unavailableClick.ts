export function ignoreWhenUnavailable(event: { currentTarget: unknown; preventDefault: () => void; stopImmediatePropagation: () => void }) {
    if ((event.currentTarget as Element).getAttribute('aria-disabled') !== 'true') return;
    event.preventDefault();
    event.stopImmediatePropagation();
}

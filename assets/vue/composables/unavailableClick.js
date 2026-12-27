export function ignoreWhenUnavailable(event) {
    if (event.currentTarget.getAttribute('aria-disabled') !== 'true') return;
    event.preventDefault();
    event.stopImmediatePropagation();
}

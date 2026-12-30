export function menuKeydown(event: KeyboardEvent) {
    if (event.key === 'Tab') {
        event.preventDefault();
        const triggerId = (event.currentTarget as HTMLElement).getAttribute('aria-labelledby') ?? '';
        document.getElementById(triggerId)?.click();
        return;
    }
    requestAnimationFrame(() => {
        const item = document.activeElement;
        if (item?.closest('.popover')) item.scrollIntoView({ block: 'nearest' });
    });
}
